from pathlib import Path
import base64,json
root=Path(__file__).resolve().parents[2];web=root/'supply';out=Path(__file__).with_name('preview.html')
styles='\n'.join((web/'assets/css'/p).read_text() for p in ['app.css','print.css'])
styles+='\n[hidden]{display:none!important}body{padding:20px;max-width:1200px;margin:auto}.demo-bar{position:sticky;top:0;z-index:20;background:#f3f7fc;padding:12px;border-radius:16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.demo-bar p{margin:0}.demo-wrap{display:grid;grid-template-columns:320px 1fr;gap:16px;margin-top:16px}.demo-wrap .print-preview{overflow:auto}.demo-role{width:220px}.demo-wrap .sheet{transform:scale(.73);transform-origin:top left;margin-bottom:-270px}.demo-banner{color:#995b0b;font-weight:600}@media(max-width:800px){.demo-wrap{grid-template-columns:1fr}.demo-wrap .sheet{transform:scale(.42);margin-bottom:-610px}.demo-wrap .print-preview{height:520px}.demo-bar{position:static}}'
for n in ['sarabun-thai-400-normal.woff2','sarabun-thai-700-normal.woff2']:
 f=web/'assets/fonts'/n;styles+='\n@font-face{font-family:PrintSarabun;src:url(data:font/woff2;base64,'+base64.b64encode(f.read_bytes()).decode()+');font-weight:'+('700' if '700' in n else '400')+'}'
