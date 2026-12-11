// Aba de administração: só é enviada pelo servidor para contas de administrador
const fmtDate = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
const brl = n => 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',');
const PLAN_NAMES = { semanal: 'Semanal', mensal: 'Mensal', anual: 'Anual' };
let S = null; // dados do site (cupons, códigos, afiliados, vendas)

// ---------- seções ----------
document.querySelector('.adm-tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-adm-sec]'); if (!b) return;
  document.querySelectorAll('.adm-tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.adm-sec').forEach(x => x.classList.toggle('on', x.id === 'adm-' + b.dataset.admSec));
  if (b.dataset.admSec === 'contas') search(); else loadSite();
});

// ---------- dados do site ----------
async function loadSite() {
  S = await api('/api/admin/site');
  const v = S.sales;
  $('#adm-sales-stats').innerHTML = `
    <div class="stat"><b>${brl(v.total30)}</b><span>vendido nos últimos 30 dias</span></div>
    <div class="stat"><b>${v.count30}</b><span>vendas em 30 dias</span></div>
    <div class="stat"><b>${brl(v.totalAll)}</b><span>vendido desde o começo</span></div>
    <div class="stat"><b>${v.countAll}</b><span>vendas no total</span></div>`;
  $('#adm-sales').innerHTML = v.recent.length ? `<table class="tbl"><tr><th>Data</th><th>Conta</th><th>Plano</th><th>Pago</th><th>Código</th></tr>${v.recent.map(x => `<tr><td>${fmtDate(x.at)}</td><td>${esc(x.login)}</td><td>${PLAN_NAMES[x.plan] || esc(x.plan)}</td><td><b>${brl(x.amount)}</b></td><td>${x.code ? `<span class="adm-code">${esc(x.code)}</span>${x.affiliate ? ` <small class="muted">afiliado ${esc(x.affiliate)}, comissão ${brl(x.commission)}</small>` : ''}` : '<span class="muted">—</span>'}</td></tr>`).join('')}</table>` : '<p class="muted">Nenhuma venda ainda.</p>';
  // cupons
  if (!$('#cp-plans').innerHTML) $('#cp-plans').innerHTML = Object.keys(S.plans).map(k => `<label><input type="checkbox" value="${k}" checked> ${PLAN_NAMES[k] || k}</label>`).join('');
  $('#cp-list').innerHTML = S.coupons.length ? S.coupons.slice().reverse().map(c => {
    const off = c.type === 'fixed' ? `${brl(c.value)} de desconto` : `${c.value}% de desconto`;
    const lim = c.maxUses ? `${c.uses || 0} de ${c.maxUses} usos` : `${c.uses || 0} usos`;
    const exp = c.expires ? ` · até ${fmtDate(c.expires)}${Date.now() > c.expires ? ' (vencido)' : ''}` : '';
    const plans = c.plans?.length && c.plans.length < Object.keys(S.plans).length ? ` · só ${c.plans.map(p => PLAN_NAMES[p]).join(', ')}` : '';
    return `<div class="adm-row"><div class="adm-who"><span class="adm-code">${esc(c.code)}</span><span class="adm-st ${c.active ? 'on' : 'off'}">${c.active ? 'Ativo' : 'Pausado'} · ${off}</span><small class="muted">${lim}${exp}${plans}${c.note ? ' · ' + esc(c.note) : ''}</small></div>
      <div class="adm-act"><button class="btn sm" data-code-act="toggle" data-kind="coupon" data-code="${esc(c.code)}">${c.active ? 'Pausar' : 'Ativar'}</button><button class="btn sm danger" data-code-act="delete" data-kind="coupon" data-code="${esc(c.code)}">Apagar</button></div></div>`;
  }).join('') : '<p class="muted">Nenhum cupom ainda.</p>';
  // códigos de parceria
  $('#pc-list').innerHTML = S.partnerCodes.length ? S.partnerCodes.slice().reverse().map(c => {
    const lim = c.maxUses ? `${c.used} de ${c.maxUses} resgates` : `${c.used} resgates`;
    const exp = c.expires ? ` · até ${fmtDate(c.expires)}${Date.now() > c.expires ? ' (vencido)' : ''}` : '';
    return `<div class="adm-row"><div class="adm-who"><span class="adm-code">${esc(c.code)}</span><span class="adm-st ${c.active ? 'on' : 'off'}">${c.active ? 'Ativo' : 'Pausado'} · ${c.days} dias de Premium</span><small class="muted">${lim}${exp}${c.note ? ' · ' + esc(c.note) : ''}</small></div>
      <div class="adm-act"><button class="btn sm" data-copy-code="${esc(c.code)}">Copiar</button><button class="btn sm" data-code-act="toggle" data-kind="partner" data-code="${esc(c.code)}">${c.active ? 'Pausar' : 'Ativar'}</button><button class="btn sm danger" data-code-act="delete" data-kind="partner" data-code="${esc(c.code)}">Apagar</button></div></div>`;
  }).join('') : '<p class="muted">Nenhum código ainda.</p>';
  // afiliados
  if (document.activeElement?.closest?.('#adm-afiliados .card') == null) {
    $('#af-on').checked = S.affiliate.enabled; $('#af-com').value = S.affiliate.commissionPct; $('#af-disc').value = S.affiliate.buyerDiscountPct;
  }
  $('#af-list').innerHTML = S.affiliates.length ? S.affiliates.map(a => `<div class="adm-row"><div class="adm-who"><b>${esc(a.login)}</b><span class="adm-st ${a.balance > 0 ? 'adm' : 'off'}">A receber: ${brl(a.balance)}</span><small class="muted">Código <span class="adm-code">${esc(a.code)}</span> · ${a.sales} ${a.sales === 1 ? "venda" : "vendas"} · ganhou ${brl(a.earned)} · já recebeu ${brl(a.paid)} · Pix: ${esc(a.pix || '—')}</small></div>
      <div class="adm-act">${a.balance > 0 ? `<button class="btn sm" data-copy-code="${esc(a.pix)}">Copiar Pix</button><button class="btn sm primary" data-af-paid="${esc(a.id)}" data-balance="${a.balance}" data-login="${esc(a.login)}">Marcar como pago</button>` : ''}</div></div>`).join('') : '<p class="muted">Ninguém virou afiliado ainda. Os usuários entram pela aba Afiliados do painel deles.</p>';
}

