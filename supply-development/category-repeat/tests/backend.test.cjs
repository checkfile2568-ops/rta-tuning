'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {createEnv}=require('../../training/tests/gas-mock.cjs');
const gasDir=process.env.GAS_TEST_DIR;
function good(r){assert.equal(r.ok,true,JSON.stringify(r.error));return r.data}
function bad(r,code){assert.equal(r.ok,false,JSON.stringify(r));assert.equal(r.error.code,code)}
function fixture(rule='ONE_PENDING'){
 const e=createEnv({gasDir,strictLock:true});e.call('setup');e.call('setupDemo');e.call('assignSupplyHead','D002');
 const b=e.books[e.props.DB_ID];for(const n of ['REQUESTS','REQUEST_ITEMS','REQUEST_EVENTS','STOCK_LEDGER','STOCK_LOTS'])b.getSheetByName(n).data.splice(1);
 const cats=b.getSheetByName('CATEGORIES'),mats=b.getSheetByName('MATERIALS'),base=mats.data[1].slice();cats.data.splice(1);mats.data.splice(1);
 const names=['วัสดุสำนักงาน','วัสดุคอมพิวเตอร์','วัสดุไฟฟ้าและวิทยุ','วัสดุก่อสร้าง','วัสดุอื่น'];
 names.forEach((name,i)=>{cats.data.push(cats.data[0].map(k=>({cat_id:'C'+i,name,active:true,order:i}[k]??'')));const m={...Object.fromEntries(mats.data[0].map((k,j)=>[k,base[j]])),mat_id:'M'+i,cat_id:'C'+i,name,balance:100,reserved:0,max_per_request:20,active:true};mats.data.push(mats.data[0].map(k=>m[k]??''))});
 const cfg=(k,v)=>{const sh=b.getSheetByName('CONFIG'),row=sh.data.find(r=>r[0]===k);if(row)row[1]=v;else sh.data.push([k,v]);e.call('resetDb_')};
 cfg('request_rule',rule);cfg('rw_mode','ALWAYS');e.call('resetDb_');
 const login=(code,pin)=>good(e.post({action:'login',data:{code,pin}})).token;
 const s={e,b,cfg,u:login('D001','1357'),h:login('D002','2468'),o:login('D003','1470')};
 s.call=(t,action,data={},uuid=crypto.randomUUID())=>e.post({action,token:t,data,client_uuid:uuid,real_epoch:e.call('realTrialEpoch_')});
 s.send=(ids,extra={},uuid)=>s.call(s.u,'submitRequest',{items:ids.map(mat_id=>({mat_id,qty:1})),...extra},uuid);
 s.change=(n,id,k,v)=>{const sh=b.getSheetByName(n);sh.data.find((r,i)=>i&&r[0]===id)[sh.data[0].indexOf(k)]=v;e.call('resetDb_')};
 s.closed=()=>{s.cfg('rw_mode','MONTHLY');s.cfg('rw_cats','C0,C1,C2,C3');e.ctx.requestWindow_=()=>({mode:'MONTHLY',open:false,cats:e.call('rwCats_'),cat_names:['วัสดุสำนักงาน'],repeat_cats:e.call('repeatCategoryIds_'),urgent_enabled:true})};
 return s;
}
test('each exempt category can repeat while an office request is pending',()=>{const s=fixture();good(s.send(['M0']));for(const id of ['M1','M2','M3'])for(let i=0;i<3;i++)assert.equal(good(s.send([id])).status,'PENDING_APPROVAL');bad(s.send(['M0']),'HAS_PENDING');assert.equal(s.e.sheetRows('REQUESTS').length,10)});
test('an exempt pending request does not hold up office supplies, while mixed pending requests retain office rule',()=>{const s=fixture();good(s.send(['M1']));good(s.send(['M0','M2']));bad(s.send(['M0']),'HAS_PENDING');good(s.send(['M2','M3']))});
test('office pending and returned statuses keep their original restrictions',()=>{for(const status of ['PENDING_APPROVAL','PENDING_PREP','RETURNED']){const s=fixture(),r=good(s.send(['M0']));s.change('REQUESTS',r.req_id,'status',status);if(status==='PENDING_PREP')s.change('REQUESTS',r.req_id,'approval_role_snapshot','SUPPLY_HEAD');bad(s.send(['M0']),'HAS_PENDING');good(s.send(['M1']))}});
test('NO_DUP_MAT still rejects duplicate office items but allows repeated exempt materials',()=>{const s=fixture('NO_DUP_MAT');good(s.send(['M0','M1']));bad(s.send(['M0','M2']),'DUP_MATERIAL');good(s.send(['M1']));good(s.send(['M1']))});
test('closed monthly window exempts all three categories even if old settings included them; mixed office request still waits',()=>{const s=fixture();s.closed();assert.deepEqual(Array.from(s.e.call('rwCats_')),['C0']);good(s.send(['M1','M2','M3']));bad(s.send(['M0','M1']),'WINDOW_CLOSED');good(s.send(['M0'],{urgent:true,urgent_reason:'ข้อมูลจำลองเร่งด่วน'}))});
test('saved window settings cannot put exempt categories back into monthly rounds and keep office days intact',()=>{const s=fixture();good(s.call(s.o,'requestWindowSave',{mode:'MONTHLY',days:7,cats:['C0','C1','C2','C3'],urgent_enabled:true}));const w=s.e.call('requestWindow_');assert.equal(w.days,7);assert.deepEqual(Array.from(w.cats),['C0']);assert.deepEqual(Array.from(w.repeat_cats),['C1','C2','C3']);bad(s.call(s.o,'requestWindowSave',{mode:'MONTHLY',days:5,cats:['C1','C2','C3']}),'BAD_VALUE')});
test('returned exempt request can be resubmitted while office request is pending',()=>{const s=fixture(),r=good(s.send(['M1']));good(s.call(s.h,'returnRequest',{req_id:r.req_id,note:'แก้ไขข้อมูลจำลอง'}));good(s.send(['M0']));good(s.call(s.u,'resubmitRequest',{req_id:r.req_id,items:[{mat_id:'M1',qty:2}]}));assert.equal(s.e.sheetRows('MATERIALS').find(m=>m.mat_id==='M1').reserved,2)});
test('repeat requests still enforce stock, per-request quantity, pause, active flag and idempotent retries',()=>{const s=fixture(),uuid=crypto.randomUUID();const r=good(s.send(['M1'],{},uuid));assert.equal(good(s.send(['M1'],{},uuid)).req_id,r.req_id);assert.equal(s.e.sheetRows('MATERIALS').find(m=>m.mat_id==='M1').reserved,1);bad(s.send(['M1'],{items:[{mat_id:'M1',qty:21}]}),'ITEM_ERRORS');s.change('MATERIALS','M2','balance',0);bad(s.send(['M2']),'ITEM_ERRORS');s.change('MATERIALS','M3','active',false);bad(s.send(['M3']),'ITEM_ERRORS');s.cfg('requests_paused',true);bad(s.send(['M1']),'PAUSED')});
test('unknown categories and materials do not gain exemptions',()=>{const s=fixture();good(s.send(['M4']));bad(s.send(['M4']),'HAS_PENDING');bad(s.send(['UNKNOWN']),'HAS_PENDING');assert.equal(s.e.call('repeatMaterial_','UNKNOWN'),false)});
test('owner activates office monthly rounds preserving duration and urgency without inventory or request writes',()=>{const s=fixture();s.cfg('rw_days',7);s.cfg('urgent_enabled',false);const before=JSON.stringify(['REQUESTS','REQUEST_ITEMS','MATERIALS','STOCK_LEDGER','STOCK_LOTS'].map(n=>s.e.sheetRows(n)));s.e.call('enableOfficeRequestRounds');const w=s.e.call('requestWindow_');assert.equal(w.mode,'MONTHLY');assert.equal(w.days,7);assert.equal(w.urgent_enabled,false);assert.deepEqual(Array.from(w.cats),['C0']);assert.equal(JSON.stringify(['REQUESTS','REQUEST_ITEMS','MATERIALS','STOCK_LEDGER','STOCK_LOTS'].map(n=>s.e.sheetRows(n))),before)});
