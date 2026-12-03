from pathlib import Path
here=Path(__file__).resolve().parent
web=here.parents[1]/'supply'
styles='\n'.join((web/'assets/css'/n).read_text() for n in ['app.css','bento.css'])
icons=(web/'assets/js/app.js').read_text().split('const App = (function () {')[0]
boot=r'''
const App={S:{user:{role:'OFFICER'},cfg:{approved_archive_version:1},forms:{},depts:[{dept_id:'D1',name:'ส่วนช่วยพิจารณาคดี'},{dept_id:'D2',name:'ส่วนช่วยอำนวยการ'}]},errorBox:e=>'<p>'+U.esc(e.message)+'</p>'};
const ST_TH={PENDING_PREP:'รอจัดเตรียม',READY:'พร้อมรับ',ISSUED:'จ่ายแล้ว',CANCELLED:'ยกเลิก',RETURNED:'ส่งกลับแก้ไข',REJECTED:'ไม่อนุมัติ'};
function stBadge(s){return '<span class="badge st-'+s+'">'+ST_TH[s]+'</span>';}
let made=false;
const samples=[{req_id:'SAMPLE1',req_no:'บก 2570/0001',dept_id:'D1',dept_name:'ส่วนช่วยพิจารณาคดี',requester:'ผู้ขอเบิก (ข้อมูลจำลอง)',approved_at:'2026-12-03T02:20:00Z',status:'PENDING_PREP',ready:true,saved_at:'2026-12-03T02:35:00Z'},
{req_id:'SAMPLE2',req_no:'บก 2570/0002',dept_id:'D2',dept_name:'ส่วนช่วยอำนวยการ',requester:'ผู้ขอเบิก (ข้อมูลจำลอง)',approved_at:'2026-12-03T03:00:00Z',status:'READY',ready:false},
{req_id:'SAMPLE3',req_no:'บก 2570/0003',dept_id:'D1',dept_name:'ส่วนช่วยพิจารณาคดี',requester:'ผู้ขอเบิก (ข้อมูลจำลอง)',approved_at:'2026-12-02T02:20:00Z',status:'ISSUED',ready:true,saved_at:'2026-12-03T02:35:00Z',signed_then_edited:true}];
const API={call:async(a,d)=>{await new Promise(r=>setTimeout(r,250));if(a==='approvedArchiveList'){const rows=d.ym==='2026-12'?samples.filter(r=>d.dept_id==='ALL'||d.dept_id===r.dept_id).map(r=>({...r,ready:made||r.ready})):[];return{ym:d.ym,months:['2026-12','2026-11'],total:rows.length,ready:rows.filter(r=>r.ready).length,automatic:true,zip_size:12,rows};}if(a==='approvedArchivePrepare'){made=true;return{made:1,pending:0,errors:[]};}if(a==='approvedArchiveVersions')return[{archive_id:'SYNTHETIC',saved_at:'2026-12-03T02:35:00Z',status_th:'รอจัดเตรียม'}];throw new Error('ตัวอย่างนี้ไม่เชื่อมฐานข้อมูลจริงและไม่สร้างไฟล์คำขอจริง');}};
'''
js=icons+'\n'+boot+'\n'+(web/'assets/js/util.js').read_text()+'\n'+(web/'assets/js/approved-archives.js').read_text()+"\nApp.S.forms.approvedArchive={ym:'2026-12',dept:'ALL',status:'ALL'};ApprovedArchives.render(document.querySelector('#demo'));"
html='<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ตัวอย่างคำขออนุมัติรายเดือน</title><style>'+styles+'body{padding:20px;max-width:1360px;margin:auto}.demo-note{padding:12px;color:#805b19;font-weight:600}</style><body><div class="demo-note">ตัวอย่างเว็บ 1.21.0 · ข้อมูลจำลองทั้งหมด · ไม่เชื่อมฐานข้อมูลจริง</div><main id="demo" class="content"></main><script>'+js.replace('</script','<\\/script')+'</script></body></html>'
(here/'preview.html').write_text(html)
