/* ระบบบริหารวัสดุสำนักงาน · yearend.js — ปิดปีงบประมาณ (1.14.0)
 *  หน้าเดียวรวมขั้นตอนปิดปีงบ: ใบเบิกค้าง → ปิดรับคำขอชั่วคราว → กระทบยอด → สำรองข้อมูล → รายงาน/สรุปปี → ตรวจนับโดยคณะกรรมการ
 *  + รายการวัสดุคงเหลือ ณ วันนี้ และใบตรวจนับ (A4 TH Sarabun 17 pt) · ใช้ API เดิมทั้งหมด ไม่เพิ่มคำสั่งฝั่งเซิร์ฟเวอร์
 *  เห็นได้: ผู้ดูแลระบบ หัวหน้าเจ้าหน้าที่พัสดุ และเจ้าหน้าที่พัสดุ · ปิด/เปิดรับคำขอได้ทั้ง 3 บทบาท (API requestsPause) */
'use strict';
const YearEnd = (function () {
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  /** ปีงบ พ.ศ. → ช่วงวันที่ (ค.ศ.) */
  function range(fy) {
    const y = fy - 543;
    return { start: new Date(y - 1, 9, 1), end: new Date(y, 8, 30, 23, 59, 59), endYm: y + '-09', label: '1 ตุลาคม ' + (fy - 1) + ' – 30 กันยายน ' + fy };
  }
  function daysLeft(fy) { return Math.ceil((range(fy).end - new Date()) / 86400000); }
  /** ใบตรวจนับ (A4 แนวตั้ง) — ยอดตามบัญชี / นับได้ / ผลต่าง / หมายเหตุ · ลงนามคณะกรรมการ 3 คน */
  function countSheet(P) {
    const groups = [];
    P.items.forEach(function (x) {
      let g = groups[groups.length - 1];
      if (!g || g.cat !== x.cat_name) { g = { cat: x.cat_name, rows: [] }; groups.push(g); }
      g.rows.push(x);
    });
    let no = 0;
    const rows = groups.map(function (g) {
      return '<tr class="grp"><td colspan="7"><b>' + U.esc(g.cat || 'ไม่ระบุหมวด') + '</b></td></tr>' + g.rows.map(function (x) {
        no++;
        return '<tr><td class="c">' + no + '</td><td class="item">' + U.thWrap(x.name) + (x.code ? ' <span class="code">' + U.esc(x.code) + '</span>' : '') + '</td><td class="c nw">' + U.esc(x.unit_name) + '</td>' +
          '<td class="r nw">' + U.n(x.qty) + '</td><td></td><td></td><td></td></tr>';
      }).join('');
    }).join('');
    const sign = function (t) { return '<div>ลงชื่อ..................................................<br>(..................................................)<small>' + t + '</small></div>'; };
    return '<div class="sheet mr ye-count" style="--m:1.5cm">' +
      '<img class="mr-seal" src="assets/img/court-seal.webp" alt="ตราศาลจังหวัดลพบุรี"><h1>ใบตรวจนับวัสดุคงเหลือ ประจำปีงบประมาณ ' + P.fy + '</h1>' +
      '<p class="org">' + U.esc(P.org || 'ศาลจังหวัดลพบุรี') + ' · งวด ' + U.esc(range(P.fy).label) + '</p>' +
      '<div class="meta"><span>' + U.esc(P.source) + '</span><span>วันที่ตรวจนับ ...../...../.....</span></div>' +
      '<table><thead><tr><th style="width:5%">ที่</th><th>รายการ <small class="code-h">(รหัส)</small></th><th style="width:8%"><span class="nw">หน่วย</span></th>' +
      '<th style="width:11%"><span class="nw">ตามบัญชี</span></th><th style="width:12%"><span class="nw">นับได้จริง</span></th><th style="width:9%"><span class="nw">ผลต่าง</span></th><th style="width:15%"><span class="nw">หมายเหตุ</span><br><small>ชำรุด/เสื่อม/สูญ</small></th></tr></thead>' +
      '<tbody>' + (rows || '<tr><td colspan="7" class="c">ไม่มีวัสดุ</td></tr>') + '</tbody></table>' +
      '<p class="ye-note">คณะกรรมการตรวจสอบพัสดุตรวจนับแล้ว ผลเป็นไปตามรายการข้างต้น</p>' +
      '<div class="sign">' + sign('ประธานกรรมการ') + sign('กรรมการ') + sign('กรรมการ') + '</div>' +
      '<div class="foot"><span>พิมพ์จาก' + U.esc(U.APP_NAME) + ' ' + U.thDateTime(new Date()) + '</span><span>' + U.n(no) + ' รายการ</span></div></div>';
  }
  return { range: range, daysLeft: daysLeft, countSheet: countSheet, MONTHS: MONTHS };
})();

