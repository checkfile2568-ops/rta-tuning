/* ระบบบริหารวัสดุสำนักงาน · reqtext-edit.js (1.15.0) — หน้าแก้ข้อความใบเบิก
 * เปิดจากปุ่ม "แก้ข้อความใบเบิก" ในหน้าตัวอย่างใบเบิก (เจ้าหน้าที่พัสดุ หัวหน้าเจ้าหน้าที่พัสดุ ผู้ดูแลระบบ)
 * และการ์ดในหน้าตั้งค่าระบบ (ผู้ดูแลระบบ) · ซ้ายแก้ข้อความ ขวาใบเบิกจำลอง A4 เปลี่ยนตามทันที */
'use strict';
const ReqTextEdit = (function () {
  const ROLES = ['OFFICER', 'SUPPLY_HEAD', 'ADMIN'];
  function canEdit() { return !!(App.S.user && ROLES.indexOf(App.S.user.role) >= 0); }
  /** ใบเบิกตัวอย่าง: kind = person | dept · state = wait | approved | issued */
  function sample(kind, state) {
    const now = new Date(), t = function (h) { const d = new Date(now); d.setHours(h, 15, 0, 0); return d.toISOString(); };
    const issued = state === 'issued', ok = state !== 'wait';
    const it = function (name, unit, q) { return { name: name, unit_name: unit, qty_req: q, qty_approved: ok ? q : null, qty_issued: issued ? q : null, qty_returned: 0 }; };
    return {
      req_id: 'SAMPLE', req_no: 'บก ' + (App.S.me && App.S.me.fy || '') + '/0099', dept_name: 'ส่วนช่วยพิจารณาคดี',
      requester_name: kind === 'dept' ? 'ส่วนช่วยพิจารณาคดี' : 'นางสาวตัวอย่าง ใจดี', requester_position: kind === 'dept' ? '' : 'เจ้าพนักงานธุรการปฏิบัติงาน',
      purpose: '', created_at: t(9), items: [it('กระดาษ A4 80 แกรม', 'รีม', 5), it('ปากกาลูกลื่นสีน้ำเงิน', 'ด้าม', 12), it('เทปใส ขนาด 3/4 นิ้ว', 'ม้วน', 3)],
      approval_valid: ok, approved_by_name: ok ? 'หัวหน้าเจ้าหน้าที่พัสดุ (ตัวอย่าง)' : '', approved_position: ok ? 'หัวหน้าเจ้าหน้าที่พัสดุ' : '', approved_at: ok ? t(10) : '',
      issuer_name: issued ? 'เจ้าหน้าที่พัสดุ (ตัวอย่าง)' : '', issued_at: issued ? t(14) : '', receiver_name: issued ? 'นางสาวตัวอย่าง ใจดี' : '', edit_count: 0
    };
  }
  return { canEdit: canEdit, sample: sample, ROLES: ROLES };
})();

