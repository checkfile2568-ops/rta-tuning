/* Monthly approved requests: one place to review and retrieve private archived PDFs. */
'use strict';
const ApprovedArchives = (function () {
  function allowed() { return !!App.S.user && /^(OFFICER|SUPPLY_HEAD|ADMIN)$/.test(App.S.user.role); }
  function monthLabel(ym) { const p=ym.split('-'); return ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'][Number(p[1])-1]+' '+(Number(p[0])+543); }
  function objectFile(result) {
    const text=atob(result.base64),chunks=[];
    for(let i=0;i<text.length;i+=8192){const chunk=text.slice(i,i+8192),bytes=new Uint8Array(chunk.length);for(let j=0;j<chunk.length;j++)bytes[j]=chunk.charCodeAt(j);chunks.push(bytes);}
    return URL.createObjectURL(new Blob(chunks,{type:result.mime}));
  }
  function download(result) {
    const url=objectFile(result),a=document.createElement('a');a.href=url;a.download=result.name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},60000);
  }
  async function pdf(reqId,archiveId) {
    const result=await API.call('approvedArchivePdf',{req_id:reqId,archive_id:archiveId||''}),url=objectFile(result);
    try {await U.modal({title:result.name,ok:'ปิด',html:'<p>สำเนาที่เก็บเมื่อ '+U.esc(U.thDateTime(result.saved_at))+'</p><div class="acts"><a class="btn primary" href="'+url+'" target="_blank" rel="noopener">เปิด PDF</a><a class="btn" href="'+url+'" download="'+U.esc(result.name)+'">ดาวน์โหลด PDF</a></div>'});}
    finally {setTimeout(function(){URL.revokeObjectURL(url);},60000);}
  }
  async function render(el) {
    if(!allowed())return;
    el.classList.add('bento-surface');
    const S=App.S,F=S.forms.approvedArchive=S.forms.approvedArchive||{ym:U.ymd().slice(0,7),dept:'ALL',status:'ALL'};
    if(!(S.cfg.approved_archive_version>=1)){el.innerHTML='<div class="notice warn">หลังบ้านยังไม่รองรับคลังคำขออนุมัติ กรุณาติดต่อผู้ดูแลระบบ</div><a class="btn" href="#/dash">กลับสถิติ/ประวัติ</a>';return;}
    el.innerHTML='<div class="page-h row"><div><h1>คำขอที่อนุมัติแล้ว</h1><p>รวมทุกส่วนงานเป็นรายเดือนตามวันที่อนุมัติ · รวมใบที่รอจัดเตรียม พร้อมรับ และจ่ายแล้ว</p></div><span class="spacer"></span><a class="btn" href="#/dash">ประวัติการเบิก / สถิติ</a></div>'+ 
      '<div class="card"><div class="row"><label class="field"><span>เดือนที่อนุมัติ</span><select class="input" id="ar-month"></select></label><label class="field"><span>ส่วนงาน</span><select class="input" id="ar-dept"><option value="ALL">ทุกส่วนงาน</option>'+S.depts.map(function(d){return '<option value="'+U.esc(d.dept_id)+'">'+U.esc(d.name)+'</option>';}).join('')+'</select></label>'+ 
      '<label class="field"><span>สถานะ</span><select class="input" id="ar-status"><option value="ALL">ทุกสถานะ</option>'+['PENDING_PREP','READY','ISSUED','CANCELLED','RETURNED','REJECTED'].map(function(s){return '<option value="'+s+'">'+U.esc(ST_TH[s])+'</option>';}).join('')+'</select></label><span class="spacer"></span><button class="btn" id="ar-refresh">'+ICON('refresh')+'โหลดใหม่</button></div>'+ 
      '<p class="small muted">PDF เก็บอัตโนมัติเบื้องหลัง แยกโฟลเดอร์เดือน → ส่วนงาน · เมื่อข้อมูลหรือลายเซ็นเปลี่ยน จะเก็บเป็นฉบับใหม่และรักษาฉบับเดิมไว้</p><div id="ar-auto" class="small muted"></div></div>'+ 
      '<div class="card"><div id="ar-summary" role="status" aria-live="polite"></div><div class="row" style="margin-top:12px"><button class="btn" id="ar-prepare">เตรียม PDF ที่ยังไม่พร้อม</button><label class="field" style="min-width:220px;max-width:380px;flex:1"><span>ชุดดาวน์โหลด PDF รายเดือน (ZIP)</span><select class="input" id="ar-part"></select></label><button class="btn primary" id="ar-zip">'+ICON('download')+'ดาวน์โหลด ZIP</button></div><p class="small muted">ZIP รวมทุกสถานะของเดือนและส่วนงานที่เลือก แยกโฟลเดอร์ส่วนงานภายในไฟล์ · ชุดละไม่เกิน 12 ใบ เพื่อให้ดาวน์โหลดบนมือถือได้</p></div><div id="ar-list"><div class="skel"></div></div>';
    const $=q=>el.querySelector(q),active=()=>el.isConnected;let data=null,fresh=false,sequence=0,working=false;
    $('#ar-month').innerHTML='<option value="'+F.ym+'">'+monthLabel(F.ym)+'</option>';$('#ar-dept').value=F.dept;$('#ar-status').value=F.status;
    function draw() {
      if(!active()||!data)return;
      $('#ar-auto').textContent=data.automatic?'เปิดการจัดเก็บอัตโนมัติแล้ว · ระบบทยอยตรวจและเก็บ PDF ทุก 15 นาที':'ยังไม่ได้เปิดงานจัดเก็บอัตโนมัติ · ใช้ปุ่มเตรียม PDF ได้ และแจ้งผู้ดูแลให้เปิดงานอัตโนมัติ';
      $('#ar-summary').textContent=monthLabel(data.ym)+' · '+data.total+' ใบ · PDF พร้อม '+data.ready+' ใบ · รอจัดเก็บ '+(data.total-data.ready)+' ใบ';
      const parts=Math.ceil(data.total/data.zip_size);$('#ar-part').innerHTML=Array.from({length:parts},function(_,i){return '<option value="'+(i+1)+'">ชุด '+(i+1)+' / '+parts+' (ใบ '+(i*data.zip_size+1)+'–'+Math.min((i+1)*data.zip_size,data.total)+')</option>';}).join('');
      $('#ar-zip').disabled=working||!fresh||!data.total||data.ready!==data.total;$('#ar-prepare').disabled=working||!fresh||data.ready===data.total;
      const rows=data.rows.filter(function(r){return F.status==='ALL'||r.status===F.status;});
      $('#ar-list').innerHTML=rows.length?'<div class="card"><div class="tablewrap"><table class="t"><thead><tr><th>ใบเบิก / ส่วนงาน</th><th>อนุมัติเมื่อ</th><th>สถานะปัจจุบัน</th><th>PDF ที่เก็บ</th><th>ตรวจสอบ</th></tr></thead><tbody>'+rows.map(function(r){return '<tr><td><b>'+U.esc(r.req_no)+'</b><br>'+U.esc(r.dept_name)+'<br><small>'+U.esc(r.requester)+'</small></td><td>'+U.thDateTime(r.approved_at)+'</td><td>'+stBadge(r.status)+(r.signed_then_edited?'<br><small class="text-warn">แก้ไขหลังลงนาม</small>':'')+'</td><td>'+(r.ready?'พร้อม · '+U.thDateTime(r.saved_at):'รอจัดเก็บฉบับล่าสุด')+'</td><td><div class="acts">' +(r.archived_only?'<span class="small muted">ใบในคลังเอกสาร</span>':'<a class="btn sm" href="#/print/'+encodeURIComponent(r.req_id)+'">ดูใบล่าสุด</a>')+'<button class="btn sm" data-pdf="'+U.esc(r.req_id)+'">ดู / โหลด PDF</button><button class="btn sm ghost" data-versions="'+U.esc(r.req_id)+'">ฉบับที่เก็บ</button></div></td></tr>';}).join('')+'</tbody></table></div></div>':'<div class="empty"><p>ไม่มีคำขอที่อนุมัติแล้วในเงื่อนไขนี้</p></div>';
    }
    async function load() {
      const seq=++sequence,query={ym:F.ym,dept_id:F.dept},hit=API.peek&&API.peek('approvedArchiveList',query);data=null;fresh=false;$('#ar-zip').disabled=true;$('#ar-prepare').disabled=true;$('#ar-summary').textContent='กำลังโหลดรายการคำขออนุมัติ…';$('#ar-list').innerHTML='<div class="skel"></div>';
      const show=function(result){data=result;$('#ar-month').innerHTML=data.months.map(function(m){return '<option value="'+m+'">'+monthLabel(m)+'</option>';}).join('');$('#ar-month').value=F.ym;draw();};
      if(hit){show(hit.data);$('#ar-summary').textContent+=' · กำลังตรวจข้อมูลใหม่';}
      try {const result=await (API.read||API.call)('approvedArchiveList',query);if(!active()||seq!==sequence)return;fresh=true;show(result);}
      catch(e){if(active()&&seq===sequence){data=null;$('#ar-summary').textContent='';$('#ar-list').innerHTML=App.errorBox(e);}}
    }
    function lock(on) {working=on;['#ar-month','#ar-dept','#ar-status','#ar-refresh','#ar-part'].forEach(q=>$(q).disabled=on);if(data)draw();}
    $('#ar-month').onchange=function(){F.ym=this.value;load();};$('#ar-dept').onchange=function(){F.dept=this.value;load();};$('#ar-status').onchange=function(){F.status=this.value;draw();};$('#ar-refresh').onclick=load;
    $('#ar-list').onclick=async function(e){const b=e.target.closest('[data-pdf],[data-versions]');if(!b||working||b.disabled)return;b.disabled=true;
      try {if(b.dataset.pdf)await pdf(b.dataset.pdf);
        else {const versions=await API.call('approvedArchiveVersions',{req_id:b.dataset.versions});if(!versions.length){U.toast('ยังไม่มีฉบับที่เก็บ กรุณาเตรียม PDF ก่อน','info');return;}
          const selected=await U.modal({title:'ฉบับ PDF ที่เก็บไว้',ok:'เปิดฉบับที่เลือก',html:'<p class="small muted">แต่ละฉบับเป็นข้อมูลและลายเซ็น ณ เวลาที่เก็บ</p><label class="field"><span>เลือกฉบับ</span><select class="input" name="archive_id">'+versions.map(function(v){return '<option value="'+v.archive_id+'">'+U.esc(U.thDateTime(v.saved_at)+' · '+v.status_th)+'</option>';}).join('')+'</select></label>'});if(selected)await pdf(b.dataset.versions,selected.archive_id);}
        if(active())await load();}catch(er){U.toast(er.message,'err',6000);}finally{b.disabled=false;}};
    $('#ar-prepare').onclick=async function(){if(working||!data)return;lock(true);const filter={ym:F.ym,dept_id:F.dept};
      try {let result;do{if(!active())break;$('#ar-summary').textContent='กำลังเตรียม PDF เบื้องหลัง… สามารถออกจากหน้านี้ได้';result=await API.call('approvedArchivePrepare',filter);
        if(result.errors.length){U.toast(result.errors.map(function(e){return e.req_no+': '+e.message;}).join(' · '),'warn',8000);break;}
      }while(result.pending>0&&result.made>0);if(active())await load();}catch(e){U.toast(e.message,'err',6000);}finally{if(active())lock(false);}};
    $('#ar-zip').onclick=async function(){if(working||!data)return;const part=Number($('#ar-part').value);lock(true);
      try{download(await API.call('approvedArchiveZip',{ym:F.ym,dept_id:F.dept,part:part}));U.toast('ดาวน์โหลดชุด '+part+' แล้ว'+(part<Math.ceil(data.total/data.zip_size)?' · เลือกชุดถัดไปเพื่อเก็บให้ครบเดือน':''),'ok',6000);}
      catch(e){U.toast(e.message,'err',6000);}finally{if(active()){lock(false);$('#ar-part').value=String(part);}}};
    await load();
  }
  return {allowed:allowed,render:render};
})();
