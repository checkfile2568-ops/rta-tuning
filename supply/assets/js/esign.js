/* Electronic signatures: transient canvases and PIN only; never stored in browser storage. */
'use strict';
const ESign = (function () {
  const labels = { REQ: 'ผู้ขอเบิก', APPR: 'ผู้อนุมัติจ่ายวัสดุ', ISS: 'เจ้าหน้าที่พัสดุ', RECV: 'ผู้รับวัสดุ' };
  function enabled() { return App.S.cfg.req_sign_mode === 'ESIGN' && !!App.S.cfg.esign_version; }
  function validPng(png) { return typeof png === 'string' && png.length <= 40000 && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(png); }
  function normalize(source) {
    const c = document.createElement('canvas');
    const scale = Math.min(1, 1200 / source.width, 400 / source.height);
    c.width = Math.max(1, Math.round(source.width * scale)); c.height = Math.max(1, Math.round(source.height * scale));
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(source, 0, 0, c.width, c.height);
    const im = g.getImageData(0, 0, c.width, c.height), p = im.data;
    let left = c.width, top = c.height, right = -1, bottom = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const k = (y * c.width + x) * 4;
      if (p[k] > 240 && p[k + 1] > 240 && p[k + 2] > 240) p[k + 3] = 0;
      if (p[k + 3] > 30) { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y); }
    }
    if (right < left || bottom < top) throw new Error('กรุณาเซ็นหรือเลือกภาพที่มีลายเซ็น');
    g.putImageData(im, 0, 0);
    const w = right - left + 1, h = bottom - top + 1;
    for (const target of [600, 500, 400, 300, 240]) {
      const out = document.createElement('canvas'); out.width = target; out.height = Math.round(target / 3);
      const ratio = Math.min((out.width - 12) / w, (out.height - 12) / h);
      out.getContext('2d').drawImage(c, left, top, w, h, (out.width - w * ratio) / 2, (out.height - h * ratio) / 2, w * ratio, h * ratio);
      const png = out.toDataURL('image/png'); if (validPng(png)) return png;
    }
    throw new Error('ภาพมีรายละเอียดมากเกินไป กรุณาครอบเฉพาะลายเซ็นแล้วนำเข้าอีกครั้ง');
  }
  async function readImage(file) {
    if (!file || !/^image\/(png|jpeg)$/.test(file.type) || file.size > 8 * 1024 * 1024) throw new Error('เลือกภาพ PNG หรือ JPG ขนาดไม่เกิน 8 MB');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image(); image.src = url; await image.decode();
      if (image.width * image.height > 16000000) throw new Error('ภาพใหญ่เกินไป กรุณาย่อภาพก่อนนำเข้า');
      return normalize(image);
    } finally { URL.revokeObjectURL(url); }
  }
  function choose(opt) {
    opt = opt || {};
    return new Promise(function (resolve) {
      const wrap = document.createElement('div'); wrap.className = 'modal-wrap esign-wrap';
      let png = opt.manage ? (opt.saved || '') : '', method = opt.manage || opt.receiver ? 'DRAW' : (App.S.cfg.req_sign_method || 'SAVED'), importing = false;
      wrap.innerHTML = '<section class="modal esign-modal" role="dialog" aria-modal="true" aria-labelledby="es-title"><h3 id="es-title">' + U.esc(opt.title || 'ลายเซ็นอิเล็กทรอนิกส์') + '</h3><form class="modal-body" autocomplete="off">' +
        (opt.manage && opt.dept ? '<label class="field"><span>ชื่อผู้ลงนาม</span><input class="input" name="signer_name" maxlength="100" value="' + U.esc(opt.signer_name || '') + '"></label><label class="field"><span>ตำแหน่ง</span><input class="input" name="signer_position" maxlength="150" value="' + U.esc(opt.signer_position || '') + '"></label>' : '<p>' + U.esc(opt.signer_name || '') + (opt.signer_position ? '<br><small>' + U.esc(opt.signer_position) + '</small>' : '') + '</p>') +
        '<div class="seg es-tabs">' + (!opt.manage && !opt.receiver ? '<button type="button" data-method="SAVED">ใช้ลายเซ็นที่บันทึกไว้</button>' : '') + '<button type="button" data-method="DRAW">เซ็นบนจอ / นำเข้าภาพ</button></div>' +
        '<div data-saved><div class="es-preview">' + (validPng(opt.saved) ? '<img src="' + opt.saved + '" alt="ลายเซ็นที่บันทึกไว้">' : '<p>ยังไม่มีลายเซ็นที่บันทึกไว้<br>เลือกเซ็นบนจอหรือนำเข้าภาพได้</p>') + '</div>' +
        '<label class="field"><span>ยืนยัน PIN ทุกครั้งที่ใช้ลายเซ็นที่บันทึกไว้</span><input class="input" type="password" name="pin" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" autocomplete="off"></label></div>' +
        '<div data-draw><canvas class="es-canvas" width="600" height="200" aria-label="กระดานเซ็นลายเซ็น"></canvas><div class="es-preview" data-import hidden></div>' +
        '<div class="row es-tools"><button type="button" class="btn" data-clear>ล้างกระดาน</button><label class="btn es-file">นำเข้าภาพลายเซ็น<input type="file" accept="image/png,image/jpeg" aria-label="นำเข้าภาพลายเซ็น"></label>' +
        (opt.manage ? '<button type="button" class="btn danger" data-delete>ลบลายเซ็นที่บันทึกไว้</button>' : '') + '</div><p class="small muted">ใช้นิ้ว ปากกา หรือเมาส์ · รองรับ PNG/JPG · ระบบย่อภาพให้อัตโนมัติ</p></div>' +
        '<p class="modal-err" role="alert"></p><div class="modal-actions"><button type="button" class="btn ghost" data-cancel>' + (opt.manage ? 'ยกเลิก' : 'ข้าม ลงนามบนกระดาษ') + '</button><button class="btn primary" type="submit">' + (opt.manage ? 'บันทึก' : 'ยืนยันลงนาม') + '</button></div></form></section>';
      const previous = document.activeElement; document.body.appendChild(wrap);
      const $ = function (q) { return wrap.querySelector(q); }, canvas = $('canvas'), g = canvas.getContext('2d');
      g.strokeStyle = '#10294b'; g.fillStyle = '#10294b'; g.lineWidth = 2.5; g.lineCap = 'round'; g.lineJoin = 'round';
      let drawing = false, changed = false, writing = false, uncertain = false;
      function finish(value) { $('input[name=pin]').value = ''; wrap.remove(); document.removeEventListener('keydown', keys); if (previous && previous.isConnected) previous.focus(); resolve(value); }
      function keys(e) {
        if (e.key === 'Escape' && !writing) finish(null);
        if (e.key === 'Tab') {
          const all = Array.from(wrap.querySelectorAll('button,input')).filter(function (x) { return !x.disabled && x.getClientRects().length; });
          const first = all[0], last = all[all.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      document.addEventListener('keydown', keys);
      function show() {
        $('[data-saved]').hidden = method !== 'SAVED'; $('[data-draw]').hidden = method === 'SAVED';
        wrap.querySelectorAll('[data-method]').forEach(function (b) { b.classList.toggle('on', b.dataset.method === method); });
      }
      function preview() { const box = $('[data-import]'); box.hidden = !png; box.innerHTML = validPng(png) ? '<img src="' + png + '" alt="ภาพลายเซ็นที่เลือก">' : ''; }
      function point(e) { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) * canvas.width / b.width, (e.clientY - b.top) * canvas.height / b.height]; }
      canvas.onpointerdown = function (e) { if (writing || uncertain) return; e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = true; changed = true; png = ''; preview(); const p = point(e); g.beginPath(); g.arc(p[0], p[1], 1.25, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(p[0], p[1]); };
      canvas.onpointermove = function (e) { if (!drawing) return; e.preventDefault(); const p = point(e); g.lineTo(p[0], p[1]); g.stroke(); };
      canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = function () { drawing = false; };
      $('[data-clear]').onclick = function () { g.clearRect(0, 0, 600, 200); png = ''; changed = false; preview(); };
      if ($('[data-delete]')) $('[data-delete]').onclick = function () { $('[data-clear]').click(); };
      $('input[type=file]').onchange = async function () {
        importing = true; $('[type=submit]').disabled = true; $('.modal-err').textContent = '';
        try { png = await readImage(this.files[0]); g.clearRect(0, 0, 600, 200); changed = false; preview(); }
        catch (e) { $('.modal-err').textContent = e.message; }
        finally { importing = false; $('[type=submit]').disabled = false; this.value = ''; }
      };
      wrap.querySelectorAll('[data-method]').forEach(function (b) { b.onclick = function () { method = b.dataset.method; show(); }; });
      $('[data-cancel]').onclick = function () { if (!writing) finish(null); };
      $('form').onsubmit = async function (e) {
        e.preventDefault(); if (importing || writing || uncertain) return;
        let data;
        try {
          data = { method: method };
          if (method === 'SAVED') {
            if (!validPng(opt.saved)) throw new Error('ยังไม่มีลายเซ็นที่บันทึกไว้ กรุณาเลือกเซ็นบนจอหรือนำเข้าภาพ');
            if (!/^\d{4}$/.test($('[name=pin]').value)) throw new Error('กรอก PIN 4 หลัก');
            data.pin = $('[name=pin]').value;
          } else {
            data.png = changed ? normalize(canvas) : png;
            if (!opt.manage && !validPng(data.png)) throw new Error('กรุณาเซ็นบนจอหรือนำเข้าภาพ');
          }
          if (opt.manage && opt.dept) { data.signer_name = $('[name=signer_name]').value; data.signer_position = $('[name=signer_position]').value; }
          if (!opt.commit) { finish(data); return; }
          writing = true; drawing = false; wrap.setAttribute('aria-busy', 'true');
          $('input[name=pin]').value = '';
          wrap.querySelectorAll('button,input').forEach(function (x) { x.disabled = true; });
          $('[type=submit]').textContent = 'กำลังบันทึกลายเซ็น…';
          $('.modal-err').textContent = '';
          const result = await opt.commit(data);
          finish(result);
        } catch (error) {
          uncertain = /^(NETWORK|BAD_RESPONSE|NEEDS_REPAIR|SIGN_STALE|SIGNER_CHANGED|SIGN_DISABLED|FORBIDDEN|BAD_STATUS|LOCKED)$/.test(error.code || '');
          $('.modal-err').textContent = /^(NETWORK|BAD_RESPONSE|NEEDS_REPAIR)$/.test(error.code || '') ? 'ยังไม่ทราบผลบันทึก กรุณาปิดแล้วเปิดใบล่าสุดเพื่อตรวจสอบก่อนลงนามซ้ำ' : error.message;
          if (opt.commit) {
            $('input[name=pin]').value = ''; wrap.removeAttribute('aria-busy');
            wrap.querySelectorAll('button,input').forEach(function (x) { x.disabled = uncertain; });
            $('[data-cancel]').disabled = false;
            $('[type=submit]').textContent = 'ยืนยันลงนาม';
          }
        } finally {
          writing = false;
          if (opt.commit && data) delete data.pin;
        }
      };
      preview(); show(); $('[data-cancel]').focus();
    });
  }
  async function prepareSign(reqId, slot) {
    const wrap = document.createElement('div'), previous = document.activeElement;
    wrap.className = 'modal-wrap esign-wrap';
    wrap.innerHTML = '<section class="modal esign-modal" role="dialog" aria-modal="true" aria-labelledby="es-prepare-title"><h3 id="es-prepare-title">ลงนาม · ' + U.esc(labels[slot] || '') + '</h3><div class="modal-body"><p role="status" aria-live="polite">กำลังเตรียมข้อมูลลงนาม…</p><div class="modal-actions"><button type="button" class="btn ghost">ยกเลิก</button></div></div></section>';
    let cancelled = false, closed = false;
    function close() { if (closed) return; closed = true; wrap.remove(); document.removeEventListener('keydown', keys); if (previous && previous.isConnected) previous.focus(); }
    function cancel() { cancelled = true; close(); }
    function keys(e) {
      if (e.key === 'Escape') { e.stopImmediatePropagation(); cancel(); }
      if (e.key === 'Tab') { e.preventDefault(); wrap.querySelector('button').focus(); }
    }
    wrap.querySelector('button').onclick = cancel;
    document.body.appendChild(wrap); document.addEventListener('keydown', keys); wrap.querySelector('button').focus();
    try {
      let value;
      if (App.S.cfg.esign_context_version >= 1) value = await API.call('signContext', { req_id: reqId, slot: slot });
      else {
        const request = await API.call('getRequest', { req_id: reqId });
        if ((request.sign_slots || []).indexOf(slot) < 0) throw new Error('ไม่มีสิทธิ์ลงนามในช่องนี้');
        const saved = slot === 'RECV' ? {} : await API.call('mySignature', { for_request: slot === 'REQ', req_id: reqId });
        value = { request: request, saved: saved };
      }
      return cancelled ? null : value;
    } catch (e) { if (!cancelled) throw e; return null; }
    finally { close(); }
  }
  async function sign(reqId, slot, ready) {
    if (!enabled()) return;
    const context = await prepareSign(reqId, slot);
    if (!context) return;
    const r = context.request;
    if ((r.sign_slots || []).indexOf(slot) < 0) throw new Error('ไม่มีสิทธิ์ลงนามในช่องนี้');
    const saved = context.saved || {};
    if (ready) ready(r);
    const deptRequest = slot === 'REQ' && (!String(r.requester_position || '').trim() || String(r.requester_position).trim() === '-');
    const displayName = slot === 'RECV' ? r.receiver_name : slot === 'REQ' ? (deptRequest ? r.signer_name || saved.signer_name : r.requester_name) : slot === 'APPR' ? r.approved_by_name : r.issuer_name;
    const displayPosition = slot === 'REQ' ? (deptRequest ? r.signer_position || saved.signer_position : r.requester_position) : slot === 'APPR' ? r.approved_position : saved.signer_position;
    return choose({ title: 'ลงนาม · ' + labels[slot], saved: saved.sig_png, receiver: slot === 'RECV',
      signer_name: displayName, signer_position: slot === 'RECV' ? '' : displayPosition,
      commit: async function (choice) {
        const payload = Object.assign({ req_id: reqId, slot: slot, expected_hash: r.sign_content_hash, return_request: true }, choice);
        try {
          const result = await API.write('requestSign', payload);
          U.toast(result.preview_warning || 'บันทึกลายเซ็นพร้อมวันเวลาแล้ว', result.preview_warning ? 'warn' : 'ok'); return result;
        } finally { delete payload.pin; delete choice.pin; }
      } });
  }
  async function afterAction(reqId, slot) {
    if (!enabled()) return;
    try { await sign(reqId, slot); } catch (e) { U.toast('บันทึกงานหลักแล้ว · ยังไม่ได้ลงนาม: ' + e.message, 'warn', 7000); }
  }
  async function editDept(dept) {
    const rows = await API.call('signerList'), d = rows.find(function (x) { return x.dept_id === dept.dept_id; }) || dept;
    const v = await choose({ manage: true, dept: true, title: 'ผู้ลงนาม · ' + (d.name || ''), saved: d.sig_png, signer_name: d.signer_name, signer_position: d.signer_position });
    if (!v) return;
    await API.write('signerSave', { dept_id: d.dept_id, signer_name: v.signer_name, signer_position: v.signer_position, png: v.png });
    U.toast('บันทึกผู้ลงนามและลายเซ็นส่วนงานแล้ว', 'ok'); return true;
  }
  async function profile(container) {
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = '<h3>ลายเซ็นของฉัน</h3><p class="small muted">ใช้กับบัญชีบุคคลและช่องผู้อนุมัติ/เจ้าหน้าที่พัสดุ · ยืนยัน PIN ทุกครั้งที่นำไปลงนาม</p><button class="btn" type="button">เซ็น / นำเข้าภาพ / ลบลายเซ็น</button>';
    container.insertBefore(card, container.querySelector('#lo'));
    card.querySelector('button').onclick = async function () {
      try {
        const old = await API.call('mySignature');
        const v = await choose({ manage: true, title: 'ลายเซ็นของฉัน', saved: old.sig_png, signer_name: old.signer_name, signer_position: old.signer_position });
        if (!v) return; await API.write('mySignatureSave', { png: v.png }); U.toast('บันทึกลายเซ็นของฉันแล้ว', 'ok');
      } catch (e) { U.toast(e.message, 'err'); }
    };
  }
  function settings(box) {
    box.innerHTML = '<form class="card" id="es-settings"><h3>รูปแบบการลงนาม</h3><label class="field"><span>รูปแบบใบเบิก</span><select class="input" name="mode"><option value="PAPER">กระดาษ — พิมพ์แล้วเซ็นมือ</option><option value="ESIGN">อิเล็กทรอนิกส์ — ลงนามในระบบ</option></select></label><label class="field"><span>วิธีลงนามเริ่มต้น</span><select class="input" name="method"><option value="SAVED">ใช้ลายเซ็นที่บันทึกไว้ (ยืนยัน PIN ทุกครั้ง)</option><option value="DRAW">เซ็นบนจอทุกครั้ง / นำเข้าภาพ</option></select></label><p class="small muted">ทั้งสองแบบพิมพ์หรือบันทึก PDF ได้ · หากยังไม่มีลายเซ็น ให้ข้ามแล้วเซ็นบนกระดาษ</p><button class="btn primary">บันทึกการลงนาม</button></form>';
    const f = box.querySelector('form'); f.elements.mode.value = App.S.cfg.req_sign_mode || 'PAPER'; f.elements.method.value = App.S.cfg.req_sign_method || 'SAVED';
    f.onsubmit = async function (e) {
      e.preventDefault(); const button = f.querySelector('button'); button.disabled = true;
      try { const out = await API.write('reqSignModeSave', { mode: f.elements.mode.value, method: f.elements.method.value }); Object.assign(App.S.cfg, out); U.toast('บันทึกการลงนามแล้ว', 'ok'); }
      catch (er) { U.toast(er.message, 'err'); } finally { button.disabled = false; }
    };
  }
  async function printButton(r, parent, update) {
    if (!enabled() || !r.sign_slots || !r.sign_slots.length) return;
    const button = document.createElement('button'); button.type = 'button'; button.className = 'btn'; button.textContent = 'ลายเซ็นอิเล็กทรอนิกส์ (e-Signature)'; parent.appendChild(button);
    button.onclick = async function () {
      button.disabled = true;
      try {
        let slot = r.sign_slots[0];
        if (r.sign_slots.length > 1) {
          const selected = await U.modal({ title: 'เลือกช่องลงนาม', ok: 'ดำเนินการ', html: '<label class="field"><span>ลงนามในช่อง</span><select name="slot" class="input">' + r.sign_slots.map(function (s) { return '<option value="' + s + '">' + labels[s] + (r.signs[s] ? ' (ลงนามใหม่)' : '') + '</option>'; }).join('') + '</select></label>' });
          if (!selected) return; slot = selected.slot;
        }
        const result = await sign(r.req_id, slot, function (fresh) { r = fresh; update(fresh); });
        if (result) { if (result.request) { r = result.request; update(r); } else update(null); }
      } catch (e) { U.toast(e.message, 'err', 6000); } finally { button.disabled = false; }
    };
  }
  return { enabled: enabled, validPng: validPng, choose: choose, normalize: normalize, sign: sign, afterAction: afterAction, editDept: editDept, profile: profile, settings: settings, printButton: printButton };
})();
