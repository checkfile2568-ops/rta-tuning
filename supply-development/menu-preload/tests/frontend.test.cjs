'use strict';
// ข้อมูลทั้งหมดเป็นข้อมูลสมมติ ไม่เรียกเซิร์ฟเวอร์จริง · รัน: NODE_PATH=<ที่มี linkedom> node --test supply-development/menu-preload/tests/*.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const src=n=>fs.readFileSync(path.resolve(__dirname,'../../../supply/assets/js',n),'utf8'),tick=()=>new Promise(r=>setTimeout(r,5));
const role=r=>({user:{code:'U1',role:r,dept_id:'D1'},cfg:{approved_archive_version:1},forms:{}});

function fixture(r,over={}){
 const {window,document}=parseHTML('<html><body><main id="view"></main></body></html>'),calls=[],timers=[],state={now:1000,fly:0,peak:0,fail:null,token:'s1'};
 class Clock extends Date{static now(){return state.now}}
 const store=new Map(),App={S:role(r)};
 const ctx=vm.createContext({window:{APP_CONFIG:{API_URL:'https://example.invalid/api'},document},document,navigator:over.navigator||{onLine:true},App,Date:Clock,JSON,Map,Set,WeakSet,Promise,Error,console,clearTimeout(){},setTimeout:(f,ms)=>{if(ms===300)timers.push(f);return 1},
  U:{fy:()=>2570,ymd:()=>'2026-12-25',uuid:()=>'id'},Store:{token:{get:()=>'s1',set(){},del(){}},training:{get:()=>'',set(){}},setScope(){},setEpoch(){},ls:{get:(k,d)=>store.get(k)??d,set:(k,v)=>(store.set(k,v),true)}},
  fetch:async(u,o)=>{const b=JSON.parse(o.body);calls.push(b);state.fly++;state.peak=Math.max(state.peak,state.fly);await tick();state.fly--;if(state.fail&&state.fail.test(b.action))throw Error('offline');
   const data=b.action==='monthlyList'?{months:[{ym:'2026-11',status:'DRAFT'},{ym:'2026-10',status:'CONFIRMED'}]}:{action:b.action};return{text:async()=>JSON.stringify({ok:true,data,realEpoch:'e',catalogVersion:1})}}});
 vm.runInContext(src('api.js')+'\nthis.API=API;',ctx);vm.runInContext(src('smooth.js')+'\nthis.Smooth=Smooth;',ctx);
 const monthly=src('monthly.js');vm.runInContext(monthly.slice(0,monthly.indexOf("App.view('monthly'"))+'\nthis.Monthly=Monthly;',ctx);
 const run=async()=>{timers.splice(0).forEach(f=>f());for(let i=0;i<30;i++)await tick()};
 return{ctx,API:ctx.API,Smooth:ctx.Smooth,App,calls,state,run,document};
}
const names=e=>e.calls.map(c=>c.action);

test('each role preloads only menus it can open, never approvals, signatures, reconcile or audit',async()=>{
 const want={USER:['dashboard','myRequests'],HEAD:['dashboard','myRequests'],
  OFFICER:['queue','issuedList','dashboard','masters','receipts','reorderList','approvedArchiveList','monthlyList','monthlyGet'],
  ADMIN:['dashboard','accounts','masters','getConfig','approvedArchiveList','monthlyList','monthlyGet','listBackups']};
 want.SUPPLY_HEAD=want.OFFICER;
 for(const r of Object.keys(want)){const e=fixture(r);await e.API.call('me');e.calls.length=0;e.Smooth.warmMenus('home');await e.run();assert.deepEqual(names(e).sort(),want[r].slice().sort(),r);assert.ok(e.state.peak<=2,r+' peak '+e.state.peak)}
});
test('preload skips saved-data mode, same-page refresh, short gaps and data already held',async()=>{
 const slow=fixture('ADMIN',{navigator:{onLine:true,connection:{saveData:true}}});await slow.API.call('me');slow.calls.length=0;slow.Smooth.warmMenus('home');await slow.run();assert.equal(slow.calls.length,0);
 const e=fixture('USER');await e.API.call('me');e.calls.length=0;e.Smooth.warmMenus('home');await e.run();assert.equal(e.calls.length,2);
 e.state.now+=130000;e.Smooth.warmMenus('home');await e.run();assert.equal(e.calls.length,2,'home refreshing itself');
 e.Smooth.warmMenus('my');await e.run();assert.deepEqual(names(e).slice(2),['myRequests'],'only the expired queue-type read');
 await e.API.write('favoriteSet',{});e.calls.length=0;e.Smooth.warmMenus('dash');await e.run();assert.equal(e.calls.length,0,'within one minute');
});
test('connection failure stops the preload and leaves menus to load normally',async()=>{const e=fixture('ADMIN');await e.API.call('me');e.calls.length=0;e.state.fail=/./;e.Smooth.warmMenus('home');await e.run();assert.ok(e.calls.length<=2);assert.equal(e.API.peek('masters'),null)});
test('snapshot ages: work queues 2 minutes, display menus 10 minutes',async()=>{const e=fixture('ADMIN');await e.API.call('me');await e.API.call('queue');await e.API.call('masters');e.state.now+=120001;assert.equal(e.API.peek('queue'),null);assert.ok(e.API.peek('masters'));e.state.now+=480000;assert.equal(e.API.peek('masters'),null)});
test('account, unlock, backup, archive and repair actions also discard snapshots',async()=>{for(const a of ['accountCreate','accountResetPin','unlockAccount','backupNow','approvedArchivePrepare','repairOp']){const e=fixture('ADMIN');await e.API.call('me');await e.API.call('accounts');assert.ok(e.API.peek('accounts'));await e.API.call(a);assert.equal(e.API.peek('accounts'),null,a)}});
test('snapshots do not cross account, role or sign-out',async()=>{const e=fixture('ADMIN');await e.API.call('me');await e.API.call('accounts');e.App.S.user={code:'U1',role:'USER',dept_id:'D1'};assert.equal(e.API.peek('accounts'),null);e.App.S.user={code:'U1',role:'ADMIN',dept_id:'D1'};assert.ok(e.API.peek('accounts'));e.API.setToken('');e.API.setToken('s1');assert.equal(e.API.peek('accounts'),null)});
test('approval, signing, reconcile, audit and request detail are never held',async()=>{const e=fixture('SUPPLY_HEAD');await e.API.call('me');for(const a of ['approvals','signContext','mySignature','signerList','reconcile','repairs','auditLog','getRequest','approvedArchivePdf']){await e.API.call(a);assert.equal(e.API.peek(a),null,a);e.API.remember(a,undefined,{x:1});assert.equal(e.API.peek(a),null,a)}});
test('monthly default month: kept choice, else newest unconfirmed, else newest',()=>{const {Monthly}=fixture('ADMIN').ctx,l={months:[{ym:'3',status:'CONFIRMED'},{ym:'2',status:'DRAFT'},{ym:'1',status:'NONE'}]};assert.equal(Monthly.pick(l,'1'),'1');assert.equal(Monthly.pick(l,'9'),'2');assert.equal(Monthly.pick({months:[l.months[0]]}),'3');assert.equal(Monthly.pick({months:[]}),undefined)});
