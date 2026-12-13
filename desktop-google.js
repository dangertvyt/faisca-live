import crypto from 'node:crypto';
const B64 = /^[A-Za-z0-9_-]{43}$/;
const digest = v => crypto.createHash('sha256').update(v).digest('base64url');
export function parseDesktopGoogle(query) {
  const { desktop_port, desktop_state, desktop_challenge } = query;
  if (desktop_port === undefined && desktop_state === undefined && desktop_challenge === undefined) return null;
  if (typeof desktop_port !== 'string' || !/^\d{4,5}$/.test(desktop_port) || Number(desktop_port)<1024 || Number(desktop_port)>65535 ||
      typeof desktop_state !== 'string' || !B64.test(desktop_state) ||
      typeof desktop_challenge !== 'string' || !B64.test(desktop_challenge)) throw new Error('Retorno desktop inválido');
  return { port: Number(desktop_port), state: desktop_state, challenge: desktop_challenge };
}
export function desktopRedirect(desktop, result) {
  return 'http://127.0.0.1:' + desktop.port + '/faisca/callback?' + new URLSearchParams({ state: desktop.state, ...result });
}
export class DesktopGoogleCodes {
  constructor(clock=Date.now) { this.clock=clock;this.codes=new Map(); }
  issue(id, desktop) {
    const now=this.clock();
    for(const [code,item] of this.codes) if(item.exp<=now) this.codes.delete(code);
    if(this.codes.size>=2000)throw new Error('Muitos logins pendentes');
    const code=crypto.randomBytes(32).toString('base64url');
    this.codes.set(code,{id,state:desktop.state,challenge:desktop.challenge,exp:now+120000});
    return code;
  }
  redeem(body) {
    const { code, state, verifier }=body||{};
    if(typeof code!=='string'||!B64.test(code)||typeof state!=='string'||!B64.test(state)||typeof verifier!=='string'||!B64.test(verifier))return null;
    const item=this.codes.get(code);
    if(!item)return null;
    if(item.exp<=this.clock()){this.codes.delete(code);return null;}
    if(item.state!==state||!crypto.timingSafeEqual(Buffer.from(item.challenge),Buffer.from(digest(verifier))))return null;
    this.codes.delete(code);
    return item.id;
  }
}
