// Ações de teclado: configuração e prévia web, execução nativa futura.
const EXTRA_KEYS = new Set(['Esc','Tab','CapsLock','Shift','Ctrl','Alt','Space','Enter','Backspace','Insert','Delete','Home','End','PageUp','PageDown','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Ç',',','.','/',';','-','=','[',']','\\','\x60']);
export function validKey(key) {
  return typeof key === 'string' && (/^[A-Z0-9]$/.test(key) || /^F([1-9]|1[0-2])$/.test(key) || EXTRA_KEYS.has(key));
}
export function normalizeKeyAction(action) {
  if (!action || action.enabled === false || !Array.isArray(action.keys)) return null;
  const keys = [...new Set(action.keys)];
  if (!keys.length || keys.length > 4 || keys.some(key => !validKey(key))) return null;
  const ms = Number(action.durationMs);
  return { enabled: true, keys, durationMs: Number.isFinite(ms) ? Math.max(20, Math.min(5000, Math.round(ms))) : 100 };
}
