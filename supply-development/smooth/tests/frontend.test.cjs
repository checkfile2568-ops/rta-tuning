'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const web=path.resolve(__dirname,'../../../supply'),read=n=>fs.readFileSync(path.join(web,'assets/js',n),'utf8');
function fixture({reduce=false,intersect=false}={}) {
  const {window,document}=parseHTML('<html><body><div id="root"></div></body></html>');
  const calls=[],frames=new Map(),timers=new Map();let frameId=0,timerId=0,token='token1',scope='',epoch='epoch1',io;
  window.matchMedia=()=>({matches:reduce,addEventListener(){},removeEventListener(){}});window.scrollTo=()=>{};
  window.requestAnimationFrame=()=>{};
  window.IntersectionObserver=intersect?function(fn){io={fn,observe(){},unobserve(){},disconnect(){}};return io}:undefined;
  const API={call:async(a,d)=>{calls.push([a,d]);return{action:a}},token:()=>token,setToken:t=>token=t,scope:()=>scope,epoch:()=>epoch,on(){},pendingWrite(){},setCatalogVersion(){}};
  const noop=()=>{},U={$:s=>document.querySelector(s),$$:s=>Array.from(document.querySelectorAll(s)),esc:s=>String(s??'').replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c])),brk:s=>s,APP_NAME:'ตัวอย่าง',nameHtml:u=>u.name||'',roleHtml:s=>s,thDate:()=>'',fy:()=>2570,refreshGreeting:noop,fitNames:noop,bindPeriodTilt:noop,toast:noop,debounce:fn=>fn};
  const storage=new Map(),Store={ls:{get:(k,d)=>storage.has(k)?storage.get(k):d,set:(k,v)=>{storage.set(k,v);return true},del:k=>storage.delete(k)},get:async()=>null,set:noop,clearCatalogs:noop,resume:{take:()=>false}};
  const ctx=vm.createContext({window,document,API,U,Store,console,Date,Intl,WeakSet,Map,Promise,location:{hash:'#/home',pathname:'/supply/',search:''},history:{replaceState(){}},navigator:{},setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId},clearTimeout:id=>timers.delete(id),setInterval:noop,requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId},cancelAnimationFrame:id=>frames.delete(id),IntersectionObserver:window.IntersectionObserver,MutationObserver:window.MutationObserver,matchMedia:window.matchMedia,CustomEvent:window.CustomEvent,Training:{banner:()=>''},RealTrial:{banner:()=>''},Outbox:{load:noop,pending:()=>[],resumeAll:async()=>[]}});
  vm.runInContext(read('smooth.js')+'\nthis.Smooth=Smooth;',ctx);
  return {ctx,window,document,API,U,Store,calls,frames,timers,Smooth:ctx.Smooth,setToken:t=>token=t,setScope:s=>scope=s,setEpoch:e=>epoch=e,intersect:()=>io.fn([{target:document.querySelector('.kpi b'),isIntersecting:true}]),frame:time=>{const all=[...frames.values()];frames.clear();all.forEach(fn=>fn(time))},app:()=>{vm.runInContext(read('app.js')+'\nthis.App=App;this.Login=Login;',ctx);return ctx}};
}
const me=role=>({user:{code:'SAMPLE',role},cfg:{},departments:[]});
test('home prefetch is single-use and role-specific, and skips incomplete profiles',async()=>{
  for(const [role,action]of[['ADMIN','dashboard'],['OFFICER','queue'],['SUPPLY_HEAD','queue'],['USER','myRequests'],['HEAD','myRequests']]){
    const e=fixture(),data=action==='dashboard'?{dept_id:'ALL'}:action==='myRequests'?{limit:5}:{};
    e.Smooth.prepareHome(me(role));await e.Smooth.homeRead(action,data);assert.equal(e.calls.length,1);await e.Smooth.homeRead(action,data);assert.equal(e.calls.length,2);
  }
  const e=fixture();e.Smooth.prepareHome({...me('ADMIN'),needDept:true});e.Smooth.prepareHome({...me('USER'),needPosition:true});assert.equal(e.calls.length,0);
});
test('prefetch never crosses sessions, workspaces or mismatched parameters',async()=>{
  for(const change of[e=>e.setToken('different'),e=>e.setScope('training'),e=>e.setEpoch('next')]){const e=fixture();e.Smooth.prepareHome(me('USER'));change(e);await e.Smooth.homeRead('myRequests',{limit:5});assert.equal(e.calls.length,2)}
  const e=fixture();e.Smooth.prepareHome(me('USER'));await e.Smooth.homeRead('myRequests',{limit:10});assert.equal(e.calls.length,2);
});
test('failed warm reads are handled and presented when consumed',async()=>{const e=fixture();e.API.call=async()=>{throw new Error('offline')};e.Smooth.prepareHome(me('ADMIN'));await assert.rejects(e.Smooth.homeRead('dashboard',{dept_id:'ALL'}),/offline/)});
test('counter starts only on visibility, preserves exact decimals and exposes final accessible value',()=>{
  const e=fixture({intersect:true}),root=e.document.querySelector('#root');root.innerHTML='<div class="kpi"><b>228,750.25</b></div><input value="27"><table><tr><td>943</td></tr></table>';
  e.Smooth.metrics(root);const face=root.querySelector('.metric-face');assert.equal(face.textContent,'0.00');assert.equal(e.frames.size,0);assert.equal(root.querySelector('.metric-exact').textContent,'228,750.25');assert.equal(face.getAttribute('aria-hidden'),'true');
  e.intersect();e.frame(0);e.frame(900);assert.ok(Number(face.textContent.replace(/,/g,''))>0);e.frame(1800);assert.equal(face.textContent,'228,750.25');assert.equal(root.querySelector('input').value,'27');assert.equal(root.querySelector('td').textContent,'943');assert.equal(e.frames.size,0);
});
test('reduced motion displays exact values immediately; leaving cancels old frames',()=>{
  const e=fixture({reduce:true}),root=e.document.querySelector('#root');root.innerHTML='<div class="kpi"><b>1,234</b></div>';e.Smooth.metrics(root);assert.equal(root.querySelector('.metric-face').textContent,'1,234');assert.equal(e.frames.size,0);
  const a=fixture(),r=a.document.querySelector('#root');r.innerHTML='<div class="kpi"><b>456</b></div>';a.Smooth.metrics(r);assert.equal(a.frames.size,1);a.Smooth.metrics(null);assert.equal(a.frames.size,0);
});
test('new asynchronous statistic cards are discovered without animating unrelated text',async()=>{
  const e=fixture({reduce:true}),root=e.document.querySelector('#root');e.Smooth.metrics(root);root.innerHTML='<div class="kpi"><b>12</b></div><b>99</b>';await Promise.resolve();await Promise.resolve();assert.equal(root.querySelectorAll('.metric-3d').length,1);
});
test('menu loading traces its frame immediately, clears busy on data readiness and never creates an overlay',()=>{
  const e=fixture(),root=e.document.querySelector('#root');root.innerHTML='<main><section class="card">ข้อมูล</section></main>';const main=root.querySelector('main'),card=root.querySelector('.card');const done=e.Smooth.routeLoading(main);
  assert.equal(main.getAttribute('aria-busy'),'true');assert.ok(card.querySelector('svg.gold-trace-line'));assert.equal(e.document.querySelector('#app-load'),null);assert.equal(e.document.querySelector('.load-orbit'),null);
  done();assert.equal(main.hasAttribute('aria-busy'),false);assert.ok(card.querySelector('.gold-trace-line'));[...e.timers.values()].find(t=>t.ms<=850).fn();assert.equal(card.querySelector('.gold-trace-line'),null);
});
async function pin(e,value){const input=e.document.querySelector('#pinin');input.value=value;input.dispatchEvent(new e.window.Event('input'));for(let i=0;i<10;i++)await Promise.resolve()}
test('wrong PIN does not prefetch private data and keeps the login retry available',async()=>{
  const e=fixture(),app=e.app();e.Store.ls.set('last_acct',{code:'SAMPLE',name:'ผู้ใช้ทดสอบ'});e.API.call=async(a)=>{e.calls.push([a]);throw new Error('PIN ไม่ถูกต้อง')};app.Login.show();await pin(e,'0000');assert.deepEqual(e.calls.map(x=>x[0]),['login']);assert.match(e.document.querySelector('#err').textContent,/PIN/);assert.equal(e.document.querySelector('#pinin').disabled,false);
});
test('authorized reads start immediately after PIN success, with no artificial transition delay',async()=>{
  const e=fixture(),app=e.app();app.App.afterLogin=async()=>{};e.Store.ls.set('last_acct',{code:'SAMPLE',name:'ผู้ใช้ทดสอบ'});e.API.call=async(a,d)=>{e.calls.push([a,d]);if(a==='login')return{token:'new',user:{name:'ผู้ใช้ทดสอบ'}};if(a==='me')return me('ADMIN');return {materials:[],units:[],categories:[]}};app.Login.show();await pin(e,'2468');assert.deepEqual(e.calls.map(x=>x[0]),['login','me','catalog','dashboard']);assert.equal([...e.timers.values()].some(t=>t.ms===240),false);
});
test('public home assets are prefetched once without reading private data, and respect data saver',()=>{
  const e=fixture();e.Smooth.prepareAssets();e.Smooth.prepareAssets();assert.equal(e.calls.length,0);assert.equal(e.timers.size,1);[...e.timers.values()][0].fn();assert.equal(e.document.querySelectorAll('link[data-home-prefetch]').length,1);assert.equal(e.document.querySelector('link').getAttribute('href'),'assets/vendor/chart.umd.js');
  const reduced=fixture();reduced.ctx.navigator.connection={saveData:true};reduced.Smooth.prepareAssets();assert.equal(reduced.timers.size,0);assert.equal(reduced.calls.length,0);
});
test('late route completion cannot remove the gold frame of a newer navigation',()=>{
  const e=fixture(),root=e.document.querySelector('#root');root.innerHTML='<main><section class="card">ข้อมูล</section></main>';const main=root.querySelector('main'),card=root.querySelector('.card');
  const first=e.Smooth.routeLoading(main),second=e.Smooth.routeLoading(main);first();assert.equal(main.getAttribute('aria-busy'),'true');assert.equal(card.querySelectorAll('.gold-trace-line').length,1);second();assert.equal(main.hasAttribute('aria-busy'),false);
});
test('PIN keeps its original in-form loading; home data is awaited before animating metrics',async()=>{
  const e=fixture(),app=e.app();e.Store.ls.set('last_acct',{code:'SAMPLE',name:'ผู้ใช้ทดสอบ'});app.Login.show();e.Smooth.loginLoading('กำลังเตรียมหน้าแรก');const pinPanel=e.document.querySelector('#login-wait');assert.equal(pinPanel.hidden,false);assert.ok(pinPanel.closest('#pin-stage'));assert.ok(pinPanel.querySelector('.wait-dots'));assert.ok(pinPanel.querySelector('.wait-shimmer'));
  let release,complete=false;app.App.view('home',{title:'หน้าแรก',render:async el=>{el.innerHTML='<section class="card"><div class="kpi"><b>337</b></div></section>';await new Promise(r=>release=r)}});
  const work=app.App.afterLogin({...me('USER'),counts:{}},{materials:[],units:[],categories:[]}).then(()=>complete=true);await Promise.resolve();assert.equal(complete,false);assert.equal(pinPanel.isConnected,false);assert.equal(e.document.querySelector('#view').getAttribute('aria-busy'),'true');assert.equal(e.document.querySelector('.metric-face'),null);
  release();await work;assert.equal(complete,true);assert.equal(e.document.querySelector('#view').hasAttribute('aria-busy'),false);assert.ok(e.document.querySelector('.metric-face'));assert.equal(e.document.querySelector('#app-load'),null);
});
test('slow PIN hint is confined to its current phase and clears when returning to the keypad',()=>{
  const e=fixture(),app=e.app();e.Store.ls.set('last_acct',{code:'SAMPLE',name:'ผู้ใช้ทดสอบ'});app.Login.show();e.Smooth.loginLoading('กำลังตรวจสอบ PIN');const stale=[...e.timers.values()].find(t=>t.ms===8000).fn;stale();assert.match(e.document.querySelector('#login-wait-hint').textContent,/เซิร์ฟเวอร์/);e.Smooth.loginLoading('');assert.equal(e.document.querySelector('#login-wait').hidden,true);e.Smooth.loginLoading('กำลังเตรียมหน้าแรก');stale();assert.equal(e.document.querySelector('#login-wait-hint').textContent,'กรุณารอสักครู่');e.Smooth.loginLoading('PIN ถูกต้อง',true);assert.ok(e.document.querySelector('.pin-ok-mark'));e.Smooth.loginLoading('');assert.equal(e.document.querySelector('#login-wait').hidden,true);
});
test('menu border preserves children and positioning; stale cleanup never removes a newer trace',()=>{
  const e=fixture(),root=e.document.querySelector('#root');root.innerHTML='<a href="#/dash" style="position:relative"><input value="29">สถิติ</a>';const link=root.querySelector('a'),first=e.Smooth.traceMenu(link),second=e.Smooth.traceMenu(link);first();assert.equal(link.querySelectorAll('.gold-trace-line').length,1);assert.equal(link.querySelector('input').value,'29');assert.equal(link.querySelector('svg').getAttribute('aria-hidden'),'true');second();assert.equal(link.querySelector('.gold-trace-line'),null);assert.equal(link.style.position,'relative');
});
test('click feedback covers menu links and tab buttons but ignores external links and modified clicks',()=>{
  const e=fixture(),root=e.document.querySelector('#root');root.innerHTML='<a href="#/dash">สถิติ</a><a href="https://example.com">อื่น</a><div class="seg"><button>สรุป</button></div>';
  const links=root.querySelectorAll('a');let event=new e.window.Event('click',{bubbles:true});event.ctrlKey=true;links[0].dispatchEvent(event);assert.equal(root.querySelector('.gold-trace-line'),null);links[1].dispatchEvent(new e.window.Event('click',{bubbles:true}));assert.equal(root.querySelector('.gold-trace-line'),null);links[0].dispatchEvent(new e.window.Event('click',{bubbles:true}));root.querySelector('button').dispatchEvent(new e.window.Event('click',{bubbles:true}));assert.equal(root.querySelectorAll('.gold-trace-line').length,2);
});
test('required PIN changes do not start private bootstrap requests',async()=>{
  const e=fixture(),app=e.app();e.Store.ls.set('last_acct',{code:'SAMPLE',name:'ผู้ใช้ทดสอบ'});e.API.call=async(a)=>{e.calls.push([a]);return{token:'temporary',user:{name:'ผู้ใช้ทดสอบ'},mustChangePin:true,pinChangeAllowed:false}};app.Login.show();await pin(e,'2468');assert.deepEqual(e.calls.map(x=>x[0]),['login']);
});
test('fast route changes preserve the current screen and active menu after late completion',async()=>{
  const e=fixture(),app=e.app();Object.assign(app.App.S,{user:{code:'SAMPLE',role:'USER',name:'ตัวอย่าง'},me:{counts:{}},cfg:{}});let release;
  app.App.view('home',{title:'หน้าแรก',render:async el=>{el.innerHTML='หน้าแรก';await new Promise(r=>release=r)}});app.App.view('my',{title:'คำขอ',render:async el=>{el.innerHTML='หน้าคำขอ'}});
  const old=app.App.render();e.ctx.location.hash='#/my';await app.App.render();release();await old;assert.equal(e.document.querySelector('#view').textContent,'หน้าคำขอ');assert.equal(e.document.querySelector('#nav [aria-current=page]').dataset.nav,'my');
});
test('name searches share in-flight requests and stale results cannot select the wrong name',async()=>{
  const e=fixture(),app=e.app(),requests=[];e.API.call=(a,d)=>{e.calls.push([a,d]);return new Promise(resolve=>requests.push(resolve))};app.Login.show();const q=e.document.querySelector('#q');q.value='สม';q.dispatchEvent(new e.window.Event('input'));e.document.querySelector('#acct-refresh').onclick();assert.equal(e.calls.length,1);
  q.value='พร';q.dispatchEvent(new e.window.Event('input'));requests[0]([{code:'OLD',name:'สมมติ',ready:true}]);await new Promise(setImmediate);assert.doesNotMatch(e.document.querySelector('#res').textContent,/สมมติ/);
  requests[1]([{code:'NEW',name:'พรตัวอย่าง',ready:true}]);await new Promise(setImmediate);assert.match(e.document.querySelector('#res').textContent,/พรตัวอย่าง/);
  q.dispatchEvent(new e.window.Event('input'));assert.equal(e.calls.length,2);assert.match(e.document.querySelector('#res').textContent,/พรตัวอย่าง/);assert.doesNotMatch(e.document.querySelector('#res').textContent,/กำลังค้นหา/);
});
