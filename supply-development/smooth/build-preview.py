"""Build a synthetic, read-only preview using the actual proposed frontend modules."""
from pathlib import Path
import re
root=Path(__file__).resolve().parents[2]
web=root/'supply'
css='\n'.join((web/'assets/css'/name).read_text() for name in ['app.css','bento.css'])
css=re.sub(r'url\([\'"]?\.\./fonts/', 'url(https://checkfile2568-ops.github.io/rta-tuning/supply/assets/fonts/',css)
boot=r'''
window.APP_CONFIG={APP_NAME:'ระบบบริหารวัสดุสำนักงาน',VERSION:'1.19.1 · ตัวอย่าง'};
const demoStore=new Map();
const Store={ls:{get:(k,d)=>demoStore.has(k)?demoStore.get(k):d,set:(k,v)=>{demoStore.set(k,v);return true},del:k=>demoStore.delete(k)},get:async()=>null,set:()=>{},clearCatalogs:()=>{},resume:{take:()=>false,mark:()=>{}}};
const Outbox={load:()=>{},pending:()=>[],resumeAll:async()=>[]};
let demoToken='';
const demoUser={code:'DEMO',name:'ผู้ดูแลระบบ ตัวอย่าง',role:'ADMIN',dept_id:'DEMO',dept_name:'ส่วนงานตัวอย่าง'};
const demoDashboard={dept_id:'ALL',can_value:true,history:[],summary:[],kpi:{req_count:337,lines_issued:628,value_issued:228750.25,inventory_value:419820.50,inventory_items:125,open_over_days:7,lead_alert_days:3,by_status:{ISSUED:294,READY:14,PENDING_PREP:29},req_issued:294,departments:8,qty_issued:1482,avg_lead_days:2.5,median_lead_days:2,materials_used:86,reorder_now:12,out_now:3},months:['ต.ค.','พ.ย.','ธ.ค.'],monthly:[{reqs:110,lines:214},{reqs:138,lines:243},{reqs:89,lines:171}],top:[{name:'กระดาษ A4 (ตัวอย่าง)',times:42},{name:'แฟ้ม (ตัวอย่าง)',times:28}],by_dept:[],by_cat:[]};
const API={token:()=>demoToken,setToken:t=>demoToken=t,scope:()=>'',epoch:()=>'',on:()=>{},pendingWrite:()=>null,setCatalogVersion:()=>{},call:async(action,data)=>{
 await new Promise(r=>setTimeout(r,action==='catalog'?1100:650));
 if(action==='searchAccounts')return[{code:'DEMO',name:demoUser.name,dept:demoUser.dept_name,ready:true}];
 if(action==='login'){if(data.pin!=='2468')throw new Error('PIN ตัวอย่างคือ 2468');return{token:'demo-only',user:demoUser}}
 if(action==='logout'){demoToken='';return{}}
 if(!demoToken)throw new Error('กรุณาใส่ PIN ตัวอย่าง');
 if(action==='me')return{user:demoUser,cfg:{org_name:'ศาลจังหวัดลพบุรี',cost_method:'AVG'},counts:{},departments:[{dept_id:'DEMO',name:'ส่วนงานตัวอย่าง'}]};
 if(action==='catalog')return{version:1,materials:[],units:[],categories:[]};
 if(action==='dashboard')return Object.assign(JSON.parse(JSON.stringify(demoDashboard)),{fy:data&&data.fy||2570,dept_name:'ส่วนงานตัวอย่าง'});
 throw new Error('หน้านี้ใช้แสดงตัวอย่างหน้าแรกและสถิติเท่านั้น');
},write:async()=>{throw new Error('ตัวอย่างนี้ไม่บันทึกข้อมูล')}};
const RealTrial={banner:()=>''},Training={banner:()=>''};
'''
js=boot+'\n'+'\n'.join((web/'assets/js'/name).read_text() for name in ['util.js','smooth.js','app.js','admin.js','dash.js'])
js+=r'''
App.view('home',{title:'ภาพรวม',render:el=>Admin.home(el)});
let demoMenuDone;
document.querySelector('#demo-load').onclick=()=>{if(demoMenuDone)demoMenuDone();Store.ls.set('last_acct',{code:'DEMO',name:demoUser.name,dept:demoUser.dept_name});Login.show();Smooth.loginLoading('กำลังตรวจสอบ PIN')};
document.querySelector('#demo-menu').onclick=()=>{Smooth.loginLoading('');if(demoMenuDone)demoMenuDone();demoMenuDone=Smooth.routeLoading(document.querySelector('#root'))};
document.querySelector('#demo-stop').onclick=()=>{Smooth.loginLoading('');if(demoMenuDone)demoMenuDone()};
document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#/"]');if(!a)return;e.preventDefault();e.stopPropagation();if(/^#\/(home|dash)$/.test(a.getAttribute('href')))App.go(a.getAttribute('href'));else U.toast('ตัวอย่างนี้เปิดให้ทดลองหน้าแรกและสถิติ','warn')},true);
App.boot();
'''
js=js.replace('assets/img/court-seal.webp','https://checkfile2568-ops.github.io/rta-tuning/supply/assets/img/court-seal.webp')
js=js.replace("'assets/vendor/chart.umd.js'","'https://checkfile2568-ops.github.io/rta-tuning/supply/assets/vendor/chart.umd.js'")
html='''<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="https://checkfile2568-ops.github.io/rta-tuning/supply/"><title>ตัวอย่างเมนูและแถบโหลด · ระบบวัสดุ 1.19.1</title><style>'''+css+'''\n.demo-note{padding:10px 16px;background:#fff3cf;color:#173b66;text-align:center;font-size:14px;position:relative;z-index:13000}.demo-note b{font-weight:700}.demo-note button{margin:5px;font-size:13px;padding:5px 10px}</style></head><body><div class="demo-note"><b>ตัวอย่าง 1.19.1 · ข้อมูลจำลองทั้งหมด</b> — พิมพ์ชื่อ “ตัวอย่าง” แล้วเลือกชื่อ · PIN 2468 · ไม่เชื่อมฐานข้อมูลจริง<br><button class="btn sm" id="demo-load">ดูหน้า PIN แบบเดิม</button><button class="btn sm" id="demo-menu">ดูแถบโหลด</button><button class="btn sm" id="demo-stop">ปิดตัวอย่างโหลด</button></div><section class="card" id="demo-frame" style="max-width:450px;margin:12px auto"><b>ตัวอย่างกรอบเมนู</b><p class="small muted" style="margin:0">กดดูแถบโหลด · ปุ่มนี้และกรอบตัวอย่างมีเฉพาะหน้านี้</p></section><div id="root"></div><script>'''+js.replace('</script',r'<\/script')+'</script></body></html>'
out=Path(__file__).with_name('preview.html');out.write_text(html);print(f'{out.name}: {out.stat().st_size} bytes')
