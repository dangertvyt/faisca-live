// Controls for the trusted Windows 1.3 host. A normal browser never controls native windows.
(function () {
  const host = window.chrome && window.chrome.webview;
  const get = id => document.getElementById('desktop-key-' + id);
  const notice = get('notice'), windowSelect = get('window'), refresh = get('refresh'), arm = get('arm'), stop = get('stop'), test = get('test'), status = get('status'), indicator = get('indicator');
  if (!host || typeof host.postMessage !== 'function' || typeof host.addEventListener !== 'function') return;
  let state = null;
  const send = (command, data = {}) => host.postMessage({kind: 'panelControl', data: {command, ...data}});
  const slider=document.getElementById('glass-percent');
  if(slider && slider.addEventListener){
    slider.addEventListener('input',()=>document.getElementById('glass-label').textContent=slider.value+'%');
    slider.addEventListener('change',e=>{if(e.isTrusted && state)send('glass',{percent:Number(slider.value)});});
  }
  function render(next) {
    if (!next || next.version !== '1.3' || !Array.isArray(next.windows) || !Number.isInteger(next.listVersion) || !Number.isInteger(next.selected)) return;
    state = next;
    if(slider && Number.isInteger(next.glass)){
      document.getElementById('glass-controls').hidden=false;
      document.getElementById('glass-help').hidden=true;
      slider.value=next.glass;
      document.getElementById('glass-label').textContent=next.glass+'%';
    }
    notice.hidden = true;
    windowSelect.replaceChildren();
    const placeholder = document.createElement('option'); placeholder.value = '-1'; placeholder.textContent = 'Selecione uma janela'; windowSelect.append(placeholder);
    for (const entry of next.windows) {
      if (!Number.isInteger(entry.id) || typeof entry.title !== 'string') continue;
      const option = document.createElement('option'); option.value = String(entry.id); option.textContent = entry.title; windowSelect.append(option);
    }
    windowSelect.value = String(next.selected);
    windowSelect.disabled = false; refresh.disabled = false;
    arm.checked = next.armed === true;
    arm.disabled = !next.online || next.selected < 0;
    stop.disabled = !next.armed;
    test.disabled = !next.armed || !next.online;
    indicator.textContent = next.armed ? 'Teclas ativas' : 'Teclas desativadas';
    indicator.className = 'pill ' + (next.armed ? 'ok' : 'bad');
    status.textContent = typeof next.status === 'string' ? next.status : '';
  }
  host.addEventListener('message', event => {
    if (event.data && event.data.kind === 'faisca:desktop-state') render(event.data.data);
  });
  refresh.addEventListener('click', e => { if (e.isTrusted && state) send('refresh'); });
  windowSelect.addEventListener('change', e => { if (e.isTrusted && state) send('select', {id: Number(windowSelect.value), listVersion: state.listVersion}); });
  arm.addEventListener('change', e => { if (e.isTrusted && state) send('arm', {enabled: arm.checked}); });
  stop.addEventListener('click', e => { if (e.isTrusted && state) send('stop'); });
  test.addEventListener('click', e => { if (e.isTrusted && state) send('testLast'); });
  send('state');
  // Old native versions intentionally ignore this request; controls remain disabled.
  document.getElementById('nav').addEventListener('click', e => {
    if (e.isTrusted && e.target.closest('[data-tab="teclas"]')) send('state');
  });
})();
