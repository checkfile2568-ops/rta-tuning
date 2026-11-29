/* ระบบบริหารวัสดุสำนักงาน · util.js — เครื่องมือกลาง: วันที่ พ.ศ., ตัวเลข, escape, toast, modal, โหลดสคริปต์ */
'use strict';
const U = (function () {
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const nf = new Intl.NumberFormat('th-TH');
  const mf = new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function d(v) { if (!v) return null; const x = v instanceof Date ? v : new Date(v); return isNaN(x) ? null : x; }
  const U = {
    esc: function (s) {
      return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    /** 6 พฤศจิกายน 2569 */
    thDate: function (v) { const x = d(v); return x ? x.getDate() + ' ' + MONTHS[x.getMonth()] + ' ' + (x.getFullYear() + 543) : ''; },
    /** 6 พ.ย. 2569 */
    thShort: function (v) { const x = d(v); return x ? x.getDate() + ' ' + MON[x.getMonth()] + ' ' + (x.getFullYear() + 543) : ''; },
    /** 6 พ.ย. 2569 13:49 */
    thDateTime: function (v) {
      const x = d(v);
      return x ? U.thShort(x) + ' ' + ('0' + x.getHours()).slice(-2) + ':' + ('0' + x.getMinutes()).slice(-2) : '';
    },
    ymd: function (v) {
      const x = d(v) || new Date();
      return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
    },
    fy: function (v) { const x = d(v) || new Date(); return x.getFullYear() + 543 + (x.getMonth() >= 9 ? 1 : 0); },
    n: function (v) { return v === null || v === undefined || v === '' ? '—' : nf.format(Number(v)); },
    /** 1.14.0 ชื่อวัสดุในแบบพิมพ์: ไม่ตัดบรรทัดหน้าตัวเลข (เบอร์ 10, A4 80) */
    glueNum: function (t) { return U.esc(t).replace(/ (?=[0-9])/g, '&nbsp;'); },
    /** 1.14.0 ตัดคำไทยในช่องตาราง: แบ่งคำด้วย Intl.Segmenter แล้วรวมคำสั้น (≤ 3 ตัวอักษร) กับคำถัดไป เช่น ลูก+ลื่น สี+แดง
     *  แต่ละกลุ่มไม่ตัดกลางคำ · ตัดบรรทัดได้เฉพาะระหว่างกลุ่ม · ตัวเลขติดคำก่อนหน้า */
    thWrap: function (t) {
      t = String(t == null ? '' : t);
      if (typeof Intl === 'undefined' || !Intl.Segmenter) return U.glueNum(t);
      const thai = function (w) { return /[\u0E00-\u0E7F]/.test(w); };
      const len = function (w) { return w.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').length; };
      let tk = Array.from(new Intl.Segmenter('th', { granularity: 'word' }).segment(t), function (x) { return /^\s+$/.test(x.segment) ? ' ' : x.segment; });
      // รวมคำไทยสั้น (≤ 3 ตัวอักษร) กับคำไทยที่ติดกันถัดไป · วงเล็บเปิดติดคำหลัง · วงเล็บปิด/จุลภาคติดคำก่อน
      for (let i = 0; i < tk.length - 1;) {
        const a = tk[i], b = tk[i + 1];
        if (a !== ' ' && b !== ' ' && ((thai(a) && thai(b) && len(a) <= 3) || /^[(\[]$/.test(a) || /^[)\].,]/.test(b))) { tk.splice(i, 2, a + b); }
        else i++;
      }
      // ตัวเลขหรือวงเล็บหลังช่องว่าง ติดกับคำก่อนหน้า (เบอร์ 10 · ดำ (รุ่น…))
      for (let i = 1; i < tk.length - 1;) {
        if (tk[i] === ' ' && tk[i - 1] !== ' ' && /^[0-9(]/.test(tk[i + 1])) tk.splice(i - 1, 3, tk[i - 1] + '\u00a0' + tk[i + 1]);
        else i++;
      }
      return tk.map(function (w) { return w === ' ' ? ' ' : '<span class="w">' + U.esc(w).replace(/\u00a0/g, '&nbsp;') + '</span>'; }).join('\u200b');
    },
    money: function (v) { return v === null || v === undefined || v === '' ? '—' : mf.format(Number(v)); },
    nameHtml: function (user) {
      user = user || {};
      const words = String(user.name || '').trim().split(/\s+/);
      const first = user.first_name || words.shift() || '';
      const last = user.last_name || (user.first_name ? '' : words.join(' '));
      return '<span class="person-name"><span data-fit-name>' + U.esc(first) + '</span>' +
        (last ? '<span data-fit-name>' + U.esc(last) + '</span>' : '') + '</span>';
    },
    /** ป้ายข้อความไทย: ตัดบรรทัดได้เฉพาะหลัง "/" ช่องว่าง หรือ "ระบบบริหาร|" — ไม่ตัดกลางคำ */
    brk: function (label) {
      const s = String(label || '').replace(/^ระบบบริหาร(?=\S)/, 'ระบบบริหาร\u0001');
      return s.split(/(\/|\s+|\u0001)/).map(function (p) {
        if (p === '/') return '/<wbr>';
        if (p === '\u0001') return '<wbr>';
        if (/^\s+$/.test(p)) return ' ';
        return p ? '<span class="nw">' + U.esc(p) + '</span>' : '';
      }).join('');
    },
    roleHtml: function (label) {
      return '<span class="role-single-line" data-fit-name>' + U.esc(label || '') + '</span>';
    },
    fitNames: function (root) {
      root = root || document;
      const fit = function () {
        U.$$('[data-fit-name]', root).forEach(function (el) {
          el.style.fontSize = '';
          if (!el.clientWidth) return;
          let size = parseFloat(getComputedStyle(el).fontSize);
          while (el.scrollWidth > el.clientWidth + 1 && size > 10) { size -= .5; el.style.fontSize = size + 'px'; }
        });
      };
      if (window.requestAnimationFrame) requestAnimationFrame(fit); else fit();
      if (window.ResizeObserver && root.nodeType === 1) {
        if (U._nameObserver) U._nameObserver.disconnect();
        let width = -1;
        U._nameObserver = new ResizeObserver(function (entries) {
          const next = entries[0].contentRect.width;
          if (next !== width) { width = next; fit(); }
        });
        U._nameObserver.observe(root);
      }
    },
    periodInfo: function (at) {
      const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hourCycle: 'h23' }).format(at || new Date()));
      const period = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
      return { period: period, label: { morning: 'ช่วงเช้า', afternoon: 'ช่วงบ่าย', evening: 'ช่วงกลางคืน' }[period],
        greeting: { morning: 'สวัสดีตอนเช้า', afternoon: 'สวัสดีตอนบ่าย', evening: 'สวัสดีตอนกลางคืน' }[period] };
    },
    greetingHtml: function (at) { const info = U.periodInfo(at); return '<span class="welcome-greeting" data-greeting-period="' + info.period + '">' + info.greeting + '</span>'; },
    periodArt: function (at) {
      const info = U.periodInfo(at);
      return '<div class="period-art period-' + info.period + '" role="img" aria-label="' + info.label + ' เวลา ' + U.hhmm(at) + ' น."><div class="ps-tilt">' +
        '<div class="ps-sky"><span class="ps-stars"><i></i><i></i><i></i><i></i><i></i><i></i></span><span class="ps-shoot"></span><span class="ps-hill h1"></span><span class="ps-hill h2"></span></div>' +
        '<span class="ps-glow"></span><span class="ps-orb"><span class="ps-rays"></span><span class="cr cr1"></span><span class="cr cr2"></span><span class="cr cr3"></span></span>' +
        '<span class="ps-cloud c2"></span><span class="ps-cloud c1"></span><span class="ps-shine"></span>' +
        '<span class="ps-chip" aria-hidden="true">' + info.label + ' <time>' + U.hhmm(at) + '</time></span></div></div>';
    },
    hhmm: function (at) {
      return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at || new Date());
    },
    /** เอียงภาพ 3 มิติตามเมาส์ (เฉพาะอุปกรณ์ที่มีเมาส์ และไม่ได้ตั้งลดการเคลื่อนไหว) */
    bindPeriodTilt: function () {
      if (U._tiltBound || !window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      U._tiltBound = true;
      let raf = 0, last = null;
      const reset = function (art) { if (art) { art.style.setProperty('--rx', '0deg'); art.style.setProperty('--ry', '0deg'); } };
      document.addEventListener('pointermove', function (e) {
        const sec = e.target && e.target.closest ? e.target.closest('.bento-welcome') : null;
        const art = sec ? sec.querySelector('.period-art') : null;
        if (last && last !== art) reset(last);
        last = art;
        if (!art || raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          const r = art.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360)), dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));
          art.style.setProperty('--ry', (dx * 14).toFixed(2) + 'deg'); art.style.setProperty('--rx', (-dy * 10).toFixed(2) + 'deg');
        });
      }, { passive: true });
      document.addEventListener('pointerleave', function () { reset(last); last = null; });
    },
    refreshGreeting: function (root, at) {
      root = root || document; at = at || new Date();
      const info = U.periodInfo(at);
      U.$$('[data-greeting-period]', root).forEach(function (el) {
        el.textContent = info.greeting; el.dataset.greetingPeriod = info.period;
      });
      U.$$('.period-art', root).forEach(function (el) {
        if (!el.classList.contains('period-' + info.period)) { el.outerHTML = U.periodArt(at); return; }
        const t = el.querySelector('.ps-chip time'); if (t) t.textContent = U.hhmm(at);
        el.setAttribute('aria-label', info.label + ' เวลา ' + U.hhmm(at) + ' น.');
      });
    },
    quantityTotals: function (items, key) {
      const units = {};
      (items || []).forEach(function (item) {
        const raw = item[key];
        if (raw === null || raw === undefined || raw === '') return;
        const unit = item.unit_name || 'หน่วย';
        units[unit] = (units[unit] || 0) + Number(raw) - (key === 'qty_issued' ? Number(item.qty_returned || 0) : 0);
      });
      return Object.keys(units).map(function (unit) { return U.n(units[unit]) + ' ' + U.esc(unit); }).join(' · ') || 'ยังไม่จ่าย';
    },
    uuid: function () {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      const b = new Uint8Array(16); crypto.getRandomValues(b);
      b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
      const h = Array.from(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    },
    debounce: function (fn, ms) { let t; return function () { const a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; },
    /** ค้นหาแบบไทย: ตัดช่องว่าง ไม่สนตัวพิมพ์ ทุกคำต้องพบ */
    norm: function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); },
    match: function (hay, q) {
      const H = U.norm(hay);
      return String(q || '').toLowerCase().split(/\s+/).filter(Boolean).every(function (w) { return H.indexOf(w) >= 0; });
    },
    $: function (sel, root) { return (root || document).querySelector(sel); },
    $$: function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); },
    toast: function (msg, kind, ms) {
      let box = U.$('#toasts');
      if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
      const el = document.createElement('div');
      el.className = 'toast ' + (kind || 'info');
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 300); }, ms || 3200);
    },
    /** หน้าต่างยืนยัน/ฟอร์ม — คืน Promise ของค่าในฟอร์ม หรือ null ถ้ายกเลิก */
    modal: function (o) {
      return new Promise(function (resolve) {
        const wrap = document.createElement('div');
        wrap.className = 'modal-wrap';
        wrap.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mdl-t">' +
          '<h3 id="mdl-t">' + U.esc(o.title || '') + '</h3><form class="modal-body">' + (o.html || '') +
          '<div class="modal-actions">' + (o.cancel === false ? '' : '<button type="button" class="btn ghost" data-x>' + U.esc(o.cancel || 'ยกเลิก') + '</button>') +
          '<button type="submit" class="btn ' + (o.danger ? 'danger' : 'primary') + '">' + U.esc(o.ok || 'ตกลง') + '</button></div></form></div>';
        document.body.appendChild(wrap);
        const form = wrap.querySelector('form');
        const done = function (v) { wrap.remove(); document.removeEventListener('keydown', esc); resolve(v); };
        const esc = function (e) { if (e.key === 'Escape') done(null); };
        document.addEventListener('keydown', esc);
        wrap.addEventListener('click', function (e) { if (e.target === wrap || e.target.hasAttribute('data-x')) done(null); });
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const v = {};
          U.$$('[name]', form).forEach(function (f) { if (f.type === 'radio') { if (f.checked) v[f.name] = f.value; } else v[f.name] = f.type === 'checkbox' ? f.checked : f.value; });
          if (o.validate) { const m = o.validate(v, form); if (m) { const er = form.querySelector('.modal-err') || form.insertBefore(document.createElement('p'), form.querySelector('.modal-actions')); er.className = 'modal-err'; er.textContent = m; return; } }
          done(v);
        });
        const first = form.querySelector('input,select,textarea,button[type=submit]');
        if (first) setTimeout(function () { first.focus(); }, 30);
      });
    },
    confirm: function (title, html, okText, danger) { return U.modal({ title: title, html: '<p>' + html + '</p>', ok: okText || 'ยืนยัน', danger: danger }).then(function (v) { return !!v; }); },
    loadScript: function (src) {
      U._ls = U._ls || {};
      if (U._ls[src]) return U._ls[src];
      U._ls[src] = new Promise(function (res, rej) {
        const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { delete U._ls[src]; rej(new Error('โหลดไม่สำเร็จ: ' + src)); };
        document.head.appendChild(s);
      });
      return U._ls[src];
    },
    /** ส่งออก Excel ด้วย SheetJS (สร้างไฟล์ในเบราว์เซอร์) */
    exportXlsx: function (name, sheets) {
      return U.loadScript('assets/vendor/xlsx.full.min.js').then(function () {
        const wb = XLSX.utils.book_new();
        sheets.forEach(function (s) {
          const ws = XLSX.utils.aoa_to_sheet([s.head].concat(s.rows));
          ws['!cols'] = s.head.map(function (h, i) { return { wch: Math.max(8, Math.min(40, String(h).length + 6, s.widths ? s.widths[i] : 99)) }; });
          XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
        });
        XLSX.writeFile(wb, name + '.xlsx');
      });
    },
    badge: function (lvl) {
      return { ok: '<span class="badge ok">พร้อมเบิก</span>', low: '<span class="badge low">ใกล้หมด</span>',
               out: '<span class="badge out">หมด</span>' }[lvl] || '';
    }
  };
  /** ลิงก์เปิดใบเบิก (ใช้ใน QR บนใบเบิก) — เจ้าหน้าที่สแกนแล้วเปิดใบนั้นในคิวจ่าย ผู้ขอสแกนแล้วเห็นสถานะ */
  U.reqLink = function (reqId) { return new URL('./', location.href).href + '#/scan/' + encodeURIComponent(reqId); };
  /** QR เป็น SVG (โหลดไลบรารีเมื่อใช้ครั้งแรก) — ไม่สำเร็จคืนค่าว่าง ใบเบิกยังพิมพ์ได้ */
  U.qrSvg = function (text) {
    return U.loadScript('assets/vendor/qrcode-generator.js?v=1.7.0').then(function () {
      const q = window.qrcode(0, 'M'); q.addData(text); q.make();
      return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    }).catch(function () { return ''; });
  };
  /** ชื่อระบบที่แสดงทุกจุดในหน้าเว็บ — แก้ที่ config.js (APP_NAME) จุดเดียว */
  U.APP_NAME = (window.APP_CONFIG && APP_CONFIG.APP_NAME) || 'ระบบบริหารวัสดุสำนักงาน';
  return U;
})();
