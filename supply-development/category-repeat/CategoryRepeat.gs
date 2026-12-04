/** Three supply categories may be requested repeatedly; all stock/approval guards remain. */
function repeatCategory_(c) {
  return !!c && ['วัสดุคอมพิวเตอร์','วัสดุไฟฟ้า','วัสดุไฟฟ้าและวิทยุ','วัสดุก่อสร้าง'].indexOf(String(c.name || '').replace(/\s+/g,'')) >= 0;
}
function repeatCategoryIds_() {
  return T_('CATEGORIES').rows.filter(repeatCategory_).map(function(c){return String(c.cat_id);});
}
function repeatMaterial_(id) {
  const m=find_('MATERIALS',id);
  return !!m && repeatCategory_(find_('CATEGORIES',m.cat_id));
}
/** Unknown/deleted materials are conservative: they do not gain an exemption. */
function pendingRuleItems_(items) {
  return Object.keys(checkRequestItemsShape_(items)).some(function(id){return !repeatMaterial_(id);});
}
function pendingRuleRequest_(r) {
  const items=itemsOf_(r.req_id);
  return !items.length || pendingRuleItems_(items);
}
/** Owner editor diagnostic: reads category policy only; does not create requests. */
function inspectRepeatRequestPolicy() {
  TRAINING_SCOPE_=null;resetDb_();
  const cats=T_('CATEGORIES').rows;
  Logger.log(JSON.stringify({version:API_VERSION,repeat:cats.filter(repeatCategory_).map(function(c){return c.name;}),rounds:rwCats_(),mode:cfg_('rw_mode','ALWAYS'),days:cfgNum_('rw_days',5),request_rule:cfg_('request_rule','ONE_PENDING')}));
}
/** Owner-only installation of the requested office round; retains duration and urgency. */
function enableOfficeRequestRounds() {
  TRAINING_SCOPE_=null;resetDb_();
  const office=T_('CATEGORIES').rows.filter(function(c){return String(c.name||'').trim()==='วัสดุสำนักงาน';})[0];
  if(!office)throw appErr_('BAD_CAT','ไม่พบหมวดวัสดุสำนักงาน');
  const data={mode:'MONTHLY',days:cfgNum_('rw_days',5),cats:[String(office.cat_id)],urgent_enabled:cfgBool_('urgent_enabled',true)};
  const ctx={user:{code:'EDITOR_OWNER',name:'เจ้าของโครงการ',role:'ADMIN'},uuid:Utilities.getUuid(),action:'requestWindowSave',real_epoch:realTrialEpoch_()};
  runOp_(ctx,'requestWindowSave',data,function(w){return apiRequestWindowSave_(ctx,data,w);});
  inspectRepeatRequestPolicy();
}
