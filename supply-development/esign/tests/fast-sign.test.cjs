'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const web=path.resolve(__dirname,'../../../supply');
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function request(){return{req_id:'R1',req_no:'บก 2570/0001',requester_name:'ผู้ขอเบิก ทดสอบ',requester_position:'เจ้าหน้าที่',dept_name:'ส่วนงานทดสอบ',created_at:'2026-12-03T01:00:00Z',items:[{name:'กระดาษ',unit_name:'รีม',qty_req:3,qty_approved:3,qty_issued:3}],signs:{},sign_slots:['REQ'],sign_content_hash:'CURRENT'}};
function env(){
 const {window,document}=parseHTML('<html><body><main id="v"></main></body></html>');
 window.HTMLCanvasElement.prototype.getContext=()=>({});
 const views={},calls=[],toasts=[],S={user:{code:'U1',role:'USER'},cfg:{org_name:'ศาลจังหวัดลพบุรี',req_sign_mode:'ESIGN',req_sign_method:'SAVED',esign_version:'1.13.0',esign_context_version:1},forms:{},me:{}};
 const api={scope:()=>'',call:async(a,d)=>{calls.push(a);return{}},write:async(a,d)=>{calls.push(a);return{signed:true}}};
 let renders=0;
 const ctx=vm.createContext({window,document,console,Date,Intl,setTimeout:()=>{},clearTimeout(){},location:{href:'https://example.invalid/',hash:''},getComputedStyle:()=>({fontSize:'17px',paddingTop:'0px'}),API:api,App:{S,view:(n,v)=>views[n]=v,render(){renders++}},ReqTextEdit:{canEdit:()=>false},ICON:()=>''});
 for(const f of ['util.js','reqtext.js','esign.js','print.js'])vm.runInContext(fs.readFileSync(path.join(web,'assets/js',f),'utf8'),ctx);
 vm.runInContext('this.x={ESign,PrintDoc,U}',ctx);ctx.x.U.toast=(s,t)=>toasts.push([s,t]);ctx.x.U.qrSvg=async()=>'';ctx.x.U.reqLink=()=>'';
 return{...ctx.x,ctx,document,views,S,calls,toasts,api,renders:()=>renders};
}
function wiring(e,r,write){e.api.call=async(a,d)=>{e.calls.push(a);if(a==='signContext')return{request:r,saved:{sig_png:png}};if(a==='getRequest')return r;if(a==='mySignature')return{sig_png:png};return{templates:{}}};e.api.write=async(a,d)=>{e.calls.push(a);return write(d)}};
function submit(e,pin='1234'){const wrap=e.document.querySelector('.esign-wrap'),f=wrap.querySelector('form');wrap.querySelector('[name=pin]').value=pin;return f.onsubmit({preventDefault(){}})}
test('one preparation and one write; pending modal prevents duplicate submit and never paints success early',async()=>{
 const e=env(),r=request(),waiting=defer();let payload;
 wiring(e,r,d=>{payload=d;return waiting.promise});
 const result=e.ESign.sign('R1','REQ');assert.match(e.document.body.textContent,/กำลังเตรียมข้อมูลลงนาม/);await tick();
 const wrap=e.document.querySelector('.esign-wrap');const pending=submit(e);await wrap.querySelector('form').onsubmit({preventDefault(){}});assert.deepEqual(e.calls,['signContext','requestSign']);assert.equal(wrap.querySelector('[name=pin]').value,'');assert.equal(wrap.querySelector('[type=submit]').disabled,true);assert.equal(e.toasts.length,0);assert.equal(payload.pin,'1234');
 const signed={...r,signs:{REQ:{sig_png:png,signed_at:'2026-12-03T02:00:00Z'}}};waiting.resolve({signed:true,request:signed});await pending;assert.equal((await result).request,signed);assert.equal(e.document.querySelector('.esign-wrap'),null);assert.equal(payload.pin,undefined);assert.equal(e.toasts.length,1);
});
test('wrong PIN stays in the same dialog, clears PIN, and permits a corrected explicit retry',async()=>{
 const e=env(),r=request();let n=0;wiring(e,r,()=>{if(!n++){const er=new Error('PIN ไม่ถูกต้อง');er.code='SIGN_PIN_FAILED';throw er}return{signed:true,request:r}});
 const result=e.ESign.sign('R1','REQ');await tick();const wrap=e.document.querySelector('.esign-wrap');await submit(e,'0000');assert.match(wrap.textContent,/PIN ไม่ถูกต้อง/);assert.equal(wrap.querySelector('[name=pin]').value,'');assert.equal(wrap.querySelector('[type=submit]').disabled,false);assert.equal(e.toasts.length,0);await submit(e);assert.ok((await result).signed);assert.deepEqual(e.calls,['signContext','requestSign','requestSign']);
});
test('unknown write outcome keeps the document unsigned locally and prevents blind resubmission',async()=>{
 const e=env(),r=request();wiring(e,r,()=>{const er=new Error('network');er.code='NETWORK';throw er});const result=e.ESign.sign('R1','REQ');await tick();await submit(e);const wrap=e.document.querySelector('.esign-wrap');assert.match(wrap.textContent,/ยังไม่ทราบผลบันทึก/);assert.equal(wrap.querySelector('[type=submit]').disabled,true);await submit(e);assert.deepEqual(e.calls,['signContext','requestSign']);assert.equal(e.toasts.length,0);wrap.querySelector('[data-cancel]').onclick();assert.equal(await result,null);
});
test('cancelled preparation does not open the signing dialog or submit after its read finishes',async()=>{
 const e=env(),waiting=defer();e.api.call=()=>waiting.promise;const result=e.ESign.sign('R1','REQ');e.document.querySelector('.esign-wrap button').onclick();waiting.resolve({request:request(),saved:{sig_png:png}});assert.equal(await result,undefined);assert.equal(e.document.querySelector('.esign-wrap'),null);assert.equal(e.toasts.length,0);
});
test('print updates signed images and time in the existing sheet without App.render or another read',async()=>{
 const e=env(),r=request(),waiting=defer();wiring(e,r,()=>waiting.promise);
 const el=e.document.querySelector('#v');await e.views.print.render(el,['R1']);const pv=el.querySelector('#pv'),sheet=pv.querySelector('.sheet'),table=sheet.querySelector('table'),sign=sheet.querySelector('.sign'),initial=e.calls.length;
 const button=Array.from(el.querySelectorAll('button')).find(b=>b.textContent.includes('e-Signature'));const click=button.onclick();await tick();const pending=submit(e);assert.equal(pv.querySelector('.es-ink'),null);
 const next={...r,signs:{REQ:{sig_png:png,signer_name:'ผู้ขอเบิก ทดสอบ',signer_position:'เจ้าหน้าที่',signed_at:'2026-12-03T02:00:00Z'}}};waiting.resolve({signed:true,request:next});await pending;await click;
 assert.deepEqual(e.calls.slice(initial),['signContext','requestSign']);assert.equal(e.renders(),0);assert.equal(pv.querySelector('.sheet'),sheet);assert.equal(pv.querySelector('table'),table);assert.equal(pv.querySelector('.sign'),sign);assert.equal(pv.querySelector('.es-ink img').getAttribute('src'),png);assert.match(pv.querySelector('.es-time').textContent,/ลงนามอิเล็กทรอนิกส์/);
});
test('preparation with changed quantities refreshes the document preview before signing',()=>{
 const e=env(),r=request(),root=e.document.querySelector('#v');root.innerHTML=e.PrintDoc.reqSheet(r,'');const old=root.querySelector('table');const next={...r,items:[{...r.items[0],qty_req:9}],sign_content_hash:'NEW'};e.PrintDoc.updateSignatures(root,next,'');assert.notEqual(root.querySelector('table'),old);assert.match(root.querySelector('table').textContent,/9/);
});
test('legacy backend uses the existing read actions and still waits for a confirmed write',async()=>{
 const e=env();delete e.S.cfg.esign_context_version;wiring(e,request(),()=>({signed:true}));const result=e.ESign.sign('R1','REQ');await tick();await submit(e);assert.equal((await result).signed,true);assert.deepEqual(e.calls,['getRequest','mySignature','requestSign']);
});
test('page counting follows the refreshed preview when preparation finds changed quantities',async()=>{
 const e=env(),r=request(),next={...r,items:[{...r.items[0],qty_req:9}],sign_content_hash:'NEW'};let counted;
 wiring(e,r,()=>({signed:true}));e.PrintDoc.pagesOf=sheet=>{counted=sheet;return 1};
 const el=e.document.querySelector('#v');await e.views.print.render(el,['R1']);const old=el.querySelector('.sheet');
 e.api.call=async a=>{e.calls.push(a);return{request:next,saved:{sig_png:png}}};
 const button=Array.from(el.querySelectorAll('button')).find(b=>b.textContent.includes('e-Signature'));const click=button.onclick();await tick();
 assert.notEqual(el.querySelector('.sheet'),old);assert.equal(counted,el.querySelector('.sheet'));assert.equal(e.renders(),0);
 e.document.querySelector('[data-cancel]').onclick();await click;
});