boot=r'''
const example={req_id:'SAMPLE',req_no:'บก 2570/0099',user_code:'U1',dept_id:'D1',dept_name:'ส่วนช่วยพิจารณาคดี',requester_name:'ผู้ขอเบิก ตัวอย่าง',requester_position:'เจ้าพนักงานธุรการ',purpose:'ตัวอย่างใบเบิกเพื่อทดสอบรูปแบบการพิมพ์',created_at:'2026-12-02T02:00:00Z',approved_by_name:'ผู้อนุมัติ ตัวอย่าง',approved_position:'หัวหน้าเจ้าหน้าที่พัสดุ',approved_at:'2026-12-02T03:00:00Z',approval_valid:true,issuer_name:'เจ้าหน้าที่พัสดุ ตัวอย่าง',issued_at:'2026-12-02T04:00:00Z',receiver_name:'ผู้รับวัสดุ ตัวอย่าง',items:[{mat_id:'M1',name:'กระดาษ A4 80 แกรม',unit_name:'รีม',qty_req:5,qty_approved:4,qty_issued:3,qty_returned:0},{mat_id:'M2',name:'ปากกาลูกลื่นสีน้ำเงิน',unit_name:'ด้าม',qty_req:12,qty_approved:12,qty_issued:12,qty_returned:0}],signs:{},sign_content_hash:'SYNTHETIC',sign_slots:['REQ']};
const App={S:{user:{code:'U1',name:'ผู้ขอเบิก ตัวอย่าง',role:'USER'},cfg:{org_name:'ศาลจังหวัดลพบุรี',req_sign_mode:'ESIGN',req_sign_method:'DRAW',esign_version:'1.14.0',esign_context_version:1},me:{},forms:{}},view(){},render(){draw()}};
const ICON=()=>'';const signatures={};let selectedSlot='REQ';
const API={scope:()=>'',call:async(a,d)=>{
if(a==='signContext'){await new Promise(resolve=>setTimeout(resolve,350));return{request:{...example,sign_slots:[selectedSlot]},saved:{signer_name:App.S.user.name,signer_position:'ตำแหน่งตัวอย่าง',sig_png:signatures[App.S.user.code]||''}};}
if(a==='getRequest')return {...example,sign_slots:[selectedSlot]};
if(a==='mySignature')return {signer_name:App.S.user.name,signer_position:'ตำแหน่งตัวอย่าง',sig_png:signatures[App.S.user.code]||''};
if(a==='signerList')return [{dept_id:'D1',name:'ส่วนช่วยพิจารณาคดี',signer_name:'ผู้ลงนาม ตัวอย่าง',signer_position:'หัวหน้าส่วนช่วยพิจารณาคดี',sig_png:signatures.dept||''}];
return {};
},write:async(a,d)=>{if(a==='requestSign'){await new Promise(resolve=>setTimeout(resolve,450));if(d.method==='SAVED'&&d.pin!=='2468')throw new Error('PIN ตัวอย่างไม่ถูกต้อง (ใช้ 2468)');example.signs[d.slot]={signer_name:d.slot==='RECV'?example.receiver_name:App.S.user.name,signer_position:'ตำแหน่งตัวอย่าง',sig_png:d.png||signatures[App.S.user.code],method:d.method,signed_at:new Date().toISOString()};return{signed:true,request:{...example,sign_slots:[selectedSlot]}};}
if(a==='mySignatureSave')signatures[App.S.user.code]=d.png;
if(a==='signerSave')signatures.dept=d.png;
if(a==='reqSignModeSave'){App.S.cfg.req_sign_mode=d.mode;App.S.cfg.req_sign_method=d.method;draw();return{req_sign_mode:d.mode,req_sign_method:d.method};}return {};
}};
'''
js=boot+'\n'+'\n'.join((web/'assets/js'/p).read_text() for p in ['util.js','reqtext.js','esign.js','print.js'])
js+=r'''
function draw(r=example){PrintDoc.updateSignatures(document.querySelector('#sheet'),r,'');}
async function demoSign(slot){const b=document.querySelector('#sign'),recv=document.querySelector('#receive');b.disabled=recv.disabled=true;try{const result=await ESign.sign('SAMPLE',slot,draw);if(result&&result.request)draw(result.request);}catch(e){U.toast(e.message,'err');}finally{b.disabled=recv.disabled=false;}}
function role(){const kind=document.querySelector('#role').value;const cfg={USER:['U1','ผู้ขอเบิก ตัวอย่าง','REQ'],SUPPLY_HEAD:['U2','ผู้อนุมัติ ตัวอย่าง','APPR'],OFFICER:['U3','เจ้าหน้าที่พัสดุ ตัวอย่าง','ISS'],ADMIN:['U4','ผู้ดูแลระบบ ตัวอย่าง','REQ']}[kind];App.S.user={code:cfg[0],name:cfg[1],role:kind};selectedSlot=cfg[2];document.querySelector('#sign').hidden=kind==='ADMIN';document.querySelector('#receive').hidden=kind!=='OFFICER';document.querySelector('#settings').hidden=kind==='USER';document.querySelector('#dept').hidden=kind==='USER';draw();}
document.querySelector('#role').onchange=role;
document.querySelector('#sign').onclick=()=>demoSign(selectedSlot);
document.querySelector('#receive').onclick=async()=>{selectedSlot='RECV';try{await demoSign('RECV');}finally{selectedSlot='ISS';}};
document.querySelector('#profile').onclick=async()=>{const old=await API.call('mySignature');const v=await ESign.choose({manage:true,saved:old.sig_png,title:'ลายเซ็นตัวอย่างของฉัน'});if(v)await API.write('mySignatureSave',v);};
document.querySelector('#dept').onclick=()=>ESign.editDept({dept_id:'D1'});
document.querySelector('#settings').onclick=()=>{ESign.settings(document.querySelector('#settings-box'));};
document.querySelector('#edited').onchange=e=>{example.signed_then_edited=e.target.checked;draw();};
role();
'''
# Embed the seal so the review can work offline and contains no real account or API endpoint.
seal='data:image/webp;base64,'+base64.b64encode((web/'assets/img/court-seal.webp').read_bytes()).decode()
js=js.replace('assets/img/court-seal.webp',seal)
body='''<div class="demo-bar"><div><h1 style="font-size:23px;margin:0">ตัวอย่างการลงนามและใบเบิก</h1><p class="demo-banner">ข้อมูลจำลองทั้งหมด · ไม่เชื่อมฐานข้อมูลจริง · PIN ตัวอย่าง 2468</p></div><select id="role" class="input demo-role"><option value="USER">ผู้ขอเบิก</option><option value="OFFICER">เจ้าหน้าที่พัสดุ</option><option value="SUPPLY_HEAD">หัวหน้าเจ้าหน้าที่พัสดุ</option><option value="ADMIN">ผู้ดูแลระบบ</option></select></div><div class="demo-wrap"><div class="card"><h3>ทดสอบตามสิทธิ์</h3><div class="acts"><button class="btn primary" id="sign">e-Signature</button><button class="btn" id="receive">ผู้รับวัสดุเซ็นบนจอ</button><button class="btn" id="profile">บันทึกลายเซ็นของฉัน</button><button class="btn" id="dept">ผู้ลงนามส่วนงาน / นำเข้าภาพ</button><button class="btn" id="settings">ตั้งค่าใบเบิก · การลงนาม</button></div><label class="field" style="margin-top:16px"><span><input type="checkbox" id="edited"> ตัวอย่างแก้ยอดหลังลงนาม</span></label><p class="small muted">กระดานเซ็นและการย่อภาพใช้โค้ดเดียวกับรุ่นที่เสนอ ส่วนการบันทึกในหน้านี้เป็นข้อมูลจำลองในหน่วยความจำ</p><div id="settings-box"></div></div><div class="print-preview" id="sheet"></div></div>'''
out.write_text('<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ตัวอย่างใบเบิกและ e-Signature</title><style>'+styles+'</style><body>'+body+'<script>'+js.replace('</script','<\\/script')+'</script></body></html>')
print(out, out.stat().st_size)
