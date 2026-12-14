"""Build a transparent x64 Windows console installer with GNU as and a PE32+ header.
The payload is the original Faísca Windows ZIP, unpacked by a visible PowerShell
installer process. No external compiler is required to build this bootstrapper.
"""
import argparse,base64, pathlib, struct, subprocess, tempfile, zipfile
from pathlib import Path
def align(n,a): return (n+a-1)//a*a
kernel=['GetTempPathW','GetTempFileNameW','MoveFileW','CreateFileW','WriteFile','CloseHandle',
        'GetSystemDirectoryW','CreateProcessW','WaitForSingleObject','GetExitCodeProcess','DeleteFileW','ExitProcess']
user=['MessageBoxW']
def wide(s): return ','.join(str(x) for x in struct.unpack('<'+'H'*(len(s.encode('utf-16le'))//2+1),s.encode('utf-16le')+b'\0\0'))
ap=argparse.ArgumentParser();ap.add_argument('zip',type=Path);ap.add_argument('output',type=Path);args=ap.parse_args()
payload=args.zip.read_bytes()
with zipfile.ZipFile(args.zip) as z:
    assert z.testzip() is None and 'Faisca-Live-Windows/Instalar.ps1' in z.namelist()
    icon_bytes=z.read('Faisca-Live-Windows/logo.ico')

def icon_resources(ico, section_rva):
    # Standard Windows RT_ICON (3) and RT_GROUP_ICON (14) resources.
    reserved,kind,count=struct.unpack_from('<HHH',ico)
    assert reserved==0 and kind==1 and count>0
    group=bytearray(struct.pack('<HHH',0,1,count))
    icons={}
    for i in range(count):
        w,h,colors,res,planes,bpp,size,offset=struct.unpack_from('<BBBBHHII',ico,6+i*16)
        assert len(ico[offset:offset+size])==size
        icon_id=i+1
        group+=struct.pack('<BBBBHHIH',w,h,colors,res,planes,bpp,size,icon_id)
        icons[icon_id]={0x0416:ico[offset:offset+size]}
    tree={3:icons,14:{1:{0x0416:bytes(group)}}}
    buf=bytearray()
    leaves=[]
    def alloc(size):
        start=align(len(buf),4)
        buf.extend(b'\0'*(start+size-len(buf)))
        return start
    def directory(node):
        start=alloc(16+8*len(node))
        struct.pack_into('<IIHHHH',buf,start,0,0,0,0,0,len(node))
        for i,(key,val) in enumerate(sorted(node.items())):
            if isinstance(val,dict):
                child=directory(val)|0x80000000
            else:
                child=alloc(16)
                leaves.append((child,val))
            struct.pack_into('<II',buf,start+16+8*i,key,child)
        return start
    assert directory(tree)==0
    for entry,data in leaves:
        start=alloc(len(data));buf[start:start+len(data)]=data
        struct.pack_into('<IIII',buf,entry,section_rva+start,len(data),0,0)
    return bytes(buf)
b64=base64.b64encode(payload).decode()
script="""$ErrorActionPreference = 'Stop'
$stage = Join-Path $env:TEMP ('FaiscaLiveSetup-' + [Guid]::NewGuid().ToString('N'))
$code = 1
try {
    Write-Host 'Faísca Live Windows V1.5 - Instalador' -ForegroundColor Yellow
    Write-Host 'Preparando os arquivos do aplicativo...'
    New-Item -ItemType Directory -Path $stage | Out-Null
    $archive = Join-Path $stage 'FaiscaLive.zip'
    [IO.File]::WriteAllBytes($archive, [Convert]::FromBase64String('PAYLOAD'))
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($archive, $stage)
    $global:LASTEXITCODE = 0
    & (Join-Path $stage 'Faisca-Live-Windows\\Instalar.ps1')
    $code = $LASTEXITCODE
} catch {
    Write-Host ('ERRO: ' + $_.Exception.Message) -ForegroundColor Red
    $code = 1
} finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
}
if ($code -ne 0) { Write-Host 'Instalacao nao concluida.' -ForegroundColor Red; Read-Host 'Pressione Enter para fechar' }
exit $code
""".replace('PAYLOAD',b64)
script_bytes=b'\xef\xbb\xbf'+script.encode('utf-8')
with tempfile.TemporaryDirectory() as td:
    td=Path(td); src=(Path(__file__).parent/'setup.asm').read_text()
    for name,value in {'temp_prefix':'FSL','ps_extension':'.ps1','ps_suffix':r'\WindowsPowerShell\v1.0\powershell.exe','quote':'"','ps_args':'" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "','error_message':'Instalação não concluída. Consulte a mensagem do instalador ou use o pacote ZIP oficial do Faísca Live.','caption':'Faísca Live — Instalador'}.items():
        src+=f'\n{name}:\n.short {wide(value)}\n'
    src+='\nscript_payload:\n'
    for i in range(0,len(script_bytes),128): src+=' .byte '+','.join(str(x) for x in script_bytes[i:i+128])+'\n'
    src+='script_end:\n.balign 4096,0\ndata_start:\n.balign 8\n'
    # The import descriptors, names and writable IAT are in .data.
    src+='import_table:\n.zero 60\n'
    for dll,names in [('kernel',kernel),('user',user)]:
        src+=f'{dll}_dll:\n.asciz "'+('KERNEL32.dll' if dll=='kernel' else 'USER32.dll')+'"\n.balign 8\n'
        for name in names: src+=f'hint_{name}:\n.short 0\n.asciz "{name}"\n.balign 2\n'
        src+=f'.balign 8\n{dll}_ilt:\n.zero {8*(len(names)+1)}\n'
    src+='iat_start:\n'
    for dll,names in [('kernel',kernel),('user',user)]:
        src+=f'{dll}_iat:\n'
        for name in names: src+=f'iat_{name}:\n.quad 0\n'
        src+='.quad 0\n'
    src+='iat_end:\n.balign 8\n'
    for name,size in [('temp_path',520),('temp_file',520),('script_path',560),('ps_path',520),('command',2048),('startup',104),('process_info',24),('exit_code',4),('written',4),('script_owned',4)]:
        src+=f'{name}:\n.zero {size}\n.balign 8\n'
    (td/'setup.s').write_text(src)
    subprocess.run(['as','--64','-o',str(td/'setup.o'),str(td/'setup.s')],check=True)
    rel=subprocess.check_output(['readelf','-r',str(td/'setup.o')],text=True);assert 'There are no relocations' in rel,rel
    syms={}
    for line in subprocess.check_output(['nm','-n',str(td/'setup.o')],text=True).splitlines():
        v=line.split()
        if len(v)==3: syms[v[2]]=int(v[0],16)
    subprocess.run(['objcopy','-O','binary','-j','.text',str(td/'setup.o'),str(td/'raw')],check=True)
    raw=bytearray((td/'raw').read_bytes()); rva=lambda s:0x1000+syms[s]
    for i,(dll,names) in enumerate([('kernel',kernel),('user',user)]):
        struct.pack_into('<IIIII',raw,syms['import_table']+20*i,rva(dll+'_ilt'),0,0,rva(dll+'_dll'),rva(dll+'_iat'))
        for j,name in enumerate(names):
            struct.pack_into('<Q',raw,syms[dll+'_ilt']+8*j,rva('hint_'+name))
            struct.pack_into('<Q',raw,syms['iat_'+name],rva('hint_'+name))
    code=bytes(raw[:syms['data_start']]); data=bytes(raw[syms['data_start']:])
    filealign=0x200; headersize=0x200; codesize=align(len(code),filealign); datasize=align(len(data),filealign)
    datarva=0x1000+len(code); resource_rva=align(datarva+len(data),0x1000)
    resources=icon_resources(icon_bytes,resource_rva); resourcesize=align(len(resources),filealign)
    imagesize=align(resource_rva+len(resources),0x1000)
    dos=bytearray(0x80);dos[:2]=b'MZ';struct.pack_into('<I',dos,0x3c,0x80)
    coff=struct.pack('<HHIIIHH',0x8664,3,0,0,0,240,0x0023)
    opt=struct.pack('<HBBIIIIIQIIHHHHHHIIIIHHQQQQII',0x20b,1,0,codesize,datasize+resourcesize,0,rva('entry'),0x1000,0x140000000,0x1000,filealign,6,0,0,0,6,0,0,imagesize,headersize,0,3,0x8100,0x100000,0x1000,0x100000,0x1000,0,16)
    assert len(opt)==112
    dirs=[(0,0)]*16;dirs[1]=(rva('import_table'),60);dirs[2]=(resource_rva,len(resources));dirs[12]=(rva('iat_start'),syms['iat_end']-syms['iat_start'])
    opt+=b''.join(struct.pack('<II',*d) for d in dirs)
    def sect(name,vsize,va,rawsize,ptr,flags):
        return struct.pack('<8sIIIIIIHHI',name,vsize,va,rawsize,ptr,0,0,0,0,flags)
    h=dos+b'PE\0\0'+coff+opt+sect(b'.text',len(code),0x1000,codesize,headersize,0x60000020)+sect(b'.data',len(data),datarva,datasize,headersize+codesize,0xc0000040)+sect(b'.rsrc',len(resources),resource_rva,resourcesize,headersize+codesize+datasize,0x40000040)
    assert len(h)<=headersize
    final=bytes(h).ljust(headersize,b'\0')+code.ljust(codesize,b'\0')+data.ljust(datasize,b'\0')+resources.ljust(resourcesize,b'\0')
    assert final.find(script_bytes)>0 and base64.b64decode(b64)==payload
    args.output.write_bytes(final)
