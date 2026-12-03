/** Supply electronic signatures. Installed after the existing backend; no stock logic replaced. */
SCHEMA.SIGNERS = ['owner_type', 'owner_id', 'signer_name', 'signer_position', 'sig_png', 'updated_by', 'updated_at', 'op_uuid'];
SCHEMA.REQUEST_SIGNS = ['req_id', 'slot', 'signer_name', 'signer_position', 'sig_png', 'method', 'signed_by', 'signed_at', 'content_hash', 'op_uuid', 'edit_count_at_sign'];
['signer_name', 'signer_position'].forEach(function (k) { if (SCHEMA.DEPARTMENTS.indexOf(k) < 0) SCHEMA.DEPARTMENTS.push(k); });
['signer_name_at_submit', 'signer_position_at_submit', 'signer_snapshot_set'].forEach(function (k) { if (SCHEMA.REQUESTS.indexOf(k) < 0) SCHEMA.REQUESTS.push(k); });

function esSchemaGuard_() {
  const ss = db_(), p = PropertiesService.getScriptProperties(), key = 'ESIGN_SCHEMA_' + ss.getId();
  if (p.getProperty(key) === '1.13.0') return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw appErr_('BUSY', 'ระบบกำลังเตรียมข้อมูลการลงนาม กรุณาลองใหม่');
  try {
    ['DEPARTMENTS', 'REQUESTS', 'SIGNERS', 'REQUEST_SIGNS'].forEach(function (n) { ensureSheet_(ss, n, SCHEMA[n]); });
    ['SIGNERS', 'REQUEST_SIGNS'].forEach(function (n) {
      const sh = ss.getSheetByName(n), c = SCHEMA[n].indexOf('sig_png') + 1;
      sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    });
    const config = ss.getSheetByName('CONFIG'), vals = config.getRange(1, 1, Math.max(1, config.getLastRow()), 3).getValues();
    const defaults = [['req_sign_mode', 'PAPER', 'รูปแบบใบเบิก PAPER / ESIGN'], ['req_sign_method', 'SAVED', 'วิธีลงนาม SAVED / DRAW']];
    defaults.forEach(function (r) { if (!vals.some(function (x) { return x[0] === r[0]; })) config.appendRow(r); });
    SpreadsheetApp.flush(); p.setProperty(key, '1.13.0');
  } finally { lock.releaseLock(); resetDb_(); }
}
function esOfficer_(u) { return !!u && ['OFFICER', 'SUPPLY_HEAD', 'ADMIN'].indexOf(u.role) >= 0; }
function esDept_(u) { return !String(u.position || '').trim() || String(u.position).trim() === '-'; }
function esOwner_(u) { return { type: esDept_(u) ? 'DEPT' : 'USER', id: esDept_(u) ? u.dept_id : u.code }; }
function esRequestOwner_(u, r) {
  const dept = !String(r.requester_position_at_submit || '').trim() || String(r.requester_position_at_submit).trim() === '-';
  return { type: dept ? 'DEPT' : 'USER', id: dept ? r.dept_id : u.code };
}
function esFindSigner_(type, id) {
  return T_('SIGNERS').rows.filter(function (r) { return r.owner_type === type && String(r.owner_id) === String(id); })[0] || null;
}
/** Recovery must use both columns: SIGNERS and REQUEST_SIGNS have composite keys. */
function esPlanRow_(update) {
  if (update.t !== 'SIGNERS' && update.t !== 'REQUEST_SIGNS') return byKey_(update.t)[update.key];
  return T_(update.t).rows.filter(function (r) { return String(r[SCHEMA[update.t][0]]) === String(update.before[0]) && String(r[SCHEMA[update.t][1]]) === String(update.before[1]); })[0];
}
function esPlanKey_(name, row) { return name === 'SIGNERS' || name === 'REQUEST_SIGNS' ? JSON.stringify([String(row[0]), String(row[1])]) : String(row[0]); }
function esIdentity_(u, type, id) {
  if (type === 'DEPT') {
    const d = find_('DEPARTMENTS', id);
    if (!d) throw appErr_('BAD_DEPT', 'ไม่พบส่วนงาน');
    return { signer_name: String(d.signer_name || ''), signer_position: String(d.signer_position || '') };
  }
  return { signer_name: String(u.name || ''), signer_position: String(u.position || '') === '-' ? '' : String(u.position || '') };
}
function esPng_(png) {
  if (typeof png !== 'string' || png.length > 40000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(png)) throw appErr_('BAD_SIGNATURE', 'ใช้ภาพ PNG ขนาดไม่เกิน 40,000 ตัวอักษร');
  let b; try { b = Utilities.base64Decode(png.slice(22)); } catch (e) { throw appErr_('BAD_SIGNATURE', 'อ่านภาพลายเซ็นไม่ได้'); }
  const u = function (i) { return (b[i] + 256) % 256; };
  const word = function (i) { return u(i) * 16777216 + u(i + 1) * 65536 + u(i + 2) * 256 + u(i + 3); };
  if (b.length < 45 || [137,80,78,71,13,10,26,10].some(function (v, i) { return u(i) !== v; }) || word(8) !== 13 || word(12) !== 1229472850 || word(16) < 1 || word(16) > 600 || word(20) < 1 || word(20) > 200) throw appErr_('BAD_SIGNATURE', 'ภาพลายเซ็นต้องเป็น PNG ไม่เกิน 600 × 200 พิกเซล');
  return png;
}
function esPin_(u, pin) {
  const a = phAccount_(u.code), f = pinFail_(u.code), ms = Date.now();
  if (!a || !a.active || !a.hasPin || a.mustChg) throw appErr_('SIGN_ACCOUNT', 'บัญชีนี้ยังไม่พร้อมใช้ลายเซ็นที่บันทึกไว้');
  if (f.until > ms || a.phLock > ms) throw appErr_('LOCKED', 'บัญชีถูกล็อกชั่วคราว กรุณารอแล้วลองใหม่');
  if (!/^\d{4}$/.test(String(pin || '')) || hashPin_(String(pin), a.salt) !== a.hash) {
    const n = f.n + 1, max = cfgNum_('pin_max_fail', 5), mins = cfgNum_('pin_lock_minutes', 15);
    setPinFail_(u.code, { n: n, until: n >= max ? ms + mins * 60000 : 0 });
    audit_(u.code, 'SIGN_PIN_FAIL', 'ACCOUNT', u.code, { fail: n, locked: n >= max });
    throw appErr_(n >= max ? 'LOCKED' : 'SIGN_PIN_FAILED', n >= max ? 'ใส่ PIN ผิดหลายครั้ง ระบบล็อกชั่วคราว' : 'PIN ไม่ถูกต้อง เหลืออีก ' + (max - n) + ' ครั้ง');
  }
  setPinFail_(u.code, null);
}
function esSaveOwner_(ctx, d, w, type, id) {
  const old = esFindSigner_(type, id), identity = esIdentity_(ctx.user, type, id);
  const ch = Object.assign(identity, { updated_by: ctx.user.code, updated_at: now_() });
  if (Object.prototype.hasOwnProperty.call(d, 'png')) ch.sig_png = d.png === '' ? '' : esPng_(d.png);
  if (old) w.update('SIGNERS', old, ch);
  else w.insert('SIGNERS', Object.assign({ owner_type: type, owner_id: id, sig_png: '' }, ch));
  w.audit(type === 'DEPT' ? 'SIGNER_SAVE' : 'MY_SIG_SAVE', 'SIGNERS', type + ':' + id, { has_sig: !!(ch.sig_png === undefined ? old && old.sig_png : ch.sig_png) });
  return { saved: true, has_sig: !!(ch.sig_png === undefined ? old && old.sig_png : ch.sig_png) };
}
function esSignerList_(ctx) {
  if (!esOfficer_(ctx.user)) throw appErr_('FORBIDDEN', 'ไม่มีสิทธิ์จัดการผู้ลงนามส่วนงาน');
  return T_('DEPARTMENTS').rows.map(function (d) {
    const r = esFindSigner_('DEPT', d.dept_id);
    return { dept_id: d.dept_id, name: d.name, signer_name: d.signer_name || '', signer_position: d.signer_position || '', sig_png: r ? r.sig_png : '', has_sig: !!(r && r.sig_png) };
  });
}
function esSignerSave_(ctx, d, w) {
  if (!esOfficer_(ctx.user)) throw appErr_('FORBIDDEN', 'ไม่มีสิทธิ์จัดการผู้ลงนามส่วนงาน');
  const dept = find_('DEPARTMENTS', str_(d.dept_id, 40));
  if (!dept) throw appErr_('BAD_DEPT', 'ไม่พบส่วนงาน');
  if (Object.prototype.hasOwnProperty.call(d, 'png') && d.png !== '') esPng_(d.png);
  const ch = { signer_name: str_(d.signer_name, 100), signer_position: str_(d.signer_position, 150) };
  w.update('DEPARTMENTS', dept, ch);
  const out = esSaveOwner_(ctx, d, w, 'DEPT', dept.dept_id);
  return Object.assign(out, ch, { changed: true });
}
function esMySignature_(ctx, d) {
  let owner = { type: 'USER', id: ctx.user.code };
  if (d && d.for_request) {
    const req = mustReq_(d.req_id);
    if (req.user_code !== ctx.user.code) throw appErr_('FORBIDDEN', 'ไม่มีสิทธิ์ใช้ลายเซ็นของใบนี้');
    owner = esRequestOwner_(ctx.user, req);
  }
  const r = esFindSigner_(owner.type, owner.id);
  return Object.assign(esIdentity_(ctx.user, owner.type, owner.id), { sig_png: r ? r.sig_png : '', has_sig: !!(r && r.sig_png), owner_type: owner.type });
}
function esMySignatureSave_(ctx, d, w) { return esSaveOwner_(ctx, d, w, 'USER', ctx.user.code); }
function esModeSave_(ctx, d, w) {
  if (!esOfficer_(ctx.user)) throw appErr_('FORBIDDEN', 'ไม่มีสิทธิ์ตั้งค่าการลงนาม');
  if (['PAPER', 'ESIGN'].indexOf(d.mode) < 0 || ['SAVED', 'DRAW'].indexOf(d.method) < 0) throw appErr_('BAD_SIGN_MODE', 'รูปแบบการลงนามไม่ถูกต้อง');
  cfgSet_(w, 'req_sign_mode', d.mode, 'รูปแบบใบเบิก PAPER / ESIGN');
  cfgSet_(w, 'req_sign_method', d.method, 'วิธีลงนาม SAVED / DRAW');
  w.audit('REQ_SIGN_MODE', 'CONFIG', 'req_sign_mode', { mode: d.mode, method: d.method });
  return { req_sign_mode: d.mode, req_sign_method: d.method };
}
function esHash_(r) {
  return sha_(stableJson_({ req_no: String(r.req_no), items: itemsOf_(r.req_id).slice().sort(function (a, b) { return String(a.item_id).localeCompare(String(b.item_id)); }).map(function (i) {
    return [i.mat_id, num_(i.qty_req), blank_(i.qty_approved) ? null : num_(i.qty_approved), blank_(i.qty_issued) ? null : num_(i.qty_issued), num_(i.qty_returned)];
  }) }));
}
function esSigns_(r) {
  const out = {}, hash = esHash_(r);
  T_('REQUEST_SIGNS').rows.filter(function (x) { return x.req_id === r.req_id; }).forEach(function (x) {
    out[x.slot] = { signer_name: x.signer_name, signer_position: x.signer_position, sig_png: x.sig_png, method: x.method, signed_at: x.signed_at,
      content_changed: x.content_hash !== hash, edited: num_(r.edit_count) > num_(x.edit_count_at_sign) };
  });
  return out;
}
function esSignAllowed_(u, r, slot) {
  if (['CANCELLED', 'REJECTED', 'RETURNED'].indexOf(r.status) >= 0) throw appErr_('BAD_STATUS', 'สถานะใบเบิกนี้ยังลงนามไม่ได้');
  const allowed = (slot === 'REQ' && r.user_code === u.code) || (slot === 'APPR' && u.role === 'SUPPLY_HEAD' && r.approved_by === u.code && !!r.approved_at) ||
    (slot === 'ISS' && esOfficer_(u) && r.issued_by === u.code && !!r.issued_at) || (slot === 'RECV' && esOfficer_(u) && r.issued_by === u.code && !!r.issued_at);
  if (!allowed) throw appErr_('FORBIDDEN', 'ไม่มีสิทธิ์ลงนามในช่องนี้');
}
function esResolve_(ctx, r, slot, d) {
  esSignAllowed_(ctx.user, r, slot);
  if (String(cfg_('req_sign_mode', 'PAPER')) !== 'ESIGN') throw appErr_('SIGN_DISABLED', 'ขณะนี้ใช้ใบเบิกแบบกระดาษ');
  if (d.method !== 'SAVED' && d.method !== 'DRAW') throw appErr_('BAD_SIGNATURE', 'วิธีลงนามไม่ถูกต้อง');
  const owner = slot === 'REQ' ? esRequestOwner_(ctx.user, r) : { type: 'USER', id: ctx.user.code };
  let identity = esIdentity_(ctx.user, owner.type, owner.id), png, saved = null;
  if (slot === 'RECV') {
    if (d.method !== 'DRAW') throw appErr_('BAD_SIGNATURE', 'ผู้รับวัสดุต้องเซ็นบนจอหรือนำเข้าภาพของผู้รับ');
    identity = { signer_name: str_(r.receiver_name, 120), signer_position: '' };
  }
  if (!identity.signer_name) throw appErr_('NEED_SIGNER', 'ยังไม่ได้ระบุชื่อผู้ลงนามส่วนงาน กรุณาติดต่อเจ้าหน้าที่พัสดุ');
  if (d.method === 'SAVED') {
    esPin_(ctx.user, d.pin);
    saved = esFindSigner_(owner.type, owner.id);
    if (!saved || !saved.sig_png) throw appErr_('NO_SIGNATURE', 'ยังไม่มีลายเซ็นที่บันทึกไว้ สามารถเซ็นบนจอหรือนำเข้าภาพได้');
    png = esPng_(saved.sig_png);
  } else png = esPng_(d.png);
  // Request snapshots keep the name at submission, including deliberately empty snapshots.
  if (slot === 'REQ' && isTrue_(r.signer_snapshot_set) && owner.type === 'DEPT') {
    identity = { signer_name: String(r.signer_name_at_submit || identity.signer_name), signer_position: String(r.signer_position_at_submit || identity.signer_position) };
  }
  if (slot === 'REQ' && owner.type === 'USER') identity = { signer_name: r.requester_name_at_submit || identity.signer_name, signer_position: r.requester_position_at_submit || '' };
  if (slot === 'APPR') identity = { signer_name: r.approved_name_snapshot || identity.signer_name, signer_position: r.approved_position_snapshot || identity.signer_position };
  if (saved && String(saved.signer_name || '') !== String(identity.signer_name || '')) throw appErr_('SIGNER_CHANGED', 'ชื่อผู้ลงนามประจำส่วนงานเปลี่ยนแล้ว ลายเซ็นที่บันทึกไว้ไม่ตรงกับชื่อในใบนี้ กรุณาตรวจสอบหรือเซ็นบนกระดาษ');
  return Object.assign(identity, { sig_png: png, method: d.method, signed_by: ctx.user.code, signed_at: now_(), content_hash: esHash_(r), edit_count_at_sign: num_(r.edit_count) });
}
function esStoreSign_(ctx, r, slot, rec, w) {
  const old = T_('REQUEST_SIGNS').rows.filter(function (x) { return x.req_id === r.req_id && x.slot === slot; })[0];
  const previousHash = old ? old.content_hash : '';
  if (old) w.update('REQUEST_SIGNS', old, rec); else w.insert('REQUEST_SIGNS', Object.assign({ req_id: r.req_id, slot: slot }, rec));
  w.touch('docs', r.req_id);
  w.audit('REQUEST_SIGN', 'REQUESTS', r.req_id, { slot: slot, method: rec.method, replaced: !!old, content_hash: rec.content_hash, previous_hash: previousHash });
}
function esRequestSign_(ctx, d, w) {
  const r = mustReq_(d.req_id), slot = String(d.slot || 'REQ');
  if (d.expected_hash !== esHash_(r)) throw appErr_('SIGN_STALE', 'รายการในใบเบิกเปลี่ยนแล้ว กรุณาเปิดใบล่าสุดก่อนลงนาม');
  const rec = esResolve_(ctx, r, slot, d);
  esStoreSign_(ctx, r, slot, rec, w);
  return { req_id: r.req_id, signed: true, slot: slot, signed_at: rec.signed_at };
}
/** Attach preview data AFTER commit, outside OP_LOG/result cache size limits. */
function esSignResponse_(ctx, d, result) {
  if (d.return_request !== true || !result || !result.signed) return result;
  const out = Object.assign({}, result);
  try { resetDb_(); out.request = esGetRequest_(ctx, { req_id: out.req_id }); }
  catch (e) { out.preview_warning = 'บันทึกลายเซ็นแล้ว แต่เตรียมตัวอย่างพิมพ์ไม่สำเร็จ กรุณาเปิดใบล่าสุด'; }
  return out;
}
/** One authorized read for the dialog; never return a saved image for another slot/owner. */
function esSignContext_(ctx, d) {
  const r = mustReq_(d.req_id), slot = String(d.slot || 'REQ');
  esSignAllowed_(ctx.user, r, slot);
  if (String(cfg_('req_sign_mode', 'PAPER')) !== 'ESIGN') throw appErr_('SIGN_DISABLED', 'ขณะนี้ใช้ใบเบิกแบบกระดาษ');
  return {
    request: esGetRequest_(ctx, { req_id: r.req_id }),
    saved: slot === 'RECV' ? {} : esMySignature_(ctx, { for_request: slot === 'REQ', req_id: r.req_id })
  };
}
function esWorkflowSign_(ctx, d, w, out, slot) {
  if (!d.sign) return out;
  const r = mustReq_(out.req_id || d.req_id);
  let rec;
  try { rec = esResolve_(ctx, r, slot, d.sign); }
  catch (e) {
    if (!e || !e.app) throw e;
    out.sign_warning = e.message; w.audit('SIGN_SKIPPED', 'REQUESTS', r.req_id, { slot: slot, reason: e.code }); return out;
  }
  esStoreSign_(ctx, r, slot, rec, w); return out;
}
function esSubmit_(ctx, d, w) {
  const out = apiSubmitRequest_(ctx, d, w), r = mustReq_(out.req_id);
  if (esDept_(ctx.user)) {
    const identity = esIdentity_(ctx.user, 'DEPT', ctx.user.dept_id);
    w.update('REQUESTS', r, { signer_name_at_submit: identity.signer_name, signer_position_at_submit: identity.signer_position, signer_snapshot_set: true });
  }
  return esWorkflowSign_(ctx, d, w, out, 'REQ');
}
function esApprove_(ctx, d, w) { return esWorkflowSign_(ctx, d, w, apiApproveRequest_(ctx, d, w), 'APPR'); }
function esIssue_(ctx, d, w) {
  const out = esWorkflowSign_(ctx, d, w, apiIssueRequest_(ctx, d, w), 'ISS');
  if (d.recv_sign) esWorkflowSign_(ctx, { req_id: d.req_id, sign: Object.assign({ method: 'DRAW' }, d.recv_sign) }, w, out, 'RECV');
  return out;
}
function esGetRequest_(ctx, d) {
  const out = apiGetRequest_(ctx, d), r = mustReq_(d.req_id), dept = find_('DEPARTMENTS', r.dept_id);
  out.signer_name = isTrue_(r.signer_snapshot_set) ? r.signer_name_at_submit || '' : dept && dept.signer_name || '';
  out.signer_position = isTrue_(r.signer_snapshot_set) ? r.signer_position_at_submit || '' : dept && dept.signer_position || '';
  out.signs = esSigns_(r); out.sign_content_hash = esHash_(r);
  out.signed_then_edited = Object.keys(out.signs).some(function (k) { return out.signs[k].edited; });
  out.sign_slots = ['REQ', 'APPR', 'ISS', 'RECV'].filter(function (slot) { try { esSignAllowed_(ctx.user, r, slot); return true; } catch (e) { return false; } });
  return out;
}
function esMe_(ctx) {
  const out = apiMe_(ctx), owner = esOwner_(ctx.user), sig = esFindSigner_(owner.type, owner.id);
  out.cfg.req_sign_mode = String(cfg_('req_sign_mode', 'PAPER'));
  out.cfg.req_sign_method = String(cfg_('req_sign_method', 'SAVED'));
  out.cfg.esign_version = '1.14.0'; out.user.has_sig = !!(sig && sig.sig_png);
  out.cfg.esign_context_version = 1;
  out.departments.forEach(function (d) { const r = find_('DEPARTMENTS', d.dept_id); d.signer_name = r.signer_name || ''; d.signer_position = r.signer_position || ''; });
  return out;
}
function esMasters_(ctx) {
  const out = apiMasters_(ctx);
  out.departments.forEach(function (d) { const r = find_('DEPARTMENTS', d.dept_id); d.signer_name = r.signer_name || ''; d.signer_position = r.signer_position || ''; });
  return out;
}
