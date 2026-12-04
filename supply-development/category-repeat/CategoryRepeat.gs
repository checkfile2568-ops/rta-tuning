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
