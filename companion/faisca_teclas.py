"""Faísca Teclas — auxiliar Windows com Python 3, sem pacotes externos."""
import ctypes
from ctypes import wintypes
import json
import os
import queue
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

KEYS = {c: ord(c) for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'}
KEYS.update({f'F{i}': 0x6F+i for i in range(1, 13)})
KEYS.update(SPACE=0x20, ENTER=0x0D, ESC=0x1B, TAB=0x09, UP=0x26,
            DOWN=0x28, LEFT=0x25, RIGHT=0x27, SHIFT=0xA0, CTRL=0xA2,
            BACKSPACE=0x08)
EXTENDED = {'UP', 'DOWN', 'LEFT', 'RIGHT'}
MODIFIERS = (0x10, 0x11, 0x12, 0x5B, 0x5C)
TOKEN_RE = re.compile(r'^fk_[a-f0-9]{64}$')
ID_RE = re.compile(r'^[a-f0-9]{20}$')


def normalize_command(command):
    if not isinstance(command, dict):
        return None
    key = command.get('key')
    ident = command.get('id')
    if not isinstance(key, str) or key not in KEYS or not isinstance(ident, str) or not ID_RE.fullmatch(ident):
        return None
    nums = []
    for name, low, high in [('holdMs', 40, 2000), ('repeat', 1, 4), ('gapMs', 80, 750)]:
        v = command.get(name)
        if type(v) is not int or not low <= v <= high:
            return None
        nums.append(v)
    return (ident, key, *nums)


def valid_origin(value):
    """Só HTTPS (ou HTTP de desenvolvimento no próprio computador)."""
    try:
        u = urllib.parse.urlsplit(value.strip())
        if not u.hostname or u.username or u.password or u.path not in ('', '/') or u.query or u.fragment:
            return None
        _ = u.port
        if u.scheme == 'https' or (u.scheme == 'http' and u.hostname in ('localhost', '127.0.0.1', '::1')):
            return f'{u.scheme}://{u.netloc}'
    except ValueError:
        pass
    return None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(NoRedirect())


def request(origin, token, path, body=None, timeout=17):
    req = urllib.request.Request(origin+path, json.dumps(body or {}).encode('utf-8'),
                                 {'Content-Type': 'application/json', 'X-Faisca-Key': token},
                                 method='POST')
    with OPENER.open(req, timeout=timeout) as res:
        return json.loads(res.read(8192))


class WindowsKeyboard:
    def __init__(self):
        if sys.platform != 'win32':
            raise RuntimeError('Este auxiliar funciona apenas no Windows.')
        self.user32 = ctypes.WinDLL('user32', use_last_error=True)
        self.user32.GetForegroundWindow.restype = wintypes.HWND
        self.user32.GetWindowThreadProcessId.argtypes = (wintypes.HWND, ctypes.POINTER(wintypes.DWORD))
        self.user32.GetWindowThreadProcessId.restype = wintypes.DWORD
        self.user32.GetWindowTextW.argtypes = (wintypes.HWND, wintypes.LPWSTR, ctypes.c_int)
        self.user32.GetWindowTextW.restype = ctypes.c_int
        self.user32.GetAsyncKeyState.argtypes = (ctypes.c_int,)
        self.user32.GetAsyncKeyState.restype = ctypes.c_short
        self.user32.MapVirtualKeyW.argtypes = (wintypes.UINT, wintypes.UINT)
        self.user32.MapVirtualKeyW.restype = wintypes.UINT
        # INPUT precisa conter todos os membros da união para ter o tamanho correto em x86 e x64.
        UPTR = ctypes.c_size_t

        class KEYBDINPUT(ctypes.Structure):
            _fields_ = [('wVk', wintypes.WORD), ('wScan', wintypes.WORD),
                        ('dwFlags', wintypes.DWORD), ('time', wintypes.DWORD),
                        ('dwExtraInfo', UPTR)]

        class MOUSEINPUT(ctypes.Structure):
            _fields_ = [('dx', wintypes.LONG), ('dy', wintypes.LONG), ('mouseData', wintypes.DWORD),
                        ('dwFlags', wintypes.DWORD), ('time', wintypes.DWORD), ('dwExtraInfo', UPTR)]

        class HARDWAREINPUT(ctypes.Structure):
            _fields_ = [('uMsg', wintypes.DWORD), ('wParamL', wintypes.WORD), ('wParamH', wintypes.WORD)]

        class INPUTUNION(ctypes.Union):
            _fields_ = [('ki', KEYBDINPUT), ('mi', MOUSEINPUT), ('hi', HARDWAREINPUT)]

        class INPUT(ctypes.Structure):
            _anonymous_ = ('u',)
            _fields_ = [('type', wintypes.DWORD), ('u', INPUTUNION)]

        self.INPUT, self.KEYBDINPUT = INPUT, KEYBDINPUT
        self.user32.SendInput.argtypes = (wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int)
        self.user32.SendInput.restype = wintypes.UINT

    def foreground(self):
        hwnd = self.user32.GetForegroundWindow()
        if not hwnd:
            return None
        pid = wintypes.DWORD()
        self.user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        buf = ctypes.create_unicode_buffer(512)
        self.user32.GetWindowTextW(hwnd, buf, len(buf))
        return (int(hwnd), int(pid.value), buf.value)

    def matches(self, target):
        fg = self.foreground()
        return fg is not None and fg[:2] == target[:2]

    def down(self, vk):
        return bool(self.user32.GetAsyncKeyState(vk) & 0x8000)

    def send(self, key, release=False):
        scan = self.user32.MapVirtualKeyW(KEYS[key], 0)
        if not scan:
            return False
        flags = 0x0008 | (0x0001 if key in EXTENDED else 0) | (0x0002 if release else 0)
        obj = self.INPUT()
        obj.type = 1
        obj.ki = self.KEYBDINPUT(0, scan, flags, 0, 0)
        return self.user32.SendInput(1, ctypes.byref(obj), ctypes.sizeof(obj)) == 1

    def execute(self, command, target, stop):
        ident, key, hold, repeat, gap = command
        for i in range(repeat):
            if stop.is_set():
                return 'stopped'
            if not self.matches(target):
                return 'inactive'
            if any(self.down(vk) for vk in MODIFIERS) or self.down(KEYS[key]):
                return 'blocked'
            if not self.send(key):
                return 'error'
            released = False
            try:
                until = time.monotonic() + hold / 1000
                while time.monotonic() < until:
                    if stop.is_set() or not self.matches(target):
                        break
                    stop.wait(min(.025, max(0, until-time.monotonic())))
            finally:
                # Sempre solta a tecla, inclusive se a janela perder foco.
                released = self.send(key, release=True)
                if not released:
                    released = self.send(key, release=True)
            if not released:
                return 'error'
            if stop.is_set():
                return 'stopped'
            if not self.matches(target):
                return 'inactive'
            if i < repeat-1 and stop.wait(gap/1000):
                return 'stopped'
        return 'sent'


def main():
    if sys.platform != 'win32':
        print('Faísca Teclas requer Windows.')
        return
    import tkinter as tk
    from tkinter import ttk, messagebox

    root = tk.Tk()
    root.title('Faísca Teclas — Windows')
    root.geometry('570x535')
    root.minsize(510, 510)
    root.configure(bg='#171322')
    style = ttk.Style()
    style.theme_use('clam')
    style.configure('TFrame', background='#171322')
    style.configure('TLabel', background='#171322', foreground='#f5effe', font=('Segoe UI', 10))
    style.configure('Title.TLabel', font=('Segoe UI', 22, 'bold'), foreground='#ffd35e')
    style.configure('Muted.TLabel', foreground='#b9accd')
    style.configure('TButton', font=('Segoe UI', 10), padding=8)
    style.configure('Go.TButton', background='#ffd35e', foreground='#171322', font=('Segoe UI', 10, 'bold'))
    frame=ttk.Frame(root,padding=22);frame.pack(fill='both',expand=True)
    ttk.Label(frame,text='Faísca Teclas',style='Title.TLabel').pack(anchor='w')
    ttk.Label(frame,text='Interações da live no teclado do seu jogo.',style='Muted.TLabel').pack(anchor='w',pady=(0,18))
    ttk.Label(frame,text='Endereço do Faísca Live').pack(anchor='w')
    origin=tk.StringVar(value='')
    origin_entry=ttk.Entry(frame,textvariable=origin);origin_entry.pack(fill='x',pady=(4,12))
    ttk.Label(frame,text='Código privado gerado em Configurações').pack(anchor='w')
    secret=tk.StringVar()
    secret_entry=ttk.Entry(frame,textvariable=secret,show='•');secret_entry.pack(fill='x',pady=(4,12))
    ttk.Label(frame,text='Janela autorizada').pack(anchor='w')
    target_text=tk.StringVar(value='Nenhum jogo selecionado')
    ttk.Label(frame,textvariable=target_text,wraplength=505,style='Muted.TLabel').pack(anchor='w',pady=(3,8))
    state=tk.StringVar(value='Desconectado')
    result=tk.StringVar(value='Selecione a janela do jogo antes de conectar.')
    keyboard=WindowsKeyboard()
    events=queue.Queue()
    target=None
    stop=threading.Event()
    stop_notice=threading.Event(); stop_notice.set()
    worker=None
    capturing=False
    closing=False

    def capture():
        nonlocal capturing
        if worker and worker.is_alive(): return
        capturing=True
        capture_btn.configure(state='disabled');connect_btn.configure(state='disabled')
        target_text.set('Mude para a janela do jogo em 5 segundos...')
        root.iconify()
        def finish():
            nonlocal target,capturing
            fg=keyboard.foreground()
            root.deiconify(); root.lift()
            capturing=False;capture_btn.configure(state='normal')
            if not fg or fg[1] == os.getpid() or not fg[2]:
                target=None; target_text.set('Nenhuma janela válida capturada. Tente de novo.')
                return
            target=fg
            target_text.set(f'{fg[2]} (PID {fg[1]})')
            connect_btn.configure(state='normal')
            result.set('Confira a janela selecionada. O auxiliar não troca de janela automaticamente.')
        root.after(5000,finish)

    capture_btn=ttk.Button(frame,text='Selecionar janela do jogo (5 s)',command=capture)
    capture_btn.pack(anchor='w',pady=(0,12))

    def loop(url,token,chosen):
        seen=[]
        try:
            while not stop.is_set():
                try:
                    response=request(url,token,'/api/teclas/receber')
                    if stop.is_set(): break
                    events.put(('state','Conectado — aguardando eventos'))
                    payload=response.get('command') if isinstance(response,dict) else None
                    cmd=normalize_command(payload)
                    if cmd is None or cmd[0] in seen: continue
                    seen=(seen+[cmd[0]])[-32:]
                    status=keyboard.execute(cmd,chosen,stop)
                    labels={'sent':f'Tecla {cmd[1]} enviada ao Windows.','inactive':'Ignorado: o jogo não está em primeiro plano.','blocked':'Ignorado: tecla ou modificador já em uso.','error':'O Windows recusou o evento de teclado.','stopped':'Comando interrompido.'}
                    events.put(('result',labels[status]))
                    if not stop.is_set():
                        try: request(url,token,'/api/teclas/resultado',{'id':cmd[0],'status':status},timeout=4)
                        except (OSError,ValueError): pass
                except urllib.error.HTTPError as e:
                    if e.code in (401,403):
                        events.put(('result','Código inválido ou revogado. Gere outro no painel.'));break
                    if e.code==409:
                        events.put(('result','Outro auxiliar já está usando este código.'));break
                    events.put(('state',f'Reconectando (HTTP {e.code})...'));stop.wait(2)
                except (OSError,ValueError):
                    if not stop.is_set(): events.put(('state','Sem conexão — tentando novamente...'));stop.wait(2)
        finally:
            if stop.is_set(): stop_notice.wait(4.5)
            events.put(('done','Desconectado'))

    def start():
        nonlocal worker
        if worker and worker.is_alive(): return
        url=valid_origin(origin.get())
        token=secret.get().strip()
        if not url or not TOKEN_RE.fullmatch(token) or not target or capturing:
            messagebox.showwarning('Faísca Teclas','Confira o endereço HTTPS, código e janela do jogo.');return
        if not messagebox.askyesno('Autorizar teclado',f'Permitir que as regras da sua conta enviem teclas somente à janela:\n\n{target[2]}\n\nVocê pode parar quando quiser.'):
            return
        stop.clear(); stop_notice.set()
        for field in (origin_entry,secret_entry,capture_btn,connect_btn): field.configure(state='disabled')
        stop_btn.configure(state='normal')
        state.set('Conectando...')
        worker=threading.Thread(target=loop,args=(url,token,target),daemon=True)
        worker.start()

    def halt():
        if not worker or not worker.is_alive() or stop.is_set(): return
        stop_notice.clear()
        stop.set();state.set('Parando...');stop_btn.configure(state='disabled')
        url=valid_origin(origin.get()); token=secret.get().strip()
        def notify():
            try:
                if url and TOKEN_RE.fullmatch(token):
                    request(url,token,'/api/teclas/desconectar',timeout=4)
            except (OSError,ValueError): pass
            finally: stop_notice.set()
        threading.Thread(target=notify,daemon=True).start()

    controls=ttk.Frame(frame);controls.pack(fill='x',pady=8)
    connect_btn=ttk.Button(controls,text='Conectar',style='Go.TButton',command=start,state='disabled');connect_btn.pack(side='left',padx=(0,8))
    stop_btn=ttk.Button(controls,text='Parar',command=halt,state='disabled');stop_btn.pack(side='left')
    ttk.Label(frame,textvariable=state,font=('Segoe UI',11,'bold')).pack(anchor='w',pady=(10,3))
    ttk.Label(frame,textvariable=result,wraplength=505,style='Muted.TLabel').pack(anchor='w')
    ttk.Label(frame,text='Mantenha o jogo selecionado em primeiro plano. Fechar ou parar interrompe as teclas. O código fica apenas nesta sessão.',wraplength=505,style='Muted.TLabel').pack(anchor='w',pady=(12,0))

    def updates():
        if closing:return
        try:
            while True:
                typ,msg=events.get_nowait()
                if typ=='state':state.set(msg)
                elif typ=='result':result.set(msg)
                elif typ=='done':
                    state.set(msg);stop_btn.configure(state='disabled')
                    for field in (origin_entry,secret_entry,capture_btn):field.configure(state='normal')
                    if target:connect_btn.configure(state='normal')
        except queue.Empty:pass
        root.after(100,updates)

    def close():
        nonlocal closing
        closing=True;halt()
        # Se estiver segurando uma tecla, a thread a solta em até 25ms.
        if worker and worker.is_alive():worker.join(timeout=.3)
        root.destroy()

    root.protocol('WM_DELETE_WINDOW',close)
    root.after(100,updates)
    root.mainloop()


if __name__ == '__main__':
    main()