App.view('yearend', {
  title: 'ปิดปีงบประมาณ', roles: ['ADMIN', 'SUPPLY_HEAD', 'OFFICER'],
  render: async function (el) {
    const S = App.S;
    const admin = S.user.role === 'ADMIN';
    const fyNow = U.fy();
    const F = S.forms.yearend = S.forms.yearend || { fy: fyNow, q: '', cat: '', f: 'all' };
    const R = YearEnd.range(F.fy);
    const left = YearEnd.daysLeft(F.fy);
    el.classList.add('bento-surface');
    el.innerHTML = '<div class="page-h row"><div><h1>ปิดปีงบประมาณ</h1><p>ทำตามลำดับ 1 → 6 · สถานะแต่ละขั้นตรวจจากข้อมูลจริงให้อัตโนมัติ</p></div><span class="spacer"></span>' +
      '<div class="seg" id="ye-fy">' + [fyNow, fyNow - 1].map(function (y) { return '<button data-fy="' + y + '" class="' + (F.fy === y ? 'on' : '') + '">ปีงบ ' + y + (y === fyNow ? ' (ปัจจุบัน)' : '') + '</button>'; }).join('') + '</div></div>' +
      '<section class="ye-hero"><div class="ye-hero-copy"><span class="bento-eyebrow">ปีงบประมาณ ' + F.fy + ' · ' + U.esc(R.label) + '</span>' +
      '<h2>' + (left > 0 ? 'เหลืออีก <b>' + U.n(left) + '</b> วัน ถึงสิ้นปีงบ' : 'สิ้นปีงบประมาณแล้ว') + '</h2>' +
      '<p>' + (left > 60 ? 'ยังไม่ถึงช่วงปิดปี — ใช้หน้านี้ตรวจความพร้อมได้ตลอด และเริ่มเตรียมจริงในเดือนกันยายน' :
        left > 0 ? 'เข้าช่วงเตรียมปิดปี — เคลียร์ใบเบิกค้าง ตรวจยอด และสำรองข้อมูลก่อน 30 ก.ย.' :
        'คณะกรรมการตรวจสอบพัสดุเริ่มตรวจวันทำการแรกของเดือนตุลาคม และรายงานผลภายใน 30 วันทำการ') + '</p></div>' +
      '<div class="ye-ring" id="ye-ring" aria-label="ความพร้อม"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" class="trk"/><circle cx="60" cy="60" r="50" class="val" id="ye-arc"/></svg><div><b id="ye-done">–</b><span>ขั้นที่พร้อม</span></div></div></section>' +
      '<ol class="ye-steps" id="ye-steps">' + [1, 2, 3, 4, 5, 6].map(function (i) { return '<li class="ye-step" id="ye-s' + i + '"><div class="skel"></div></li>'; }).join('') + '</ol>' +
      '<section class="card ye-stock-card"><div class="row"><div><h2 style="margin:0">วัสดุคงเหลือ ณ วันนี้</h2><p class="small muted" style="margin:2px 0 0" id="ye-asof"></p></div><span class="spacer"></span>' +
      '<button class="btn" id="ye-xl">' + ICON('download') + 'Excel</button><button class="btn primary" id="ye-pr">' + ICON('print') + 'พิมพ์ใบตรวจนับ</button></div>' +
      '<div class="kpis tint bento-metrics ye-kpis" id="ye-k"><div class="skel"></div></div>' +
      '<div class="ye-tools"><div class="search" style="margin:0">' + ICON('search') + '<input id="ye-q" type="search" placeholder="ค้นหาชื่อหรือรหัสวัสดุ" value="' + U.esc(F.q) + '"></div>' +
      '<div class="seg" id="ye-f">' + [['all', 'ทั้งหมด'], ['has', 'มียอด'], ['low', 'ใกล้หมด'], ['out', 'หมด']].map(function (x) { return '<button data-f="' + x[0] + '" class="' + (F.f === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="chips ye-cats" id="ye-cats"></div><div id="ye-list"><div class="skel"></div></div></section>';

    U.$('#ye-fy').onclick = function (e) { const b = e.target.closest('[data-fy]'); if (b) { F.fy = Number(b.dataset.fy); App.render(); } };

    /* ---------- ขั้นตอน ---------- */
    const done = {};
    const step = function (i, o) {
      const li = U.$('#ye-s' + i); if (!li) return;
      li.className = 'ye-step ' + (o.state || '');
      li.innerHTML = '<span class="ye-no">' + (o.state === 'ok' ? ICON('check') : i) + '</span><div class="ye-body"><div class="ye-head"><h3>' + o.title + '</h3>' +
        (o.chip ? '<span class="badge ' + (o.state === 'ok' ? 'ok' : o.state === 'warn' ? 'low' : o.state === 'err' ? 'out' : 'gray nodot') + '">' + o.chip + '</span>' : '') +
        (o.optional ? '<span class="ye-opt">ไม่บังคับ</span>' : '') + '</div><p>' + o.desc + '</p>' + (o.extra || '') +
        (o.acts ? '<div class="ye-acts">' + o.acts + '</div>' : '') + '</div>';
      if (o.bind) o.bind(li);
      if (o.track) done[i] = o.state === 'ok';
      ring();
    };
    const ring = function () {
      const keys = [1, 3, 4, 5];
      const n = keys.filter(function (k) { return done[k]; }).length;
      U.$('#ye-done').textContent = n + '/' + keys.length;
      const c = 2 * Math.PI * 50;
      const arc = U.$('#ye-arc');
      arc.style.strokeDasharray = c; arc.style.strokeDashoffset = c * (1 - n / keys.length);
    };
    ring();

    // 1 ใบเบิกค้าง
    API.call('queue').then(function (q) {
      const by = { PENDING_APPROVAL: 0, PENDING_PREP: 0, READY: 0 };
      q.forEach(function (r) { by[r.status] = (by[r.status] || 0) + 1; });
      const n = q.length;
      step(1, { title: 'เคลียร์ใบเบิกที่ค้าง', track: true, state: n ? 'warn' : 'ok', chip: n ? 'ค้าง ' + n + ' ใบ' : 'ไม่มีใบค้าง',
        desc: n ? 'จ่ายให้เสร็จภายใน 30 ก.ย. หรือยกเลิกใบที่ไม่จ่าย (ระบบคืนยอดจองให้เอง) · รออนุมัติ ' + by.PENDING_APPROVAL + ' · รอจัดเตรียม ' + by.PENDING_PREP + ' · พร้อมรับ ' + by.READY
          : 'ไม่มีใบเบิกรออนุมัติ รอจัดเตรียม หรือรอรับของ',
        extra: n ? '<ul class="ye-mini">' + q.slice(0, 5).map(function (r) { return '<li><b>' + U.esc(r.req_no) + '</b> ' + U.esc(r.dept_name || '') + ' <span class="muted">· ' + U.esc(r.status_th || r.status) + ' · ' + U.n(r.age_days) + ' วันทำการ</span></li>'; }).join('') + (n > 5 ? '<li class="muted">และอีก ' + (n - 5) + ' ใบ</li>' : '') + '</ul>' : '',
        acts: '<a class="btn" href="#/queue">' + ICON('truck') + 'ไปคิวจ่ายวัสดุ</a>' });
    }).catch(function (e) { step(1, { title: 'เคลียร์ใบเบิกที่ค้าง', state: 'err', chip: 'โหลดไม่ได้', desc: U.esc(e.message) }); });

    // 2 ปิดรับคำขอชั่วคราว
    const paused = !!S.cfg.requests_paused;
    step(2, { title: 'ปิดรับคำขอชั่วคราว', optional: true, state: paused ? 'warn' : '', chip: paused ? 'ปิดรับคำขออยู่' : 'เปิดรับตามปกติ',
      desc: paused ? 'ผู้ขอเบิกยื่นคำขอใหม่ไม่ได้ขณะนี้ — <b>เมื่อตรวจนับเสร็จ อย่าลืมเปิดรับคำขอปีใหม่</b>' :
        'ใช้ในวันท้าย ๆ ของเดือนกันยายน หรือระหว่างตรวจนับ เพื่อไม่ให้มีใบเบิกใหม่เข้ามาระหว่างสรุปยอด',
      acts: '<button class="btn ' + (paused ? 'primary' : '') + '" id="ye-pause">' + (paused ? ICON('check') + 'เปิดรับคำขอตามปกติ' : ICON('clock') + 'ปิดรับคำขอชั่วคราว') + '</button>',
      bind: function (li) {
        const b = li.querySelector('#ye-pause'); if (!b) return;
        b.onclick = async function () {
          const to = !paused;
          if (!(await U.confirm(to ? 'ปิดรับคำขอชั่วคราว' : 'เปิดรับคำขอ', to ? 'ผู้ขอเบิกจะยื่นคำขอใหม่ไม่ได้จนกว่าจะเปิดอีกครั้ง · ใบที่ยื่นไว้แล้วยังดำเนินการต่อได้' : 'ผู้ขอเบิกยื่นคำขอได้ตามปกติ', 'ยืนยัน', to))) return;
          try {
            try { await API.write('requestsPause', { paused: to }); }
            catch (x) { if (x.code === 'UNKNOWN_ACTION' && admin) await API.write('saveConfig', { values: { requests_paused: to } }); else throw x; }   // API รุ่นก่อน 1.10.0
            U.toast(to ? 'ปิดรับคำขอชั่วคราวแล้ว' : 'เปิดรับคำขอแล้ว', 'ok'); await App.refreshMe(); App.render();
          } catch (er) { U.toast(er.message, 'err', 6000); }
        };
      } });

    // 3 กระทบยอด
    const recon = function () {
      step(3, { title: 'ตรวจยอดให้ตรง (กระทบยอด)', track: true, state: '', chip: 'กำลังตรวจ…', desc: 'เทียบยอดคงเหลือ ยอดจอง มูลค่า และล็อต FIFO กับบัญชีคุมวัสดุ' });
      API.call('reconcile').then(function (r) {
        const bad = r.diffs.length + r.duplicates.length + r.repairs.length;
        step(3, { title: 'ตรวจยอดให้ตรง (กระทบยอด)', track: true, state: bad ? 'err' : 'ok', chip: bad ? 'พบ ' + bad + ' รายการต้องตรวจ' : 'ตรงกันทั้งหมด',
          desc: bad ? 'เปิดหน้ากระทบยอดเพื่อดูรายการและแก้ไขก่อนปิดปี' : 'ตรวจ ' + U.n(r.materials) + ' วัสดุ · บัญชีคุม ' + U.n(r.ledger_rows) + ' แถว · ' + U.thDateTime(r.checked_at),
          acts: '<button class="btn" id="ye-rc">' + ICON('refresh') + 'ตรวจอีกครั้ง</button><a class="btn ghost" href="#/reconcile">' + ICON('scale') + 'ดูรายละเอียด</a>',
          bind: function (li) { li.querySelector('#ye-rc').onclick = recon; } });
      }).catch(function (e) { step(3, { title: 'ตรวจยอดให้ตรง (กระทบยอด)', track: true, state: 'err', chip: 'ตรวจไม่ได้', desc: U.esc(e.message) }); });
    };
    recon();

    // 4 สำรองข้อมูล
    const backup = function () {
      if (!admin) {
        step(4, { title: 'สำรองข้อมูล', track: false, state: '', chip: 'ผู้ดูแลระบบ', desc: 'ผู้ดูแลระบบกด "สำรองตอนนี้" หลังปิดยอดวันที่ 30 ก.ย. · ระบบสำรองอัตโนมัติทุกวันอาทิตย์อยู่แล้ว' });
        done[4] = true; ring(); return;
      }
      API.call('listBackups').then(function (list) {
        const last = list[0];
        const fresh = last && (Date.now() - new Date(last.at).getTime()) < 3 * 86400000;
        step(4, { title: 'สำรองข้อมูล', track: true, state: fresh ? 'ok' : 'warn', chip: last ? 'ล่าสุด ' + U.thShort(last.at) : 'ยังไม่เคยสำรอง',
          desc: 'สำรองหลังปิดยอดวันที่ 30 ก.ย. เก็บไว้เป็นหลักฐาน · ระบบสำรองอัตโนมัติทุกวันอาทิตย์' + (last ? ' · ' + U.esc(last.name) : ''),
          acts: '<button class="btn" id="ye-bk">' + ICON('db') + 'สำรองตอนนี้</button><a class="btn ghost" href="#/backup">ดูสำเนาทั้งหมด</a>',
          bind: function (li) {
            li.querySelector('#ye-bk').onclick = async function () {
              this.disabled = true; this.textContent = 'กำลังสำรอง…';
              try { await API.call('backupNow'); U.toast('สำรองข้อมูลแล้ว', 'ok'); backup(); } catch (er) { U.toast(er.message, 'err', 6000); backup(); }
            };
          } });
      }).catch(function (e) { step(4, { title: 'สำรองข้อมูล', track: true, state: 'err', chip: 'โหลดไม่ได้', desc: U.esc(e.message) }); });
    };
    backup();

    // 5 รายงาน/สรุปปี + 6 ตรวจนับ (ใช้รายการเดือน)
    let mlist = { months: [] };
    const sept = R.endYm;
    API.call('monthlyList').then(function (l) {
      mlist = l;
      const m = l.months.find(function (x) { return x.ym === sept; });
      const st = m ? m.status : null;
      step(5, { title: 'รายงานคงเหลือ ณ 30 ก.ย. และสรุปทั้งปี', track: true,
        state: st === 'CONFIRMED' ? 'ok' : st === 'DRAFT' ? 'warn' : '',
        chip: st === 'CONFIRMED' ? 'ยืนยันรายงาน ก.ย. แล้ว' : st === 'DRAFT' ? 'รายงาน ก.ย. เป็นร่าง' : (left > 0 ? 'ทำได้หลัง 30 ก.ย.' : 'ยังไม่จัดทำ'),
        desc: 'รายงานประจำเดือนกันยายน = ยอดคงเหลือสิ้นปีงบ (เจ้าหน้าที่พัสดุยืนยัน) · Excel สรุปการเบิกทั้งปีแยกวัสดุและส่วนงาน',
        acts: (m ? '<a class="btn" href="#/monthly/' + sept + '">' + ICON('doc') + 'รายงานเดือน ก.ย. ' + F.fy + '</a>' : '<a class="btn" href="#/monthly">' + ICON('doc') + 'รายงานประจำเดือน</a>') +
          '<button class="btn ghost" id="ye-sum">' + ICON('download') + 'Excel สรุปเบิกทั้งปี</button>',
        bind: function (li) {
          li.querySelector('#ye-sum').onclick = async function () {
            try {
              const d = await API.call('dashboard', { dept_id: 'ALL', fy: F.fy });
              const per = {};
              d.history.forEach(function (h) { const k = h.dept_name || '-'; per[k] = (per[k] || 0) + 1; });
              U.exportXlsx('สรุปการเบิกวัสดุ ปีงบ ' + F.fy, [
                { name: 'สรุปต่อวัสดุ', head: ['วัสดุ', 'รวมที่จ่าย', 'หน่วย', 'จำนวนครั้ง', 'เบิกล่าสุด'], rows: d.summary.map(function (s) { return [s.name, s.qty, s.unit, s.times, s.last ? U.thShort(s.last) : '']; }), widths: [40, 12, 10, 12, 16] },
                { name: 'รายการ', head: ['วันที่', 'เลขที่ใบเบิก', 'ส่วนงาน', 'ผู้เบิก', 'วัสดุ', 'จำนวน', 'หน่วย', 'คืน'], rows: d.history.map(function (h) { return [U.thShort(h.ts), h.req_no, h.dept_name, h.requester, h.name, h.qty, h.unit, h.returned || 0]; }) },
                { name: 'ภาพรวม', head: ['รายการ', 'ค่า'], rows: [['ปีงบประมาณ', F.fy], ['จำนวนใบเบิก', d.kpi.req_count], ['รายการที่จ่าย', d.kpi.lines_issued], ['มูลค่าเบิกจ่าย (บาท)', d.kpi.value_issued || 0], ['มูลค่าคงคลัง ณ วันส่งออก (บาท)', d.kpi.inventory_value || 0]] }
              ]);
            } catch (er) { U.toast(er.message, 'err', 6000); }
          };
        } });
    }).catch(function (e) { step(5, { title: 'รายงานคงเหลือ ณ 30 ก.ย. และสรุปทั้งปี', track: true, state: 'err', chip: 'โหลดไม่ได้', desc: U.esc(e.message) }); });

    step(6, { title: 'คณะกรรมการตรวจนับ (เริ่มวันทำการแรกของ ต.ค.)', state: '',
      desc: 'คณะกรรมการ (ไม่ใช่เจ้าหน้าที่พัสดุ) ตรวจการรับ–จ่ายทั้งปีและนับวัสดุคงเหลือ ณ 30 ก.ย. ด้วยใบตรวจนับ แล้วรายงานผลภายใน 30 วันทำการ · ถ้านับไม่ตรง ให้บันทึกที่ "ตรวจนับ/ปรับยอด" พร้อมเหตุผล "ผลตรวจนับ ณ 30 ก.ย."',
      acts: '<button class="btn primary" id="ye-pr2">' + ICON('print') + 'พิมพ์ใบตรวจนับ</button>' + (!admin ? '<a class="btn ghost" href="#/count">' + ICON('clip') + 'ตรวจนับ/ปรับยอด</a>' : ''),
      bind: function (li) { li.querySelector('#ye-pr2').onclick = printCount; } });

    /* ---------- วัสดุคงเหลือ ---------- */
    await Officer.needCatalog();
    const mats = S.catalog.materials.filter(function (m) { return m.active !== false; });
    const catName = function (id) { return (S.cats[id] || {}).name || 'ไม่ระบุหมวด'; };
    const catOrder = function (id) { return (S.cats[id] || {}).order || 999; };
    const total = mats.reduce(function (a, m) { return a + (m.stock_value || 0); }, 0);
    const has = mats.filter(function (m) { return m.balance > 0; }).length;
    const low = mats.filter(function (m) { return m.lvl === 'low'; }).length, out = mats.filter(function (m) { return m.lvl === 'out'; }).length;
    U.$('#ye-asof').textContent = 'ยอดตามบัญชีคุมวัสดุ ณ ' + U.thDateTime(S.catAt || new Date()) + ' · แตะรายการเพื่อดูบัญชีวัสดุรายตัว';
    U.$('#ye-k').innerHTML = Admin.kpi('วัสดุที่ใช้งาน', U.n(mats.length), 'รายการ · มียอด ' + U.n(has)) + Admin.kpi('มูลค่าคงคลังรวม', U.money(total), 'บาท') +
      Admin.kpi('ใกล้หมด', U.n(low), 'ถึงจุดสั่งซื้อ') + Admin.kpi('หมดคลัง', U.n(out), 'รายการ');
    const cats = {};
    mats.forEach(function (m) { const c = cats[m.cat_id] = cats[m.cat_id] || { id: m.cat_id, n: 0, v: 0 }; c.n++; c.v += m.stock_value || 0; });
    const catList = Object.keys(cats).map(function (k) { return cats[k]; }).sort(function (a, b) { return catOrder(a.id) - catOrder(b.id); });
    let shown = [];
    const draw = function () {
      U.$('#ye-cats').innerHTML = '<button class="chip' + (!F.cat ? ' on' : '') + '" data-c="">ทุกหมวด (' + mats.length + ')</button>' +
        catList.map(function (c) { return '<button class="chip' + (F.cat === c.id ? ' on' : '') + '" data-c="' + U.esc(c.id) + '">' + U.esc(catName(c.id)) + ' (' + c.n + ')</button>'; }).join('');
      let rows = mats.slice();
      if (F.cat) rows = rows.filter(function (m) { return m.cat_id === F.cat; });
      if (F.q) rows = rows.filter(function (m) { return U.match(m._s || (m.name + ' ' + m.code), F.q); });
      if (F.f === 'has') rows = rows.filter(function (m) { return m.balance > 0; });
      if (F.f === 'low') rows = rows.filter(function (m) { return m.lvl === 'low'; });
      if (F.f === 'out') rows = rows.filter(function (m) { return m.lvl === 'out'; });
      rows.sort(function (a, b) { return catOrder(a.cat_id) - catOrder(b.cat_id) || String(a.code).localeCompare(String(b.code)); });
      shown = rows;
      const grp = [];
      rows.forEach(function (m) { let g = grp[grp.length - 1]; if (!g || g.id !== m.cat_id) { g = { id: m.cat_id, rows: [], v: 0 }; grp.push(g); } g.rows.push(m); g.v += m.stock_value || 0; });
      U.$('#ye-list').innerHTML = grp.length ? grp.map(function (g) {
        return '<div class="ye-grp"><div class="ye-grp-h"><b>' + U.esc(catName(g.id)) + '</b><span>' + g.rows.length + ' รายการ · ' + U.money(g.v) + ' บาท</span></div><div class="ye-items">' +
          g.rows.map(function (m) {
            const ref = Math.max(m.reorder_point * 3, m.balance, 1);
            const pct = Math.max(m.balance > 0 ? 4 : 0, Math.min(100, Math.round(m.balance / ref * 100)));
            return '<a class="ye-it ' + (m.lvl || 'ok') + '" href="#/mat/' + U.esc(m.mat_id) + '"><div class="ye-it-n"><b>' + U.esc(m.name) + '</b><small>' + U.esc(m.code) + (m.spec ? ' · ' + U.esc(m.spec) : '') + '</small></div>' +
              '<div class="ye-it-q"><b>' + U.n(m.balance) + '</b><small>' + U.esc(m.unit_name) + '</small></div>' +
              '<div class="ye-bar" title="จุดสั่งซื้อ ' + U.n(m.reorder_point) + '"><i style="width:' + pct + '%"></i></div>' +
              '<div class="ye-it-f"><span>' + (m.lvl === 'out' ? 'หมดคลัง' : m.lvl === 'low' ? 'ใกล้หมด · จุดสั่งซื้อ ' + U.n(m.reorder_point) : 'จุดสั่งซื้อ ' + U.n(m.reorder_point)) + (m.reserved ? ' · จอง ' + U.n(m.reserved) : '') + '</span><span>' + U.money(m.stock_value) + ' บาท</span></div></a>';
          }).join('') + '</div></div>';
      }).join('') : '<div class="empty"><p>ไม่พบวัสดุตามเงื่อนไข</p></div>';
    };
    draw();
    U.$('#ye-q').oninput = U.debounce(function () { F.q = this.value; draw(); }, 200);
    U.$('#ye-f').onclick = function (e) { const b = e.target.closest('[data-f]'); if (!b) return; F.f = b.dataset.f; U.$$('#ye-f button').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); };
    U.$('#ye-cats').onclick = function (e) { const b = e.target.closest('[data-c]'); if (b) { F.cat = b.dataset.c; draw(); } };
    U.$('#ye-xl').onclick = function () {
      U.exportXlsx('วัสดุคงเหลือ ' + U.ymd(), [{ name: 'วัสดุคงเหลือ', head: ['หมวด', 'รหัส', 'วัสดุ', 'หน่วย', 'คงเหลือ', 'จอง', 'พร้อมเบิก', 'จุดสั่งซื้อ', 'ต้นทุนเฉลี่ย', 'มูลค่า (บาท)'],
        rows: shown.map(function (m) { return [catName(m.cat_id), m.code, m.name, m.unit_name, m.balance, m.reserved, m.available, m.reorder_point, m.avg_cost, m.stock_value]; }), widths: [18, 10, 38, 8] }]);
    };

    /* ---------- ใบตรวจนับ: หลังสิ้นปีงบและมีรายงาน ก.ย. ใช้ยอด ณ 30 ก.ย. · นอกนั้นใช้ยอดปัจจุบัน ---------- */
    async function printCount() {
      let items, source;
      const m = (mlist.months || []).find(function (x) { return x.ym === sept && x.status !== 'NONE'; });
      if (m && left <= 0) {
        try {
          const rep = await API.call('monthlyGet', { ym: sept });
          items = rep.items.map(function (x) { return { cat_name: x.cat_name, code: x.code, name: x.name, unit_name: x.unit_name, qty: x.close_qty }; });
          source = 'ยอดตามบัญชี ณ 30 กันยายน ' + F.fy + ' (รายงานประจำเดือน' + (rep.status === 'CONFIRMED' ? ' ยืนยันแล้ว' : ' ฉบับร่าง') + ')';
        } catch (er) { U.toast(er.message, 'err', 6000); return; }
      } else {
        items = mats.slice().sort(function (a, b) { return catOrder(a.cat_id) - catOrder(b.cat_id) || String(a.code).localeCompare(String(b.code)); })
          .map(function (x) { return { cat_name: catName(x.cat_id), code: x.code, name: x.name, unit_name: x.unit_name, qty: x.balance }; });
        source = 'ยอดตามบัญชี ณ ' + U.thDateTime(S.catAt || new Date());
      }
      S.forms.countPrint = { fy: F.fy, items: items, source: source, org: mlist.org_name };
      location.hash = '#/print/count';
    }
    U.$('#ye-pr').onclick = printCount;
  }
});