$('#cp-create').addEventListener('click', async () => {
  const plans = [...document.querySelectorAll('#cp-plans input:checked')].map(x => x.value);
  if (!plans.length) return toast('Escolha pelo menos um plano');
  await api('/api/admin/coupons', { code: $('#cp-code').value, type: $('#cp-type').value, value: $('#cp-value').value, maxUses: $('#cp-max').value, expires: $('#cp-exp').value, plans, note: $('#cp-note').value });
  toast('Cupom criado ✓'); ['#cp-code', '#cp-value', '#cp-note', '#cp-exp'].forEach(s => $(s).value = ''); loadSite();
});
$('#pc-create').addEventListener('click', async () => {
  const r = await api('/api/admin/codes', { code: $('#pc-code').value, days: $('#pc-days').value, maxUses: $('#pc-max').value, expires: $('#pc-exp').value, note: $('#pc-note').value });
  toast(`Código ${r.code} criado ✓`); ['#pc-code', '#pc-note', '#pc-exp'].forEach(s => $(s).value = ''); loadSite();
});
$('#af-save').addEventListener('click', async () => {
  await api('/api/admin/affiliate-settings', { enabled: $('#af-on').checked, commissionPct: $('#af-com').value, buyerDiscountPct: $('#af-disc').value });
  toast('Regras dos afiliados salvas ✓'); loadSite();
});

