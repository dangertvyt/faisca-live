// Vídeos de alerta: formatos aceitos, nomes seguros e configuração da ação.
export const VIDEO_FORMAT = /\.(mp4|webm)$/i;
export const TTS_VOICE = 'Microsoft Francisca Online (Natural)';
export function safeVideoName(name) {
  const base = String(name || '').split(/[\\/]/).pop();
  const ext = base.match(VIDEO_FORMAT)?.[0].toLowerCase();
  if (!ext) return null;
  const stem = base.slice(0, -ext.length).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9 _-]/g, '_').trim().slice(0, 96).trim();
  return (stem || 'video') + ext;
}
export function validVideoName(name) {
  return typeof name === 'string' && name.length <= 101 && /^[a-zA-Z0-9 _-]+\.(mp4|webm)$/.test(name) && name === safeVideoName(name);
}
export function validVideoHeader(file, buf) {
  if (!validVideoName(file) || !Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (file.endsWith('.mp4')) return buf.toString('ascii', 4, 8) === 'ftyp';
  return buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
}
export function normalizeVideoAction(raw, available) {
  if (!raw || !validVideoName(raw.file) || (available && !available.includes(raw.file))) return null;
  const clamp = (value, fallback, min, max) => {
    const n = typeof value === 'number' ? value : fallback;
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  return { file: raw.file, volume: clamp(raw.volume, 1, 0, 1), maxSeconds: Math.round(clamp(raw.maxSeconds, 60, 1, 60)) };
}
