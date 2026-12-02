/* ระบบบริหารวัสดุสำนักงาน · reqtext.js (1.15.0) — ข้อความบนใบเบิกวัสดุที่ตั้งค่าได้
 * แก้ได้เฉพาะถ้อยคำ · ตาราง (หัวคอลัมน์ ความกว้าง จำนวนแถว) และรูปแบบหน้าคงเดิม
 * ค่าที่ตั้งเก็บใน CONFIG.req_print_text (เฉพาะช่องที่ต่างจากค่าเริ่มต้น) · ไม่ได้ตั้ง = พิมพ์เหมือนรุ่นก่อนทุกตัวอักษร
 * รายชื่อช่องและช่องเติมต้องตรงกับ REQ_TEXT_KEYS_ / REQ_TEXT_FIELDS_ ในรหัส GAS */
'use strict';
const ReqText = (function () {
  /** ช่องเติม [ชื่อ, คำอธิบาย] */
  const FIELDS = [
    ['หน่วยงาน', 'ชื่อหน่วยงาน (ตั้งค่าระบบ)'], ['ส่วนงาน', 'ส่วนงานของผู้ขอเบิก'], ['เลขที่', 'เลขที่ใบเบิก'], ['วันที่', 'วันที่ยื่น (เต็ม)'],
    ['ผู้ขอเบิก', 'ชื่อผู้ขอเบิก'], ['ตำแหน่ง', 'ตำแหน่งผู้ขอเบิก (ว่าง = -)'], ['วัตถุประสงค์', 'วัตถุประสงค์ (ว่าง = ใช้ในราชการ)'],
    ['รวมจ่ายจริง', 'จำนวนจ่ายจริงรวมตามหน่วย'], ['วันที่ยื่น', 'วันที่ยื่น (ว่าง = จุดไข่ปลา)'], ['วันเวลาอนุมัติ', 'วันเวลาที่อนุมัติ'],
    ['วันที่จ่าย', 'วันที่ส่งมอบ (ว่าง = จุดไข่ปลา)'], ['จำนวนครั้งที่แก้', 'จำนวนครั้งที่แก้ยอดจ่าย'], ['วันเวลาแก้', 'วันเวลาที่แก้ล่าสุด'],
    ['ผู้แก้', 'ผู้แก้ยอดจ่าย'], ['เหตุผลแก้', 'เหตุผลที่แก้'], ['ชื่อระบบ', 'ชื่อระบบ'], ['เวลาพิมพ์', 'วันเวลาที่พิมพ์']
  ];
  /** ช่องข้อความ: k รหัส · g กลุ่ม · label · def ค่าเริ่มต้น (ตรงรุ่นก่อน) · opt เว้นว่างได้ · multi หลายบรรทัด · hint */
  const DEFS = [
    { k: 'title', g: 'หัวกระดาษ', label: 'หัวเรื่อง', def: 'ใบเบิกวัสดุ', max: 60 },
    { k: 'org', g: 'หัวกระดาษ', label: 'บรรทัดใต้หัวเรื่อง', def: '{{หน่วยงาน}}', max: 120 },
    { k: 'qr', g: 'หัวกระดาษ', label: 'ข้อความใต้ QR', def: 'สแกนเปิดใบนี้', max: 30, opt: true, hint: 'เว้นว่าง = ไม่พิมพ์' },
    { k: 'meta_left', g: 'หัวกระดาษ', label: 'บรรทัดส่วนงาน (ซ้าย)', def: 'ใบเบิกวัสดุ **{{ส่วนงาน}}**', max: 120, opt: true },
    { k: 'meta_no', g: 'หัวกระดาษ', label: 'เลขที่ (ขวา)', def: 'เลขที่ **{{เลขที่}}**', max: 60 },
    { k: 'meta_date', g: 'หัวกระดาษ', label: 'วันที่ (ขวา)', def: 'วันที่ {{วันที่}}', max: 60 },
    { k: 'intro', g: 'ประโยคขอเบิก', label: 'บัญชีบุคคล', def: 'ข้าพเจ้า {{ผู้ขอเบิก}} ตำแหน่ง {{ตำแหน่ง}} มีความประสงค์ขอเบิกวัสดุตามรายการต่อไปนี้ เพื่อ{{วัตถุประสงค์}}', max: 400, multi: true, hint: 'กด Enter เพื่อขึ้นบรรทัดใหม่' },
    { k: 'intro_dept', g: 'ประโยคขอเบิก', label: 'บัญชีส่วนงาน (ตำแหน่งว่างหรือ "-")', def: '', max: 400, multi: true, opt: true, hint: 'เว้นว่าง = ใช้ประโยคแบบบัญชีบุคคล · กด Enter เพื่อขึ้นบรรทัดใหม่' },
    { k: 'sum_line', g: 'ใต้ตาราง', label: 'บรรทัดรวมจ่ายจริง', def: 'รวมจ่ายจริงตามหน่วย: {{รวมจ่ายจริง}}', max: 120, opt: true, hint: 'เว้นว่าง = ไม่พิมพ์บรรทัดนี้' },
    { k: 'sum_none', g: 'ใต้ตาราง', label: 'คำแทนเมื่อยังไม่จ่าย', def: 'ยังไม่จ่าย', max: 40 },
    { k: 'sign_word', g: 'ช่องลงนาม', label: 'คำหน้าเส้นลงชื่อ', def: 'ลงชื่อ', max: 20 },
    { k: 'role_req', g: 'ช่องลงนาม', label: 'ช่องที่ 1 · ชื่อช่อง', def: 'ผู้ขอเบิก', max: 40 },
    { k: 'date_req', g: 'ช่องลงนาม', label: 'ช่องที่ 1 · วันที่', def: 'วันที่ {{วันที่ยื่น}}', max: 60 },
    { k: 'role_appr', g: 'ช่องลงนาม', label: 'ช่องที่ 2 · ชื่อช่อง', def: 'ผู้อนุมัติจ่ายวัสดุ', max: 40 },
    { k: 'not_approved', g: 'ช่องลงนาม', label: 'ช่องที่ 2 · ก่อนอนุมัติ', def: 'ยังไม่อนุมัติ', max: 40, opt: true },
    { k: 'approved_word', g: 'ช่องลงนาม', label: 'ช่องที่ 2 · หลังอนุมัติ (แทนเส้นลงชื่อ)', def: 'อนุมัติผ่านระบบ', max: 40 },
    { k: 'date_appr', g: 'ช่องลงนาม', label: 'ช่องที่ 2 · วันเวลาอนุมัติ', def: '{{วันเวลาอนุมัติ}}', max: 60, opt: true },
    { k: 'role_iss', g: 'ช่องลงนาม', label: 'ช่องที่ 3 · ชื่อช่อง', def: 'เจ้าหน้าที่พัสดุ', max: 40 },
    { k: 'date_iss', g: 'ช่องลงนาม', label: 'ช่องที่ 3 · วันที่', def: 'วันที่ {{วันที่จ่าย}}', max: 60 },
    { k: 'recv_title', g: 'ช่องผู้รับวัสดุ', label: 'ข้อความรับรอง', def: 'ได้รับวัสดุตามรายการข้างต้นถูกต้องครบถ้วนแล้ว', max: 120 },
    { k: 'role_recv', g: 'ช่องผู้รับวัสดุ', label: 'ชื่อช่อง', def: 'ผู้รับวัสดุ', max: 40 },
    { k: 'date_recv', g: 'ช่องผู้รับวัสดุ', label: 'วันที่', def: 'วันที่ {{วันที่จ่าย}}', max: 60 },
    { k: 'edit_note', g: 'อื่น ๆ', label: 'หมายเหตุเมื่อแก้ยอดจ่าย', def: 'หมายเหตุ: แก้ไขจำนวนที่จ่าย {{จำนวนครั้งที่แก้}} ครั้ง ล่าสุด {{วันเวลาแก้}} โดย {{ผู้แก้}} เหตุผล {{เหตุผลแก้}}', max: 300, multi: true },
    { k: 'foot', g: 'อื่น ๆ', label: 'ท้ายกระดาษ (ซ้ายล่าง)', def: 'พิมพ์จาก{{ชื่อระบบ}} {{เวลาพิมพ์}}', max: 120, opt: true }
  ];
  // หมายเหตุ: รหัสช่องห้ามชื่อ total / value_* / *_value (หลังบ้านตัดคีย์มูลค่าออกจากข้อมูลของผู้ขอเบิก)
  const BY = {}; DEFS.forEach(function (d) { BY[d.k] = d; });
  const NAMES = FIELDS.map(function (f) { return f[0]; });
  const dots = '..................................';

  /** ค่าที่ตั้งไว้ (เฉพาะช่องที่ต่างจากค่าเริ่มต้น) */
  function saved() { const x = App.S.cfg && App.S.cfg.req_print_text; return (x && x.t) || {}; }
  /** ข้อความทุกช่อง: ค่าที่ตั้ง ทับค่าเริ่มต้น · over = ค่าทดลองจากหน้าแก้ไข */
  function texts(over) {
    const s = over || saved(), o = {};
    DEFS.forEach(function (d) { o[d.k] = Object.prototype.hasOwnProperty.call(s, d.k) && typeof s[d.k] === 'string' ? s[d.k] : d.def; });
    return o;
  }
  /** ข้อความ → HTML: escape ก่อน · **ตัวหนา** · แทนช่องเติม (ค่าข้อมูล escape เสมอ) */
  function fill(tpl, data) {
    return U.esc(tpl).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, function (m, n) {
      return Object.prototype.hasOwnProperty.call(data, n) ? U.esc(data[n]) : m;
    });
  }
  /** ข้อความล้วน (ท้ายกระดาษตอนพิมพ์จริง) */
  function plain(tpl, data) {
    return String(tpl).replace(/\*\*(.+?)\*\*/g, '$1').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, function (m, n) {
      return Object.prototype.hasOwnProperty.call(data, n) ? String(data[n] === undefined || data[n] === null ? '' : data[n]) : m;
    });
  }
  function totals(items) {
    const u = {};
    (items || []).forEach(function (i) {
      if (i.qty_issued === null || i.qty_issued === undefined || i.qty_issued === '') return;
      const k = i.unit_name || 'หน่วย';
      u[k] = (u[k] || 0) + Number(i.qty_issued) - Number(i.qty_returned || 0);
    });
    return Object.keys(u).map(function (k) { return U.n(u[k]) + ' ' + k; }).join(' · ');
  }
  /** ข้อมูลช่องเติมของใบเบิก r */
  function data(r, T) {
    const d = function (v) { return v ? U.thDate(v) : '...../...../.....'; };
    const tot = totals(r.items);
    return {
      'หน่วยงาน': r.org_name || (App.S.cfg && App.S.cfg.org_name) || 'ศาลจังหวัดลพบุรี',
      'ส่วนงาน': r.dept_name || '-', 'เลขที่': r.req_no || '', 'วันที่': U.thDate(r.created_at),
      'ผู้ขอเบิก': r.requester_name || '', 'ตำแหน่ง': r.requester_position || '-', 'วัตถุประสงค์': r.purpose || 'ใช้ในราชการ',
      'รวมจ่ายจริง': tot || T.sum_none, 'วันที่ยื่น': d(r.created_at), 'วันเวลาอนุมัติ': r.approved_at ? U.thDateTime(r.approved_at) : '',
      'วันที่จ่าย': d(r.issued_at), 'จำนวนครั้งที่แก้': r.edit_count || '', 'วันเวลาแก้': r.edited_at ? U.thDateTime(r.edited_at) : '',
      'ผู้แก้': r.edited_name || '', 'เหตุผลแก้': r.edit_reason || '', 'ชื่อระบบ': U.APP_NAME, 'เวลาพิมพ์': U.thDateTime(new Date())
    };
  }
  /** บัญชีส่วนงาน = บัญชีที่ไม่ได้ใส่ตำแหน่ง หรือใส่ตำแหน่งเป็น "-" (1.15.3 · "-" ไม่ถูกถามตำแหน่งตอนเข้าระบบ) */
  function isDept(r) { const p = String(r.requester_position || '').trim(); return !p || p === '-'; }
  /** ใช้ประโยคแบบส่วนงานเมื่อเป็นบัญชีส่วนงาน และตั้งประโยคไว้ */
  function introKey(r, T) { return isDept(r) && String(T.intro_dept || '').trim() ? 'intro_dept' : 'intro'; }

  /** ส่วนต่าง ๆ ของใบเบิก (HTML) — print.js ประกอบตามโครงเดิม */
  function parts(r, over) {
    // 1.15.4 ช่องหลายบรรทัด (ประโยคขอเบิก หมายเหตุ): กด Enter = ขึ้นบรรทัดใหม่บนใบเบิก
    const T = texts(over), D = data(r, T), f = function (k) {
      const h = fill(T[k], D);
      return BY[k] && BY[k].multi ? h.replace(/\r?\n/g, '<br>') : h;
    };
    const ok = !!r.approval_valid;
    return {
      title: f('title'), org: f('org'), qr: T.qr.trim() ? f('qr') : '', meta_left: f('meta_left'), meta_no: f('meta_no'), meta_date: f('meta_date'),
      intro: f(introKey(r, T)), total: T.sum_line.trim() ? f('sum_line') : '',
      sign1: f('sign_word') + dots + '<br>' + f('role_req'), date1: f('date_req'),
      sign2: (ok ? f('approved_word') : f('sign_word') + dots) + '<br>' + f('role_appr'), date2: ok ? f('date_appr') : f('not_approved'),
      sign3: f('sign_word') + dots + '<br>' + f('role_iss'), date3: f('date_iss'),
      recv_title: f('recv_title'), recv_line: f('sign_word') + dots + f('role_recv'), recv_date: f('date_recv'),
      edit_note: r.edit_count ? f('edit_note') : '', foot: f('foot'), stamp: plain(T.foot, D)
    };
  }

  /** ตรวจค่าก่อนบันทึก → [{k, msg}] */
  function validate(vals) {
    const errs = [];
    DEFS.forEach(function (d) {
      const v = Object.prototype.hasOwnProperty.call(vals, d.k) ? String(vals[d.k]) : d.def;
      if (!d.opt && !v.trim()) errs.push({ k: d.k, msg: 'เว้นว่างไม่ได้' });
      if (v.length > d.max) errs.push({ k: d.k, msg: 'ยาวเกิน ' + d.max + ' ตัวอักษร' });
      if (/[<>]/.test(v)) errs.push({ k: d.k, msg: 'ใช้เครื่องหมาย < > ไม่ได้' });
      const bad = (v.match(/\{\{\s*([^{}]*?)\s*\}\}/g) || []).map(function (m) { return m.replace(/^\{\{\s*|\s*\}\}$/g, ''); })
        .filter(function (n) { return NAMES.indexOf(n) < 0; });
      if (bad.length) errs.push({ k: d.k, msg: 'ไม่รู้จักช่องเติม {{' + bad.join('}}, {{') + '}}' });
      if ((v.match(/\{\{/g) || []).length !== (v.match(/\}\}/g) || []).length) errs.push({ k: d.k, msg: 'วงเล็บ {{ }} ไม่ครบคู่' });
    });
    const all = DEFS.map(function (d) { return Object.prototype.hasOwnProperty.call(vals, d.k) ? String(vals[d.k]) : d.def; }).join('\n');
    if (!/\{\{\s*เลขที่\s*\}\}/.test(all)) errs.push({ k: 'meta_no', msg: 'ใบเบิกต้องมี {{เลขที่}} อย่างน้อยหนึ่งแห่ง' });
    return errs;
  }
  /** เก็บเฉพาะช่องที่ต่างจากค่าเริ่มต้น */
  function diff(vals) {
    const o = {};
    DEFS.forEach(function (d) { if (Object.prototype.hasOwnProperty.call(vals, d.k) && String(vals[d.k]) !== d.def) o[d.k] = String(vals[d.k]); });
    return o;
  }
  return { FIELDS: FIELDS, DEFS: DEFS, BY: BY, isDept: isDept, texts: texts, saved: saved, parts: parts, validate: validate, diff: diff, fill: fill, plain: plain };
})();
