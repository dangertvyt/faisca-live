import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read = file => fs.readFileSync(new URL('../'+file, import.meta.url),'utf8');
const script = read('public/js/desktop-controls.js'), panel = read('public/painel.html'), panelJS = read('public/js/painel.js');
assert.match(panelJS, /\['teclas', 'Simular teclas'\]/);
assert.match(panelJS, /\['aplicativo', 'Aplicativo Windows'\]/);
for (const id of ['teclas','aplicativo']) assert.match(panel, new RegExp('id="tab-'+id+'"'));
for (const id of ['window','refresh','arm','stop','test']) assert.match(panel, new RegExp('id="desktop-key-'+id+'" disabled'));
assert.match(panel,/desktop-controls\.js\?v=1\.5/);
function fixture(native) {
  const elements = new Map(), calls = [], hostEvents = {};
  function element() {
    return {disabled:true,hidden:false,value:'-1',checked:false,children:[],handlers:{},addEventListener(n,fn){this.handlers[n]=fn;},replaceChildren(){this.children=[];},append(e){this.children.push(e);}};
  }
  const document = {getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);},createElement:element};
  const host = {postMessage:m=>calls.push(JSON.parse(JSON.stringify(m))),addEventListener:(n,fn)=>hostEvents[n]=fn};
  vm.runInNewContext(script,{window:native?{chrome:{webview:host}}:{},document});
  return {get:id=>document.getElementById('desktop-key-'+id),elements,calls,hostEvents};
}
const browser=fixture(false);
assert.equal(browser.get('refresh').disabled,true);
assert.equal(browser.calls.length,0);
const app=fixture(true);
assert.deepEqual(app.calls,[{kind:'panelControl',data:{command:'state'}}]);
const deliver = data=>app.hostEvents.message({data:{kind:'faisca:desktop-state',data}});
deliver({version:'1.2',windows:[]});
assert.equal(app.get('refresh').disabled,true);
deliver({version:'1.3',windows:[{id:0,title:'Emulador <texto>'}],listVersion:3,selected:-1,armed:false,online:true,status:'Selecione'});
assert.equal(app.get('refresh').disabled,false);
assert.equal(app.get('arm').disabled,true);
assert.equal(app.get('window').children[1].textContent,'Emulador <texto>');
app.get('refresh').handlers.click({isTrusted:false});assert.equal(app.calls.length,1);
app.get('refresh').handlers.click({isTrusted:true});
assert.equal(app.calls.at(-1).data.command,'refresh');
app.get('window').value='0';app.get('window').handlers.change({isTrusted:true});
assert.deepEqual(app.calls.at(-1).data,{command:'select',id:0,listVersion:3});
deliver({version:'1.3',windows:[{id:0,title:'Emulador'}],listVersion:3,selected:0,armed:false,online:true,status:'Pronto'});
assert.equal(app.get('arm').disabled,false);
app.get('arm').checked=true;app.get('arm').handlers.change({isTrusted:true});
assert.deepEqual(app.calls.at(-1).data,{command:'arm',enabled:true});
deliver({version:'1.3',windows:[{id:0,title:'Emulador'}],listVersion:3,selected:0,armed:true,online:true,status:'Ativo'});
assert.equal(app.get('test').disabled,false);
app.get('test').handlers.click({isTrusted:true});assert.equal(app.calls.at(-1).data.command,'testLast');
app.get('stop').handlers.click({isTrusted:true});assert.equal(app.calls.at(-1).data.command,'stop');
deliver({version:'1.3',windows:[],listVersion:4,selected:-1,armed:false,online:false,status:'Desconectado'});
assert.equal(app.get('test').disabled,true);assert.equal(app.get('arm').disabled,true);
const server = read('server.js'), start=server.indexOf('// Pacotes Windows versionados'), end=server.indexOf('app.use(express.static',start);
const routes = new Map();
vm.runInNewContext(server.slice(start,end),{app:{get:(url,fn)=>routes.set(url,fn)},path:{join:(...parts)=>parts.join('/')},__dirname:'/app'});
for(const name of ['Faisca-Live-Setup-V1.5.exe','Faisca-Live-Windows-V1.5.zip','Faisca-Live-Windows-V1.3.zip','Faisca-Live-Windows-V1.2-Teste-Direto.zip']){
  const url='/downloads/'+name;
  assert.ok(panel.includes(url));
  assert.ok(fs.statSync(new URL('../downloads/'+name,import.meta.url)).size>1000);
  let download;
  routes.get(url)({}, {setHeader:(k,v)=>assert.equal(v,'nosniff'),download:(path,filename)=>download={path,filename}});
  assert.deepEqual(download,{path:'/app/downloads/'+name,filename:name});
}
assert.ok(read('public/index.html').includes('/downloads/Faisca-Live-Setup-V1.5.exe'));
console.log('OK: abas, navegador e V1.2 desativados, estado V1.3, controles locais, download versionado e anexos.');

assert.match(panel,/id="desktop-permission-note"/);
assert.match(panel,/Prefira usar ambos normalmente/);
assert.match(panel,/Executar como administrador<\/b> somente se necessário/);
console.log('OK: orientação de permissões somente quando necessária.');
deliver({version:'1.3',appVersion:'1.5',glass:16,windows:[],listVersion:5,selected:-1,armed:false,online:false,status:''});
const slider=app.elements.get('glass-percent');
assert.equal(slider.value,16);slider.value='34';slider.handlers.change({isTrusted:true});
assert.deepEqual(app.calls.at(-1).data,{command:'glass',percent:34});