App.view('reqtext', {
  title: 'ข้อความใบเบิก', roles: ReqTextEdit.ROLES,
  render: async function (el, params) {
    el.innerHTML = '<div class="skel"></div>';
    await App.refreshMe();                       // ข้อความล่าสุด (กันบันทึกทับของคนอื่น)
    const saved = (App.S.cfg.req_print_text || {});
    const baseAt = saved.at || '';
    let real = null;
    if (params[0]) { try { real = await API.call('getRequest', { req_id: decodeURIComponent(params[0]) }); } catch (e) { real = null; } }
    const st = { src: real ? 'real' : 'sample', kind: 'person', state: 'issued', tab: 'edit', last: null };
    const vals = ReqText.texts(saved.t || {});
    const groups = [];
    ReqText.DEFS.forEach(function (d) { if (groups.indexOf(d.g) < 0) groups.push(d.g); });
    const fieldHtml = function (d) {
      const v = U.esc(vals[d.k]);
      const inp = d.multi ? '<textarea class="input" rows="3" name="' + d.k + '" maxlength="' + d.max + '">' + v + '</textarea>'
        : '<input class="input" name="' + d.k + '" maxlength="' + d.max + '" value="' + v + '">';
      return '<div class="field rt-f" data-k="' + d.k + '"><span class="rt-lab">' + U.esc(d.label) + '<button type="button" class="rt-reset" data-reset="' + d.k + '" hidden>คืนค่าเดิม</button></span>' + inp +
        (d.hint ? '<small class="muted">' + U.esc(d.hint) + '</small>' : '') + '<small class="rt-err" hidden></small></div>';
    };
    const who = saved.at ? '<p class="small muted" id="rt-who">แก้ล่าสุด ' + U.thDateTime(saved.at) + (saved.by_name ? ' โดย ' + U.esc(saved.by_name) : '') + '</p>' : '<p class="small muted" id="rt-who">ยังใช้ข้อความเริ่มต้นของระบบ</p>';
    el.innerHTML = '<div class="page-h row"><div><h1>ข้อความใบเบิก</h1><p>แก้ได้เฉพาะถ้อยคำ · ตารางและรูปแบบหน้าคงเดิม · ใช้กับใบเบิกทุกใบ รวมถึงใบเก่าที่พิมพ์ซ้ำ</p></div><span class="spacer"></span>' +
      '<button class="btn" id="rt-back">กลับ</button></div>' +
      '<div class="seg rt-tabs"><button type="button" data-tab="edit" class="on">แก้ไข</button><button type="button" data-tab="pv">ตัวอย่าง</button></div>' +
      '<div class="rt-wrap" data-tab="edit"><form class="card rt-form" id="rt-f" autocomplete="off">' +
      '<div class="rt-chips"><span class="small muted">แทรกช่องเติม:</span>' + ReqText.FIELDS.map(function (f) { return '<button type="button" class="chip sm" data-ins="' + U.esc(f[0]) + '" title="' + U.esc(f[1]) + '">' + U.esc(f[0]) + '</button>'; }).join('') + '</div>' +
      '<p class="small muted rt-tip">แตะช่องข้อความที่จะแก้ แล้วแตะชื่อช่องเติมด้านบน (เลื่อนซ้าย-ขวาได้) · ตัวหนาให้ครอบด้วย **ข้อความ**</p>' +
      groups.map(function (g) { return '<h3>' + U.esc(g) + '</h3>' + ReqText.DEFS.filter(function (d) { return d.g === g; }).map(fieldHtml).join(''); }).join('') +
      '<div class="notice info"><div><b>ตารางรายการคงตามแบบเดิม</b>หัวคอลัมน์ ความกว้าง จำนวนแถว ตำแหน่งช่องลงนาม ชื่อผู้ลงนาม และตำแหน่งใต้ชื่อ มาจากข้อมูลในระบบ แก้ในหน้านี้ไม่ได้</div></div>' +
      '</form><div class="rt-pv"><div class="rt-pvbar">' +
      (real ? '<div class="seg" id="rt-src"><button type="button" data-src="real" class="on">ใบ ' + U.esc(real.req_no) + '</button><button type="button" data-src="sample">ใบตัวอย่าง</button></div>' : '') +
      '<div class="seg" id="rt-kind"><button type="button" data-kind="person" class="on">บัญชีบุคคล</button><button type="button" data-kind="dept">บัญชีส่วนงาน</button></div>' +
      '<div class="seg" id="rt-state"><button type="button" data-state="wait">ก่อนอนุมัติ</button><button type="button" data-state="approved">อนุมัติแล้ว</button><button type="button" data-state="issued" class="on">ส่งมอบแล้ว</button></div>' +
      '</div><div class="print-preview rt-sheet" id="rt-pv"></div></div></div>' +
      '<div class="rt-actions">' + who + '<span class="spacer"></span><button type="button" class="btn" id="rt-def">คืนค่าเริ่มต้นทั้งหมด</button><button type="button" class="btn primary lg" id="rt-save">' + ICON('check') + 'บันทึกข้อความ</button></div>';

    const form = U.$('#rt-f'), pv = U.$('#rt-pv');
    const current = function () { const o = {}; ReqText.DEFS.forEach(function (d) { o[d.k] = form.elements[d.k].value; }); return o; };
    const savedDiff = JSON.stringify(ReqText.diff(ReqText.texts(saved.t || {})));
    const dirty = function () { return JSON.stringify(ReqText.diff(current())) !== savedDiff; };
    const fit = function () {
      const sh = pv.querySelector('.sheet'); if (!sh) return;
      sh.style.transform = ''; sh.style.marginBottom = '';
      const s = Math.min(1, (pv.clientWidth - 24) / sh.offsetWidth);
      sh.style.transformOrigin = 'top left';
      sh.style.transform = s < 1 ? 'scale(' + s + ')' : '';
      sh.style.marginBottom = s < 1 ? (-(sh.offsetHeight * (1 - s))) + 'px' : '';
    };
    const draw = async function () {
      const v = current(), errs = ReqText.validate(v);
      U.$$('.rt-f', form).forEach(function (f) {
        const k = f.dataset.k, e = errs.filter(function (x) { return x.k === k; }), box = U.$('.rt-err', f);
        box.hidden = !e.length; box.textContent = e.map(function (x) { return x.msg; }).join(' · ');
        f.classList.toggle('bad', !!e.length);
        U.$('[data-reset]', f).hidden = v[k] === ReqText.BY[k].def;
      });
      const r = st.src === 'real' && real ? real : ReqTextEdit.sample(st.kind, st.state);
      const qr = await U.qrSvg(U.reqLink(r.req_id === 'SAMPLE' ? 'SAMPLE' : r.req_id));
      pv.innerHTML = PrintDoc.reqSheet(r, qr, ReqText.diff(v));
      PrintDoc.fitText(pv); fit();
      U.$('#rt-kind').style.display = U.$('#rt-state').style.display = st.src === 'real' ? 'none' : '';
      U.$('#rt-save').disabled = !!errs.length;
    };
    let tm = null;
    form.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(draw, 150); });
    form.addEventListener('focusin', function (e) { if (e.target.matches('input,textarea')) st.last = e.target; });
    form.addEventListener('click', function (e) {
      const ins = e.target.closest('[data-ins]');
      if (ins) {
        const t = st.last; if (!t) { U.toast('แตะช่องข้อความที่ต้องการก่อน แล้วจึงแตะช่องเติม', 'info'); return; }
        const tok = '{{' + ins.dataset.ins + '}}', a = t.selectionStart, b = t.selectionEnd;
        t.value = t.value.slice(0, a) + tok + t.value.slice(b);
        t.focus(); t.selectionStart = t.selectionEnd = a + tok.length; draw();
        return;
      }
      const rs = e.target.closest('[data-reset]');
      if (rs) { form.elements[rs.dataset.reset].value = ReqText.BY[rs.dataset.reset].def; draw(); }
    });
    form.onsubmit = function (e) { e.preventDefault(); };
    const segs = function (id, key) {
      const g = U.$(id); if (!g) return;
      g.onclick = function (e) {
        const b = e.target.closest('button'); if (!b) return;
        st[key] = b.dataset[key];
        U.$$('button', g).forEach(function (x) { x.classList.toggle('on', x === b); });
        draw();
      };
    };
    segs('#rt-src', 'src'); segs('#rt-kind', 'kind'); segs('#rt-state', 'state');
    U.$('.rt-tabs').onclick = function (e) {
      const b = e.target.closest('button'); if (!b) return;
      U.$$('.rt-tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
      U.$('.rt-wrap').dataset.tab = b.dataset.tab; if (b.dataset.tab === 'pv') fit();
    };
    U.$('#rt-def').onclick = async function () {
      if (!(await U.confirm('คืนค่าเริ่มต้นทั้งหมด', 'ข้อความทุกช่องจะกลับเป็นแบบเริ่มต้นของระบบ (มีผลเมื่อกด "บันทึกข้อความ")', 'คืนค่า'))) return;
      ReqText.DEFS.forEach(function (d) { form.elements[d.k].value = d.def; }); draw();
    };
    U.$('#rt-back').onclick = async function () {
      if (dirty() && !(await U.confirm('ยังไม่ได้บันทึก', 'ออกจากหน้านี้โดยไม่บันทึกข้อความที่แก้ไว้หรือไม่', 'ออก'))) return;
      if (history.length > 1) history.back(); else location.hash = '#/home';
    };
    U.$('#rt-save').onclick = async function () {
      const v = current();
      if (ReqText.validate(v).length) { U.toast('ยังมีช่องที่ต้องแก้ (ตัวแดง)', 'err'); return; }
      if (!dirty()) { U.toast('ไม่มีการเปลี่ยนแปลง', 'info'); return; }
      this.classList.add('busy');
      try {
        const x = await API.write('reqTextSave', { texts: ReqText.diff(v), expect_at: baseAt });
        App.S.cfg.req_print_text = x.req_print_text;
        U.toast('บันทึกแล้ว — ใบเบิกทุกใบใช้ข้อความใหม่', 'ok');
        App.render();
      } catch (er) { U.toast(er.message, 'err', 7000); }
      this.classList.remove('busy');
    };
    window.addEventListener('resize', fit);
    draw();
  }
});