// ---------- contas (Premium manual) ----------
function statusOf(a) {
  if (a.admin) return { cls: 'adm', txt: 'Administrador (Premium sempre)' };
  if (a.forever) return { cls: 'on', txt: 'Premium liberado pra sempre' };
  if (a.until > Date.now()) return { cls: 'on', txt: `Premium até ${fmtDate(a.until)}` };
  return { cls: 'off', txt: 'Grátis' };
}
function row(a) {
  const st = statusOf(a);
  const who = [a.google ? `Google: ${esc(a.google)}` : '', a.tiktok ? `TikTok: @${esc(a.tiktok)}` : '', `criada em ${fmtDate(a.created)}`].filter(Boolean).join(' · ');
  const btns = a.admin ? '' : `
      <button class="btn sm" data-adm="add" data-days="7" data-id="${esc(a.id)}">+7 dias</button>
      <button class="btn sm" data-adm="add" data-days="30" data-id="${esc(a.id)}">+30 dias</button>
      <button class="btn sm" data-adm="add" data-days="365" data-id="${esc(a.id)}">+1 ano</button>
      <button class="btn sm primary" data-adm="forever" data-id="${esc(a.id)}">Liberar pra sempre</button>
      ${a.forever || a.until > Date.now() ? `<button class="btn sm danger" data-adm="remove" data-id="${esc(a.id)}">Tirar Premium</button>` : ''}`;
  return `<div class="adm-row"><div class="adm-who"><b>${esc(a.login)}</b><span class="adm-st ${st.cls}">${st.txt}</span><small class="muted">${who}</small></div><div class="adm-act">${btns}</div></div>`;
}
async function search() {
  const q = $('#adm-q').value.trim();
  try {
    const r = await api('/api/admin/accounts?q=' + encodeURIComponent(q));
    $('#adm-stats').innerHTML = `<div class="stat"><b>${r.total}</b><span>contas no site</span></div><div class="stat"><b>${r.premium}</b><span>com Premium agora</span></div><div class="stat"><b>${r.google}</b><span>entram com Google</span></div>`;
    $('#adm-list').innerHTML = r.accounts.length
      ? r.accounts.map(row).join('') + (r.more ? '<p class="muted" style="font-size:.88rem">Mostrando as 50 mais novas. Procure pelo nome pra achar outra.</p>' : '')
      : '<p class="muted">Nenhuma conta encontrada.</p>';
  } catch (e) { $('#adm-list').innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
$('#adm-search').addEventListener('click', search);
$('#adm-q').addEventListener('keydown', e => { if (e.key === 'Enter') search(); });

// ---------- botões das listas ----------
document.addEventListener('click', async e => {
  const t = e.target;
  const acc = t.closest('[data-adm]');
  if (acc) {
    const action = acc.dataset.adm, login = acc.closest('.adm-row').querySelector('b').textContent;
    if (action === 'remove' && !confirm(`Tirar o Premium da conta ${login}?`)) return;
    acc.disabled = true;
    try { await api('/api/admin/premium', { id: acc.dataset.id, action, days: Number(acc.dataset.days) || 0 }); toast(action === 'remove' ? `Premium tirado de ${login}` : `Premium liberado pra ${login} ✓`); search(); }
    catch { acc.disabled = false; }
    return;
  }
  const ca = t.closest('[data-code-act]');
  if (ca) {
    if (ca.dataset.codeAct === 'delete' && !confirm(`Apagar o código ${ca.dataset.code}? Quem já usou continua com o que ganhou.`)) return;
    await api('/api/admin/code-action', { kind: ca.dataset.kind, code: ca.dataset.code, action: ca.dataset.codeAct }); loadSite();
    return;
  }
  const cc = t.closest('[data-copy-code]');
  if (cc) { navigator.clipboard.writeText(cc.dataset.copyCode).then(() => toast('Copiado ✓'), () => toast(cc.dataset.copyCode)); return; }
  const paid = t.closest('[data-af-paid]');
  if (paid) {
    const v = prompt(`Quanto você pagou pra ${paid.dataset.login} por Pix? (saldo: ${brl(paid.dataset.balance)})`, String(paid.dataset.balance).replace('.', ','));
    if (v === null) return;
    const amount = Number(String(v).replace(/[^\d,.-]/g, '').replace(',', '.'));
    await api('/api/admin/affiliate-paid', { id: paid.dataset.afPaid, amount }); toast('Pagamento registrado ✓'); loadSite();
  }
});
loadSite();
