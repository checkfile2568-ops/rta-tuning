/* ระบบบริหารวัสดุสำนักงาน · print.js — ใบเบิกวัสดุ A4 แนวตั้ง (TH Sarabun New 16 pt) ดูตัวอย่างก่อนพิมพ์ทุกครั้ง
 * ชื่อผู้ขอเบิก ตำแหน่ง ส่วนงาน หัวหน้าส่วน = snapshot ณ วันที่ยื่น · ชื่อเจ้าหน้าที่พัสดุ = ตอนส่งมอบ · ไม่แสดงราคา */
'use strict';
const PrintDoc = (function () {
  const dots = '..................................';
  /** 1.15.2 บรรทัดตำแหน่งของบัญชีส่วนงาน (15pt) ยาวเท่าบรรทัดชื่อในวงเล็บ (17pt) */
  const deptPosDots = '......................................';
  /** ข้อความท้ายกระดาษซ้ายล่าง (ใบเบิก) */
  function stamp() { return 'พิมพ์จาก' + U.APP_NAME + ' ' + U.thDateTime(new Date()); }
  /** ระยะขอบตามระเบียบงานสารบรรณ (ซม.): บน ขวา ล่าง ซ้าย — ซ้าย 3 ขวา 2 */
  const OFFICIAL = [2.5, 2, 2, 3];
  /** ตำแหน่ง/ส่วนงานที่ยาว: ลดขนาดตัวอักษรให้อยู่บรรทัดเดียว ถ้าเล็กสุดแล้วยังไม่พอ ให้ขึ้นบรรทัดที่ 2 */
  function fitText(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.fit'), function (el) {
      el.style.whiteSpace = 'nowrap'; el.style.fontSize = '';
      let pt = parseFloat(getComputedStyle(el).fontSize) * 0.75;
      // 1.15.2 data-min = ขนาดเล็กสุดของช่องนั้น (pt) · ไม่ระบุ = แบบเดิม
      const lim = el.hasAttribute('data-min') ? Number(el.getAttribute('data-min')) + 0.25 : 11;
      while (el.scrollWidth > el.clientWidth + 1 && pt > lim) { pt -= 0.5; el.style.fontSize = pt + 'pt'; }
      if (el.scrollWidth > el.clientWidth + 1) el.style.whiteSpace = 'normal';
    });
  }
  /** ประมาณจำนวนหน้าของแผ่นในหน้าตัวอย่าง (ความสูงเนื้อหา ÷ ความสูงพื้นที่พิมพ์) */
  function pagesOf(sheet, marginsCm, landscape) {
    const mm = 96 / 25.4;
    const pageH = (landscape ? 210 : 297) * mm - (marginsCm[0] + marginsCm[2]) * 10 * mm;
    let bottom = 0;
    Array.prototype.forEach.call(sheet.children, function (c) {
      if (c.classList.contains('pagefoot')) return;
      bottom = Math.max(bottom, c.offsetTop + c.offsetHeight);
    });
    const top = parseFloat(getComputedStyle(sheet).paddingTop) || 0;
    return Math.max(1, Math.ceil((bottom - top - 2) / pageH));
  }
  function d(v) { return v ? U.thDate(v) : '...../...../.....'; }

  /* ── print-kit (ฐานกลางแม่แบบเอกสารที่ปริ้นฮับ) · 1.8.0 ──
   * ใช้แม่แบบจากปริ้นฮับเมื่อมีฉบับที่เผยแพร่แล้วเท่านั้น
   * ไม่มี / อ่านไม่ได้ / backend ยังไม่มีคำสั่ง printTemplates → ใช้แบบเดิมด้านล่าง (ไม่พัง) */
  let PKT = null;
  async function loadTemplates() {
    if (PKT) return PKT;
    try { const r = await API.call('printTemplates'); PKT = (r && r.templates) || {}; }
    catch (e) { PKT = {}; }
    return PKT;
  }
  function pkTpl(id) { return window.PrintKit && PKT && PKT[id] && PKT[id].tpl ? PKT[id].tpl : null; }
  /** ระยะขอบใบเบิก: ตามแม่แบบที่เผยแพร่ (ถ้ามี) ไม่งั้นตามระเบียบ */
  function slipMargins() { const t = pkTpl('supply.req'); return t && t.page && t.page.margins ? t.page.margins.map(Number) : OFFICIAL; }
  function pkReq(r, qr, tpl) {
    const data = PrintKitSupply.reqData(r, App.S.cfg, U.APP_NAME);
    // Adapt only this system's copy of the document; never edit the shared template.
    tpl = JSON.parse(JSON.stringify(tpl));
    (tpl.blocks || []).forEach(function (block) {
      if (block.type === 'table' && block.source === 'รายการ' && !block.columns.some(function (c) { return c.key === 'จำนวนอนุมัติ'; })) {
        const before = block.columns.findIndex(function (c) { return c.key === 'จำนวนจ่าย'; });
        if (before >= 0) block.columns.splice(before, 0, { key: 'จำนวนอนุมัติ', label: 'อนุมัติ', width: 11, align: 'c' });
      }
      if (block.type === 'sign') (block.cols || []).forEach(function (col) {
        if (col.role === 'หัวหน้าส่วน') { col.role = 'ผู้อนุมัติจ่ายวัสดุ'; col.name = '{{ผู้อนุมัติจ่ายวัสดุ|dots}}'; col.sub = '{{ตำแหน่งผู้อนุมัติ}}'; }
      });
    });
    tpl.blocks.push({ id: 'supply-approval-record', type: 'text', if: 'บันทึกอนุมัติ', text: '{{บันทึกอนุมัติ}}', style: { size: 14, before: 8 } });
    data['ป้ายเตือน'] = API.scope() ? 'ข้อมูลตัวอย่างสำหรับฝึกใช้งาน — ห้ามใช้เป็นเอกสารเบิกจ่ายจริง'
      : (App.S.me && App.S.me.realTrial && App.S.me.realTrial.active ? 'รอบทดสอบบนฐานข้อมูลจริง' : '');
    const out = PrintKit.render(tpl, data, {
      assetBase: 'assets/img/',
      slots: {
        flags: function (x) { return x['ป้ายเตือน'] ? '<div class="pk-flag">' + U.esc(x['ป้ายเตือน']) + '</div>' : ''; },
        qr: function () { return qr ? qr + '<small>สแกนเปิดใบนี้</small>' : ''; }
      }
    });
    // ให้หน้าพิมพ์เดิมของระบบรู้จักแผ่น (.sheet) ช่องย่อตัวอักษร (.fit) และเลขหน้า (.pgno)
    return out.html.replace(/\(([.\s…]+)\)/g, '$1').replace('class="pk-sheet', 'class="sheet pk-sheet').replace('class="pk-pagefoot"', 'class="pk-pagefoot pagefoot"')
      .replace('class="pk-pgno"', 'class="pk-pgno pgno"').replace(/class="pk-fit"/g, 'class="pk-fit fit"');
  }

  function signName(name) { return name ? '(' + U.esc(name) + ')' : dots; }
  function signed(r, slot) { return ESign.enabled() && r.signs && r.signs[slot] && ESign.validPng(r.signs[slot].sig_png) ? r.signs[slot] : null; }
  function slotTag(r, slot) { return signed(r, slot) ? '<div class="es-slot">' : '<div>'; }
  function ink(r, slot) { const x = signed(r, slot); return x ? '<span class="es-ink"><img src="' + x.sig_png + '" alt="ลายเซ็น' + U.esc(slot) + '"></span>' : ''; }
  function signedAt(r, slot) { const x = signed(r, slot); return x ? '<small class="es-time">ลงนามอิเล็กทรอนิกส์ ' + U.thDateTime(x.signed_at) + '</small>' : ''; }
  /** qr = SVG จาก U.qrSvg(U.reqLink(req_id)) — ว่างได้ · over = ข้อความทดลอง (หน้าแก้ข้อความใบเบิก) */
  function reqSheet(r, qr, over) {
    const tpl = over || ESign.enabled() ? null : pkTpl('supply.req');
    if (tpl) { try { return pkReq(r, qr, tpl); } catch (e) { /* แม่แบบมีปัญหา → ใช้แบบเดิม */ } }
    const rows = r.items.map(function (i, n) {
      return '<tr><td class="c">' + (n + 1) + '</td><td>' + U.esc(i.name) + '</td><td class="c">' + U.esc(i.unit_name) + '</td><td class="c">' + U.n(i.qty_req) + '</td><td class="c">' + (i.qty_approved !== null && i.qty_approved !== undefined ? U.n(i.qty_approved) : '') + '</td>' +
        '<td class="c">' + (i.qty_issued !== null && i.qty_issued !== undefined ? U.n(i.qty_issued - (i.qty_returned || 0)) : '') + '</td><td>' + (i.qty_returned ? 'จ่าย ' + U.n(i.qty_issued) + ' คืน/แก้ ' + U.n(i.qty_returned) : '') + '</td></tr>';
    });
    while (rows.length < 8) rows.push('<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>');
    // 1.15.0 ถ้อยคำมาจาก ReqText (ตั้งค่าได้) · ตารางและโครงหน้าคงเดิม · over = ค่าทดลองจากหน้าแก้ข้อความ
    const X = ReqText.parts(r, over);
    if (signed(r, 'APPR')) X.sign2 = X.sign1.split('<br>')[0] + '<br>' + X.sign2.split('<br>').slice(1).join('<br>');
    return '<div class="sheet req">' +
      (API.scope() ? '<div style="border:2px solid #a66b00;text-align:center;font-weight:bold;padding:6px">ข้อมูลตัวอย่างสำหรับฝึกใช้งาน — ห้ามใช้เป็นเอกสารเบิกจ่ายจริง</div>' : '') +
      (!API.scope() && App.S.me && App.S.me.realTrial && App.S.me.realTrial.active ? '<div style="border:2px solid #bf6230;text-align:center;font-weight:bold;padding:6px">รอบทดสอบบนฐานข้อมูลจริง</div>' : '') +
      '<div class="head"><div class="seal"><img src="assets/img/court-seal.webp" alt="ตราศาลจังหวัดลพบุรี"></div><div><h1>' + X.title + '</h1><p class="org">' + X.org + '</p></div>' +
      '<div class="qr">' + (qr ? qr + (X.qr ? '<small>' + X.qr + '</small>' : '') : '') + '</div></div>' +
      '<div class="meta"><span>' + X.meta_left + '</span><span>' + X.meta_no + '</span></div>' +
      '<div class="meta"><span></span><span>' + X.meta_date + '</span></div>' +
      '<p class="indent">' + X.intro + '</p>' +
      '<table><thead><tr><th style="width:7%">ลำดับ</th><th>รายการ</th><th style="width:10%">หน่วยนับ</th><th style="width:10%">จำนวน<br>ที่ขอ</th><th style="width:10%">จำนวน<br>อนุมัติ</th><th style="width:10%">จำนวน<br>จ่ายจริง</th><th style="width:13%">หมายเหตุ</th></tr></thead>' +
      '<tbody>' + rows.join('') + '</tbody></table>' +
      (X.total ? '<p style="font-size:14pt">' + X.total + '</p>' : '') +
      '<div class="sign">' +
      // 1.15.1 บัญชีส่วนงาน (ไม่มีตำแหน่ง): เว้นชื่อผู้ขอเบิกเป็นจุดไข่ปลา ให้หัวหน้าส่วนลงชื่อเอง
      // 1.15.2 และเว้นบรรทัดตำแหน่งเป็นจุดไข่ปลา (ไม่มีคำนำ) ไว้ประทับตรา/เขียนตำแหน่ง
      //        ชื่อผู้ขอเบิกยาว → ย่อตัวอักษรให้อยู่บรรทัดเดียว (fitText) เหมือนบรรทัดตำแหน่ง
      // 1.16.0 บัญชีส่วนงานที่ตั้งผู้ลงนามไว้: พิมพ์ (ชื่อผู้ลงนาม) + ตำแหน่ง · ไม่ได้ตั้ง = เส้นจุดเหมือนเดิม
      slotTag(r, 'REQ') + ink(r, 'REQ') + X.sign1 + '<span class="fit nm" data-min="12">' + signName(signed(r, 'REQ') ? r.signs.REQ.signer_name : ReqText.isDept(r) ? r.signer_name : r.requester_name) + '</span><small class="fit" data-min="12">' +
      U.esc(signed(r, 'REQ') ? r.signs.REQ.signer_position : ReqText.isDept(r) ? (r.signer_name || r.signer_position ? r.signer_position || '' : deptPosDots) : r.requester_position || '') + '</small><small>' + X.date1 + '</small>' + signedAt(r, 'REQ') + '</div>' +
      slotTag(r, 'APPR') + ink(r, 'APPR') + X.sign2 + '<br>' + signName(signed(r, 'APPR') ? r.signs.APPR.signer_name : r.approval_valid ? r.approved_by_name : '') + '<small class="fit">' + U.esc(signed(r, 'APPR') ? r.signs.APPR.signer_position : r.approval_valid ? r.approved_position || '' : '') + '</small><small>' + X.date2 + '</small>' + signedAt(r, 'APPR') + '</div>' +
      slotTag(r, 'ISS') + ink(r, 'ISS') + X.sign3 + '<br>' + signName(signed(r, 'ISS') ? r.signs.ISS.signer_name : r.issuer_name) + '<small>' + (signed(r, 'ISS') ? U.esc(r.signs.ISS.signer_position) : '&nbsp;') + '</small><small>' + X.date3 + '</small>' + signedAt(r, 'ISS') + '</div></div>' +
      '<div class="recv"><div>' + X.recv_title + '</div>' + (signed(r, 'RECV') ? '<div class="es-slot es-receiver">' : '<div>') + ink(r, 'RECV') + X.recv_line + '</div>' +
      '<div>' + signName(signed(r, 'RECV') ? r.signs.RECV.signer_name : r.receiver_name) + '</div><div>' + X.recv_date + '</div>' + signedAt(r, 'RECV') + '</div>' +
      (r.signed_then_edited ? '<p class="es-edit-note">แก้ไขหลังลงนาม — กรุณาตรวจจำนวนจ่ายและประวัติการแก้ไข</p>' : '') +
      (X.edit_note ? '<p style="font-size:14pt">' + X.edit_note + '</p>' : '') +
      '<div class="foot pagefoot"><span>' + X.foot + '</span><span class="pgno"></span></div></div>';
  }
  /** ข้อความซ้ายล่างตอนพิมพ์ใบเบิกจริง (ตามข้อความที่ตั้ง) */
  function slipStamp(r) { return r ? ReqText.parts(r).stamp : ReqText.plain(ReqText.texts().foot, { 'ชื่อระบบ': U.APP_NAME, 'เวลาพิมพ์': U.thDateTime(new Date()) }); }
  /** ใบจัดเตรียมวัสดุรวม: รวมรายการจากหลายใบ เรียงตามหมวด → รหัส · มีช่องติ๊กและจำนวนแยกตามใบ */
  function pickSheet(reqs) {
    const S = App.S;
    const lim = function (i) { return i.qty_approved !== null && i.qty_approved !== undefined ? i.qty_approved : i.qty_req; };
    const groups = {};
    reqs.forEach(function (r) {
      r.items.forEach(function (i) {
        const q = r.status === 'READY' && i.qty_ready !== null ? i.qty_ready : lim(i);
        if (!(q > 0)) return;
        const m = (S.idx && S.idx[i.mat_id]) || {};
        const cat = (S.cats && S.cats[m.cat_id] || {}).name || 'อื่น ๆ';
        const key = i.mat_id + '|' + i.unit_name;
        const g = groups[cat] = groups[cat] || {};
        const x = g[key] = g[key] || { code: m.code || '', name: i.name, unit: i.unit_name, total: 0, balance: i.balance, per: [] };
        x.total += q;
        x.per.push('<span class="nw">' + U.esc(r.req_no) + ' ×' + U.n(q) + '</span>');
      });
    });
    const cats = Object.keys(groups).sort(function (a, b) { return a === 'อื่น ๆ' ? 1 : b === 'อื่น ๆ' ? -1 : a.localeCompare(b, 'th'); });
    let n = 0;
    const body = cats.map(function (c) {
      const rows = Object.keys(groups[c]).map(function (k) { return groups[c][k]; })
        .sort(function (a, b) { return String(a.code).localeCompare(String(b.code), 'th', { numeric: true }) || a.name.localeCompare(b.name, 'th'); });
      return '<tr class="grp"><td colspan="7"><b>' + U.esc(c) + '</b> (' + rows.length + ' รายการ)</td></tr>' + rows.map(function (x) {
        n++;
        const short = typeof x.balance === 'number' && x.balance < x.total;
        return '<tr><td class="c">☐</td><td class="c">' + n + '</td><td class="nw">' + U.esc(x.code) + '</td><td>' + U.esc(x.name) + '</td><td class="c">' + U.esc(x.unit) + '</td>' +
          '<td class="r"><b>' + U.n(x.total) + '</b>' + (short ? '<br><small class="nw">เหลือ ' + U.n(x.balance) + '</small>' : '') + '</td><td class="small">' + x.per.join(' · ') + '</td></tr>';
      }).join('');
    }).join('');
    const list = reqs.map(function (r) {
      return '<tr><td>' + U.esc(r.req_no) + '</td><td>' + U.esc(r.requester_name) + '</td><td>' + U.esc(r.dept_name || '') + '</td><td class="c">' + r.items.length + '</td><td>' + U.thDateTime(r.created_at) + '</td></tr>';
    }).join('');
    return '<div class="sheet pick" style="--m:' + (S.cfg.print_margin_cm || 2) + 'cm">' +
      (API.scope() ? '<div style="border:2px solid #a66b00;text-align:center;font-weight:bold;padding:6px">ข้อมูลตัวอย่างสำหรับฝึกใช้งาน</div>' : '') +
      '<h1>ใบจัดเตรียมวัสดุ (รวม ' + reqs.length + ' ใบ)</h1><p class="org">' + U.esc(S.cfg.org_name || 'ศาลจังหวัดลพบุรี') + '</p>' +
      '<div class="meta"><span>พิมพ์เมื่อ ' + U.thDateTime(new Date()) + '</span><span>ผู้พิมพ์ ' + U.esc(S.user.name) + '</span></div>' +
      '<table><thead><tr><th style="width:5%">✓</th><th style="width:5%">ที่</th><th style="width:13%">รหัส</th><th>รายการ</th><th style="width:9%">หน่วย</th><th style="width:9%">รวม</th><th style="width:27%">แยกตามใบเบิก</th></tr></thead><tbody>' +
      (body || '<tr><td colspan="7" class="c">ไม่มีรายการ</td></tr>') + '</tbody></table>' +
      '<p><b>ใบเบิกที่รวมในใบนี้</b></p><table class="list"><thead><tr><th>เลขที่</th><th>ผู้ขอเบิก</th><th>ส่วนงาน</th><th style="width:10%">รายการ</th><th>ยื่นเมื่อ</th></tr></thead><tbody>' + list + '</tbody></table>' +
      '<div class="sign one"><div>ลงชื่อ' + dots + 'ผู้จัดเตรียม<br>(' + U.esc(S.user.name) + ') วันที่ ...../...../.....</div></div>' +
      '<div class="foot"><span>ใบจัดเตรียมใช้ภายในงานพัสดุ — ไม่ใช่หลักฐานการจ่าย</span><span>' + U.esc(U.APP_NAME) + '</span></div></div>';
  }
  /** opts: { margins:[บน,ขวา,ล่าง,ซ้าย] ซม., pages: จำนวนหน้า (>1 จึงพิมพ์เลขหน้า), stamp: ข้อความซ้ายล่างทุกหน้า } */
  function print(sheetHtml, marginCm, landscape, opts) {
    opts = opts || {};
    const root = U.$('#print-root');
    root.innerHTML = sheetHtml;
    let st = U.$('#page-style');
    if (!st) { st = document.createElement('style'); st.id = 'page-style'; document.head.appendChild(st); }
    const m = opts.margins ? opts.margins.map(function (x) { return x + 'cm'; }).join(' ') : (marginCm || 2) + 'cm';
    const font = 'font-family: "PrintTHSN", "PrintSarabun", serif; font-size: 13pt; color: #333; vertical-align: top; padding-top: 4mm;';
    const q = function (t) { return '"' + String(t).replace(/["\\]/g, '') + '"'; };
    st.textContent = '@page { size: A4 ' + (landscape ? 'landscape' : 'portrait') + '; margin: ' + m + ';' +
      (opts.pages > 1 ? ' @bottom-right { content: "หน้า " counter(page) "/" counter(pages); ' + font + ' }' : '') +
      (opts.stamp ? ' @bottom-left { content: ' + q(opts.stamp) + '; ' + font + ' }' : '') + ' }';
    // รอภาพ (ตราศาล) ถอดรหัสเสร็จก่อนสั่งพิมพ์ (1.7.4)
    const imgs = Array.prototype.slice.call(root.querySelectorAll('img'));
    Promise.all(imgs.map(function (im) { return im.decode ? im.decode().catch(function () {}) : null; }))
      .then(function () { setTimeout(function () { window.print(); }, 50); });
  }
  function updateSignatures(root, request, qr) {
    const fresh = document.createElement('div'); fresh.innerHTML = reqSheet(request, qr);
    const current = root.querySelector('.sheet.req'), next = fresh.querySelector('.sheet.req');
    const body = function (sheet) {
      const copy = sheet.cloneNode(true);
      copy.querySelectorAll('.sign,.recv,.es-edit-note,.pagefoot').forEach(function (node) { node.remove(); });
      return copy.innerHTML;
    };
    // If the preparation read found newer quantities/metadata, refresh only the
    // document preview. Otherwise keep its sheet, table and scroll position intact.
    if (!current || !next || body(current) !== body(next)) { root.innerHTML = fresh.innerHTML; return; }
    ['.sign', '.recv'].forEach(function (selector) {
      const before = current.querySelector(selector), after = next.querySelector(selector);
      if (before && after && before.innerHTML !== after.innerHTML) { before.className = after.className; before.innerHTML = after.innerHTML; }
    });
    const oldNote = current.querySelector('.es-edit-note'), note = next.querySelector('.es-edit-note');
    if (oldNote && !note) oldNote.remove();
    else if (!oldNote && note) current.insertBefore(note, current.querySelector('.pagefoot'));
    else if (oldNote && note) oldNote.textContent = note.textContent;
  }
  return { reqSheet: reqSheet, updateSignatures: updateSignatures, pickSheet: pickSheet, print: print, pagesOf: pagesOf, fitText: fitText, OFFICIAL: OFFICIAL, stamp: stamp,
           loadTemplates: loadTemplates, slipMargins: slipMargins, slipStamp: slipStamp };
})();

App.view('print', {
  title: 'พิมพ์ใบเบิก',
  render: async function (el, params) {
    el.innerHTML = '<div class="page-h row noprint"><div><h1>ใบเบิกวัสดุ</h1><p>ตรวจตัวอย่างก่อนพิมพ์ · บันทึกเป็น PDF ได้จากหน้าต่างพิมพ์</p></div><span class="spacer"></span>' +
      '<button class="btn" onclick="history.back()">กลับ</button><button class="btn primary lg" id="pr">' + ICON('print') + 'พิมพ์ / บันทึก PDF</button></div><div class="print-preview" id="pv"><div class="skel"></div></div>';
    let html = '', margin = App.S.cfg.print_margin_cm || 2, landscape = false, slip = false, one = null, oneQr = '';
    if (params[0] === 'monthly') {
      const M = App.S.forms.monthlyPrint;
      if (!M || !M.rep) { location.replace('#/monthly'); return; }
      U.$('.page-h h1').textContent = 'รายงานวัสดุคงเหลือ ' + M.rep.label;
      html = Monthly.sheetHtml(M.rep, M.showVal, M.info || {});
      margin = 1.5; landscape = !!M.showVal;
    } else if (params[0] === 'count') {
      const C = App.S.forms.countPrint;
      if (!C || !C.items) { location.replace('#/yearend'); return; }
      U.$('.page-h h1').textContent = 'ใบตรวจนับวัสดุคงเหลือ ปีงบ ' + C.fy;
      html = YearEnd.countSheet(C);
      margin = 1.5;
    } else if (params[0] === 'batch') {
      const B = App.S.forms.batchPrint;
      if (!B || !B.rows || !B.rows.length) {
        el.innerHTML = '<h1>พิมพ์ใบเตรียมของ</h1><div class="notice warn"><div><b>ยังไม่ได้เลือกใบเบิก</b>เลือกจากหน้า คิวจ่ายวัสดุ แล้วกด "พิมพ์ใบเตรียมของ"</div></div><a class="btn" href="#/queue">ไปคิวจ่ายวัสดุ</a>';
        return;
      }
      U.$('.page-h h1').textContent = B.mode === 'pick' ? 'ใบจัดเตรียมวัสดุ (รวม)' : 'ใบเบิก ' + B.rows.length + ' ใบ';
      if (B.mode === 'pick') html = PrintDoc.pickSheet(B.rows);
      else {
        await PrintDoc.loadTemplates();
        const qrs = await Promise.all(B.rows.map(function (r) { return U.qrSvg(U.reqLink(r.req_id)); }));
        html = B.rows.map(function (r, i) { return PrintDoc.reqSheet(r, qrs[i]); }).join('');
        slip = true;
      }
    } else {
      const both = await Promise.all([API.call('getRequest', { req_id: params[0] }), PrintDoc.loadTemplates()]);
      const r = both[0];
      oneQr = await U.qrSvg(U.reqLink(r.req_id));
      html = PrintDoc.reqSheet(r, oneQr);
      slip = true; one = r;
    }
    if (slip && ReqTextEdit.canEdit()) {
      const b = document.createElement('a');
      b.className = 'btn'; b.id = 'rt-edit'; b.href = '#/reqtext' + (one ? '/' + encodeURIComponent(one.req_id) : '');
      b.innerHTML = ICON('edit') + 'ตั้งค่าใบเบิก';
      U.$('#pr').parentNode.insertBefore(b, U.$('#pr'));
    }
    const pv = U.$('#pv');
    pv.innerHTML = html;
    const fit = function () {
      const sheets = U.$$('.sheet', pv); if (!sheets.length) return;
      const w = pv.clientWidth - 44, full = sheets[0].offsetWidth;
      const s = Math.min(1, w / full);
      let h = 0;
      sheets.forEach(function (sh) {
        sh.style.transform = s < 1 ? 'scale(' + s + ')' : '';
        sh.style.transformOrigin = 'top left';
        sh.style.marginBottom = s < 1 ? (-(sh.offsetHeight * (1 - s)) + 16) + 'px' : '';
        h += sh.offsetHeight * s + 16;
      });
      pv.style.height = s < 1 ? (h + 28) + 'px' : '';
    };
    fit();
    window.addEventListener('resize', fit);
    // ใบเบิก: ขอบตามระเบียบงานสารบรรณ · ข้อความซ้ายล่างทุกหน้า · เลขหน้าเมื่อมีมากกว่า 1 หน้า (พิมพ์ใบเดียว)
    const margins = slip ? PrintDoc.slipMargins() : [margin, margin, margin, margin];
    // นับหน้าหลังโหลดฟอนต์เสร็จ (ฟอนต์สำรองกว้างกว่า ทำให้นับเกิน)
    const count = function () {
      const sheets = U.$$('.sheet', pv);
      PrintDoc.fitText(pv);
      const n = sheets.length === 1 ? PrintDoc.pagesOf(sheets[0], margins, landscape) : 1;
      const pg = sheets.length === 1 ? U.$('.pgno', sheets[0]) : null;
      if (pg) pg.textContent = n > 1 ? 'ทั้งหมด ' + n + ' หน้า' : '';
      return n;
    };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(count); else count();
    if (one) await ESign.printButton(one, U.$('#pr').parentNode, function (fresh) {
      if (!el.isConnected) return;
      // Compatibility with the previous backend until its deployment is updated.
      if (!fresh) { App.render(); return; }
      one = fresh; PrintDoc.updateSignatures(pv, one, oneQr); fit(); count();
    });
    U.$('#pr').onclick = function () {
      const n = count();
      // พิมพ์จากหน้าตัวอย่างที่ปรับขนาดตัวอักษรแล้ว (ตัดการย่อขนาดหน้าจอออก)
      const clone = pv.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll('.sheet'), function (sh) { sh.style.transform = ''; sh.style.marginBottom = ''; });
      PrintDoc.print(clone.innerHTML, margin, landscape, { margins: margins, pages: n, stamp: slip ? PrintDoc.slipStamp(one) : '' });
    };
  }
});


