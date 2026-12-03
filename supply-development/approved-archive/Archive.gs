/** Approved request archives: private Drive files, independent of inventory writes. */
SCHEMA.REQUEST_ARCHIVES = ['archive_id','req_id','ym','dept_id','revision','file_id','file_name','saved_at','status_at_save','req_no','dept_name','requester_name','approved_at','signed_then_edited'];
function arAllowed_(u) { return !!u && ['OFFICER','SUPPLY_HEAD','ADMIN'].indexOf(u.role) >= 0; }
function arAuth_(ctx) { if (!arAllowed_(ctx && ctx.user)) throw appErr_('FORBIDDEN','เฉพาะเจ้าหน้าที่พัสดุ หัวหน้าเจ้าหน้าที่พัสดุ และผู้ดูแลระบบ'); }
function arEligible_(r) { return !!r.approved_at && r.approval_role_snapshot === 'SUPPLY_HEAD' && r.status !== ST.RJ; }
function arYm_(r) { return Utilities.formatDate(new Date(r.approved_at),TZ,'yyyy-MM'); }
function arSafe_(s) { return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,100); }
function arLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw appErr_('BUSY','ระบบกำลังบันทึกข้อมูล กรุณาลองใหม่');
  try { return fn(); } finally { lock.releaseLock(); }
}
function arSchema_() {
  const p=PropertiesService.getScriptProperties(),key='AR_SCHEMA_'+db_().getId();
  if (p.getProperty(key)==='1') return;
  arLock_(function(){ensureSheet_(db_(),'REQUEST_ARCHIVES',SCHEMA.REQUEST_ARCHIVES);SpreadsheetApp.flush();p.setProperty(key,'1');});
  delete DB_.t.REQUEST_ARCHIVES;
}
function arMe_(ctx) {
  const out=esMe_(ctx);
  if(arAllowed_(ctx.user)) { out.cfg.approved_archive_version=1; out.cfg.approved_archive_auto=prop_('AR_AUTO')==='1'; }
  return out;
}
function arFilter_(d) {
  const ym=String(d.ym||Utilities.formatDate(now_(),TZ,'yyyy-MM'));
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym) || Number(ym.slice(0,4))<2000 || Number(ym.slice(0,4))>2200) throw appErr_('BAD_DATE','เดือนต้องเป็น YYYY-MM');
  const dept=String(d.dept_id||'ALL');
  if(dept!=='ALL'&&!find_('DEPARTMENTS',dept)) throw appErr_('BAD_DEPT','ไม่พบส่วนงาน');
  return {ym:ym,dept_id:dept};
}
function arRows_(f) {
  const current=T_('REQUESTS').rows,have={},saved={};current.forEach(function(r){have[r.req_id]=1;});
  T_('REQUEST_ARCHIVES').rows.forEach(function(a){if(!have[a.req_id]&&a.ym===f.ym&&(!saved[a.req_id]||tsMs_(a.saved_at)>tsMs_(saved[a.req_id].saved_at)))saved[a.req_id]=a;});
  const old=Object.keys(saved).map(function(id){const a=saved[id];return {req_id:id,req_no:a.req_no,dept_id:a.dept_id,dept_name_at_submit:a.dept_name,requester_name_at_submit:a.requester_name,approved_at:a.approved_at,approval_role_snapshot:'SUPPLY_HEAD',status:a.status_at_save,_archive_only:a};});
  return current.concat(old).filter(function(r){return r.status!==ST.RJ&&(r._archive_only||arEligible_(r))&&arYm_(r)===f.ym&&(f.dept_id==='ALL'||r.dept_id===f.dept_id);})
    .sort(function(a,b){return tsMs_(b.approved_at)-tsMs_(a.approved_at)||String(a.req_id).localeCompare(String(b.req_id));});
}
function arRevision_(r) {
  // Source rows have no computed age or current print time. Signatures and
  // configured wording participate in the revision; a later PDF never overwrites an old one.
  const dept=isTrue_(r.signer_snapshot_set)?null:find_('DEPARTMENTS',r.dept_id);
  const signer={name:isTrue_(r.signer_snapshot_set)?r.signer_name_at_submit||'':dept&&dept.signer_name||'',position:isTrue_(r.signer_snapshot_set)?r.signer_position_at_submit||'':dept&&dept.signer_position||''};
  return sha_(stableJson_(JSON.parse(JSON.stringify({request:r,signer:signer,items:itemsOf_(r.req_id),signs:T_('REQUEST_SIGNS').rows.filter(function(s){return s.req_id===r.req_id;}),
    text:reqPrintTextPublic_(),org:cfg_('org_name','ศาลจังหวัดลพบุรี'),renderer:'1.0'}))));
}
function arCurrent_(r) {
  if(r._archive_only)return {revision:r._archive_only.revision,id:r._archive_only.archive_id,record:r._archive_only};
  const revision=arRevision_(r),id=sha_(r.req_id+'|'+revision);
  const record=find_('REQUEST_ARCHIVES',id);
  return {revision:revision,id:id,record:record||null};
}
function arMeta_(r) {
  const current=arCurrent_(r),saved=current.record;
  return {req_id:r.req_id,req_no:r.req_no,dept_id:r.dept_id,dept_name:r.dept_name_at_submit||deptName_(r.dept_id),requester:r.requester_name_at_submit,
    approved_at:r.approved_at,status:supplyRequestStatus_(r),status_th:ST_TH[supplyRequestStatus_(r)]||r.status,
    ready:!!saved,archive_id:saved?saved.archive_id:'',saved_at:saved?saved.saved_at:'',archived_only:!!r._archive_only,signed_then_edited:r._archive_only?isTrue_(saved.signed_then_edited):T_('REQUEST_SIGNS').rows.some(function(s){return s.req_id===r.req_id&&num_(r.edit_count)>num_(s.edit_count_at_sign);})};
}
function arList_(ctx,d) {
  arAuth_(ctx);arSchema_();const f=arFilter_(d),rows=arRows_(f).map(arMeta_);
  const months={};T_('REQUESTS').rows.filter(arEligible_).forEach(function(r){months[arYm_(r)]=1;});T_('REQUEST_ARCHIVES').rows.forEach(function(a){months[a.ym]=1;});months[f.ym]=1;
  return {ym:f.ym,dept_id:f.dept_id,months:Object.keys(months).sort().reverse(),rows:rows,total:rows.length,ready:rows.filter(function(r){return r.ready;}).length,
    automatic:prop_('AR_AUTO')==='1',zip_size:12};
}
function arChild_(folder,name) { const it=folder.getFoldersByName(name);return it.hasNext()?it.next():folder.createFolder(name); }
function arFolder_(r) {
  return arLock_(function(){
    const key='AR_ROOT_'+db_().getId(),p=PropertiesService.getScriptProperties();let root;
    const id=p.getProperty(key);if(id){try{root=DriveApp.getFolderById(id);if(root.isTrashed())root=null;}catch(e){root=null;}}
    if(!root){root=DriveApp.createFolder('ใบเบิกวัสดุที่อนุมัติแล้ว'+(TRAINING_SCOPE_?' — พื้นที่ฝึก':''));p.setProperty(key,root.getId());}
    const month=arChild_(root,arYm_(r)),dept=arChild_(month,arSafe_(r.dept_id+' '+(r.dept_name_at_submit||deptName_(r.dept_id))));
    return dept;
  });
}
function arSave_(ctx,id) {
  arAuth_(ctx);arSchema_();
  const dbId=db_().getId(),leaseKey='AR_BUSY_'+sha_(dbId+'|'+id).slice(0,36),p=PropertiesService.getScriptProperties(),lease=Utilities.getUuid();
  let prepared;
  arLock_(function(){
    resetDb_();const r=mustReq_(id);if(!arEligible_(r))throw appErr_('BAD_STATUS','ใบนี้ยังไม่มีการอนุมัติโดยหัวหน้าเจ้าหน้าที่พัสดุ');
    const c=arCurrent_(r);if(c.record){prepared={record:c.record};return;}
    const busy=JSON.parse(p.getProperty(leaseKey)||'null');if(busy&&busy.until>Date.now())throw appErr_('BUSY','กำลังเตรียม PDF ใบนี้ กรุณารอสักครู่');
    p.setProperty(leaseKey,JSON.stringify({id:lease,until:Date.now()+600000}));
    prepared={r:Object.assign({},r),current:c,request:esGetRequest_(ctx,{req_id:id}),cfg:{org_name:cfg_('org_name','ศาลจังหวัดลพบุรี'),req_print_text:reqPrintTextPublic_()}};
  });
  if(prepared.record)return prepared.record;
  try {
    // Conversion and Drive I/O run OUTSIDE the inventory lock.
    const r=prepared.r,c=prepared.current,folder=arFolder_(r);
    const name=arSafe_(r.req_no)+'_'+arSafe_(r.req_id)+'_'+c.revision+'.pdf';
    const it=folder.getFilesByName(name);let file;
    if(it.hasNext())file=it.next();
    else {
      const html=arPdfHtml_(prepared.request,prepared.cfg,{saved_at:now_(),revision:c.revision});
      const pdf=HtmlService.createHtmlOutput(html).getAs('application/pdf').setName(name);
      file=folder.createFile(pdf);
    }
    const record={archive_id:c.id,req_id:id,ym:arYm_(r),dept_id:r.dept_id,revision:c.revision,file_id:file.getId(),file_name:name,saved_at:now_(),status_at_save:r.status,
      req_no:r.req_no,dept_name:r.dept_name_at_submit||deptName_(r.dept_id),requester_name:r.requester_name_at_submit,approved_at:r.approved_at,signed_then_edited:!!prepared.request.signed_then_edited};
    arLock_(function(){
      resetDb_();if(db_().getId()!==dbId)throw appErr_('ARCHIVE_WORKSPACE_CHANGED','ฐานข้อมูลเปลี่ยนระหว่างจัดเก็บ กรุณาลองใหม่');
      if(!find_('REQUEST_ARCHIVES',c.id)){
        const sh=sheet_('REQUEST_ARCHIVES'),n=sh.getLastRow()+1;ensureRows_(sh,n);
        sh.getRange(n,1,1,SCHEMA.REQUEST_ARCHIVES.length).setValues([SCHEMA.REQUEST_ARCHIVES.map(function(k){return cell_(record[k]);})]);SpreadsheetApp.flush();
      }
    });
    return record;
  } finally {
    const busy=JSON.parse(p.getProperty(leaseKey)||'null');if(busy&&busy.id===lease)p.deleteProperty(leaseKey);resetDb_();
  }
}
function arFile_(record) {
  try {const file=DriveApp.getFileById(record.file_id);if(file.isTrashed())throw Error('missing');return file;}
  catch(e){throw appErr_('ARCHIVE_MISSING','ไฟล์ PDF ถูกย้ายไปถังขยะหรือไม่พบ กรุณาแจ้งผู้ดูแลเพื่อตรวจคืนไฟล์');}
}
function arPdf_(ctx,d) {
  arAuth_(ctx);arSchema_();const id=String(d.req_id||'');let record;
  if(d.archive_id){record=find_('REQUEST_ARCHIVES',String(d.archive_id));if(!record||record.req_id!==id)throw appErr_('NOT_FOUND','ไม่พบฉบับที่เก็บของใบนี้');}
  else if(find_('REQUESTS',id))record=arSave_(ctx,id);
  else record=T_('REQUEST_ARCHIVES').rows.filter(function(a){return a.req_id===id;}).sort(function(a,b){return tsMs_(b.saved_at)-tsMs_(a.saved_at);})[0];
  if(!record)throw appErr_('NOT_FOUND','ไม่พบใบหรือฉบับที่เก็บไว้');resetDb_();
  const r=find_('REQUESTS',record.req_id);if(!d.archive_id&&r&&(!arEligible_(r)||arCurrent_(r).id!==record.archive_id))throw appErr_('ARCHIVE_STALE','ข้อมูลเปลี่ยนระหว่างเตรียม PDF กรุณาโหลดรายการล่าสุดแล้วลองใหม่');
  const blob=arFile_(record).getBlob();
  return {name:arSafe_(record.req_no)+'_'+record.revision.slice(0,12)+'.pdf',mime:'application/pdf',base64:Utilities.base64Encode(blob.getBytes()),saved_at:record.saved_at};
}
function arVersions_(ctx,d) {
  arAuth_(ctx);arSchema_();const id=String(d.req_id||'');
  return T_('REQUEST_ARCHIVES').rows.filter(function(a){return a.req_id===id;}).sort(function(a,b){return tsMs_(b.saved_at)-tsMs_(a.saved_at);})
    .map(function(a){return {archive_id:a.archive_id,saved_at:a.saved_at,status_th:ST_TH[a.status_at_save]||a.status_at_save};});
}
function arPrepare_(ctx,d) {
  arAuth_(ctx);arSchema_();const f=arFilter_(d),pending=arRows_(f).filter(function(r){return !arCurrent_(r).record;});
  const result={made:0,pending:pending.length,errors:[]};
  pending.slice(0,2).forEach(function(r){try{arSave_(ctx,r.req_id);result.made++;}catch(e){result.errors.push({req_no:r.req_no,code:e.code||'ARCHIVE_FAILED',message:e.app?e.message:'เตรียม PDF ไม่สำเร็จ กรุณาลองใหม่ภายหลัง'});}});
  resetDb_();result.pending=arRows_(f).filter(function(r){return !arCurrent_(r).record;}).length;return result;
}
function arZip_(ctx,d) {
  arAuth_(ctx);arSchema_();const f=arFilter_(d),rows=arRows_(f),part=Number(d.part||1),parts=Math.ceil(rows.length/12);
  if(!Number.isInteger(part)||part<1||part>parts)throw appErr_('BAD_PAGE','ไม่พบชุดดาวน์โหลดนี้');
  const selected=rows.slice((part-1)*12,part*12),blobs=[];
  selected.forEach(function(r){const c=arCurrent_(r);if(!c.record)throw appErr_('ARCHIVE_PENDING','ยังมี PDF ที่รอจัดเก็บ กรุณากดเตรียม PDF ก่อนดาวน์โหลด');
    blobs.push(arFile_(c.record).getBlob().setName(arSafe_(r.dept_id+' '+r.dept_name_at_submit)+'/'+arSafe_(r.req_no)+'_'+arSafe_(r.req_id)+'.pdf'));});
  const name='คำขออนุมัติ_'+f.ym+'_'+arSafe_(f.dept_id)+'_ชุด'+part+'จาก'+parts+'.zip',zip=Utilities.zip(blobs,name);
  if(zip.getBytes().length>8*1024*1024)throw appErr_('ARCHIVE_TOO_LARGE','ไฟล์ชุดนี้ใหญ่เกินกำหนด กรุณาดาวน์โหลด PDF รายใบ');
  return {name:name,mime:'application/zip',base64:Utilities.base64Encode(zip.getBytes()),count:selected.length,total:rows.length,part:part,parts:parts};
}
/** Run once in the owner editor. No new sharing permissions and no stock writes. */
function installApprovedArchives() {
  TRAINING_SCOPE_=null;resetDb_();arSchema_();
  if(!ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='approvedArchivesJob';}))ScriptApp.newTrigger('approvedArchivesJob').timeBased().everyMinutes(15).create();
  setProp_('AR_AUTO','1');Logger.log('Approved archives enabled: private monthly/department PDFs; every 15 minutes.');
}
function approvedArchivesJob() {
  TRAINING_SCOPE_=null;resetDb_();if(prop_('AR_AUTO')!=='1')return;arSchema_();
  const ctx={user:{code:'SYSTEM',role:'ADMIN'}},start=Date.now(),rows=T_('REQUESTS').rows.filter(arEligible_).sort(function(a,b){return tsMs_(a.approved_at)-tsMs_(b.approved_at);});
  const cursorKey='AR_CURSOR_'+db_().getId(),p=PropertiesService.getScriptProperties();
  let made=0,attempts=0,visited=0,index=rows.length?(Number(p.getProperty(cursorKey))||0)%rows.length:0;
  while(visited<rows.length&&attempts<5&&Date.now()-start<35000){
    const row=rows[index];index=(index+1)%rows.length;visited++;
    try{if(!arCurrent_(row).record){attempts++;arSave_(ctx,row.req_id);made++;}}catch(e){Logger.log('Archive retry pending: '+String(e.code||'CONVERSION_FAILED'));}
  }
  p.setProperty(cursorKey,String(index));
  return {made:made};
}
/** Owner-only rendering check; synthetic document, no request/stock/signature writes. */
function previewApprovedArchivePdf() {
  TRAINING_SCOPE_=null;resetDb_();
  const r={req_id:'SYNTHETIC',req_no:'ตัวอย่าง PDF / ไม่ใช่ใบเบิกจริง',dept_name:'ส่วนงานตัวอย่าง',requester_name:'ผู้ขอเบิก (ข้อมูลจำลอง)',requester_position:'เจ้าพนักงานธุรการ',
    approved_by_name:'ผู้อนุมัติ (ข้อมูลจำลอง)',approved_position:'หัวหน้าเจ้าหน้าที่พัสดุ',approval_valid:true,approved_at:now_(),created_at:now_(),status:'PENDING_PREP',status_th:'รอจัดเตรียม',
    purpose:'ข้อมูลจำลองสำหรับตรวจแบบ PDF เท่านั้น',items:[{name:'กระดาษ A4 80 แกรม',unit_name:'รีม',qty_req:5,qty_approved:4,qty_issued:null},{name:'ปากกาลูกลื่นสีน้ำเงิน',unit_name:'ด้าม',qty_req:12,qty_approved:10,qty_issued:null}],signs:{}};
  r.signs.APPR={signer_name:'ผู้อนุมัติ (ข้อมูลจำลอง)',signer_position:'หัวหน้าเจ้าหน้าที่พัสดุ',signed_at:now_(),sig_png:'data:image/png;base64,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'};
  const html=arPdfHtml_(r,{org_name:'ศาลจังหวัดลพบุรี',req_print_text:reqPrintTextPublic_()},{saved_at:now_(),revision:'SYNTHETIC-PREVIEW'});
  const folder=DriveApp.createFolder('ตรวจแบบ PDF คำขออนุมัติ — ข้อมูลจำลอง');
  const file=folder.createFile(HtmlService.createHtmlOutput(html).getAs('application/pdf').setName('ตัวอย่างคำขออนุมัติ-ข้อมูลจำลอง.pdf'));
  Logger.log('PDF_PREVIEW_ID='+file.getId());
}
