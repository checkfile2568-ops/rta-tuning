/* 1.19.1 · Original PIN loading, subtle route progress, authenticated home prefetch and counters. */
'use strict';
const Smooth = (function () {
  let warm = null, stopMetrics = function () {}, metricRoot = null;
  let assetWarm = false, currentRoute = null, loginTimer = null, loginPhase = 0;
  function prepareAssets() {
    if (assetWarm) return;
    assetWarm = true;
    const connection = navigator.connection;
    if (connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || ''))) return;
    const prepare = function () {
      if (document.querySelector('link[data-home-prefetch]')) return;
      const link = document.createElement('link');
      link.rel = 'prefetch'; link.as = 'script'; link.href = 'assets/vendor/chart.umd.js';
      link.setAttribute('data-home-prefetch', ''); document.head.appendChild(link);
    };
    if (window.requestIdleCallback) window.requestIdleCallback(prepare, { timeout: 2000 });
    else setTimeout(prepare, 1200);
  }
  function loginLoading(phase, ok) {
    clearTimeout(loginTimer);
    const seq = ++loginPhase;
    const panel = document.getElementById('login-wait');
    if (!panel) return;
    panel.hidden = !phase;
    if (!phase) return;
    const text = panel.querySelector('#login-wait-phase'), hint = panel.querySelector('#login-wait-hint');
    text.textContent = phase; text.classList.toggle('is-ok', !!ok); hint.textContent = 'กรุณารอสักครู่';
    if (ok) { const mark = document.createElement('span'); mark.className = 'pin-ok-mark'; mark.setAttribute('aria-hidden', 'true'); text.prepend(mark); }
    loginTimer = setTimeout(function () { if (seq === loginPhase && panel.isConnected && !panel.hidden) hint.textContent = 'กำลังรอการตอบกลับจากเซิร์ฟเวอร์…'; }, 8000);
  }
  function context() { return [API.token(), API.scope(), API.epoch()].join('|'); }
  function prepareHome(me) {
    warm = null;
    if (!me || me.needDept || me.needPosition) return;
    const role = me.user.role;
    const action = role === 'ADMIN' ? 'dashboard' : /^(OFFICER|SUPPLY_HEAD)$/.test(role) ? 'queue' : 'myRequests';
    const data = action === 'dashboard' ? { dept_id: 'ALL' } : action === 'myRequests' ? { limit: 5 } : {};
    const entry = { action: action, data: JSON.stringify(data), context: context(), at: Date.now(), revision: API.readRevision ? API.readRevision() : 0 };
    // Rejections are consumed here: a failed warm request must never cause an unhandled rejection.
    entry.result = API.call(action, data).then(function (value) { return { value: value }; }, function (error) { return { error: error }; });
    warm = entry;
  }
  function homeRead(action, data) {
    data = data || {};
    const entry = warm;
    warm = null;
    if (!entry || entry.action !== action || entry.data !== JSON.stringify(data) || entry.context !== context() || Date.now() - entry.at > 30000) return API.call(action, data);
    return entry.result.then(function (r) {
      if (r.error) throw r.error;
      if (API.remember && entry.context === context() && entry.revision === API.readRevision()) API.remember(action, data, r.value);
      return r.value;
    });
  }

  /* ---------- 1.23.0 โหลดเมนูที่ใช้บ่อยไว้ล่วงหน้า ----------
   * เริ่มหลังหน้าปัจจุบันแสดงครบ · ครั้งละไม่เกิน 2 คำสั่ง · เฉพาะเมนูที่บทบาทนั้นเปิดได้ · เก็บในหน่วยความจำของแท็บเท่านั้น
   * พลาดได้: เมนูนั้นจะโหลดเองตามปกติ · ไม่โหลดคำขออนุมัติ ลายเซ็น PDF กระทบยอด หรือประวัติการใช้งานล่วงหน้า */
  const WARM_LIMIT = 2, WARM_GAP = 60000;
  let warmed = {}, warmTimer = null;
  function menuPlan() {
    const S = App.S, role = S.user.role, dash = S.forms.dash || {}, archive = S.forms.approvedArchive || {};
    const officer = role === 'OFFICER' || role === 'SUPPLY_HEAD', admin = role === 'ADMIN';
    const plan = officer ? [['queue'], ['issuedList']] : [];
    plan.push(['dashboard', { dept_id: dash.dept || S.user.dept_id || 'ALL', fy: dash.fy || U.fy() }]);
    if (!officer && !admin) return plan.concat([['myRequests', { limit: 100 }]]);
    if (admin) plan.push(['accounts'], ['masters'], ['getConfig']);
    else plan.push(['masters'], ['receipts', { limit: 10 }], ['reorderList']);
    if (S.cfg.approved_archive_version >= 1) plan.push(['approvedArchiveList', { ym: archive.ym || U.ymd().slice(0, 7), dept_id: archive.dept || 'ALL' }]);
    plan.push(['monthlyList', undefined, function (list) {
      const ym = Monthly.pick(list, (S.forms.monthly || {}).ym);
      return ym ? ['monthlyGet', { ym: ym }] : null;
    }]);
    if (admin) plan.push(['listBackups']);
    return plan;
  }
  function warmMenus(route) {
    if (!API.peek || !API.read || !App.S.user || document.hidden) return;
    const connection = navigator.connection;
    if (connection && (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || ''))) return;
    const owner = API.readContext();
    // หน้าเดิมที่รีเฟรชตัวเองทุกนาทีไม่นับเป็นการเปิดเมนู จึงไม่โหลดซ้ำ
    if (warmed.owner === owner && (warmed.route === route || Date.now() - warmed.at < WARM_GAP)) return;
    warmed = { owner: owner, route: route, at: Date.now() };
    clearTimeout(warmTimer);
    warmTimer = setTimeout(function () {
      if (!App.S.user || owner !== API.readContext()) return;
      const plan = menuPlan();
      let stopped = false;
      const worker = async function () {
        while (plan.length && !stopped && owner === API.readContext()) {
          const item = plan.shift();
          try {
            const hit = API.peek(item[0], item[1]);
            const value = hit ? hit.data : await API.read(item[0], item[1]);
            const next = item[2] && item[2](value);
            if (next) plan.unshift(next);
          } catch (e) { if (/^(NETWORK|SESSION_|FORBIDDEN|PIN_CHANGE)/.test(e.code || '')) stopped = true; }
        }
      };
      for (let i = 0; i < WARM_LIMIT; i++) worker();
    }, 300);
  }
  function metrics(root) {
    if (root && root === metricRoot) return;   // หน้านี้เริ่มนับตัวเลขไปแล้วตอนแสดงข้อมูลที่จำไว้
    stopMetrics(); metricRoot = root || null;
    if (!root) return;
    const seen = new WeakSet(), active = new Map(), pending = new Map();
    const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    let observer;
    function finish(el, item) {
      item.face.textContent = item.final;
      if (active.has(el)) cancelAnimationFrame(active.get(el));
      active.delete(el);
    }
    function animate(el, item) {
      pending.delete(el);
      if (media.matches || !window.requestAnimationFrame) { finish(el, item); return; }
      let start;
      const fmt = new Intl.NumberFormat('th-TH', { minimumFractionDigits: item.decimals, maximumFractionDigits: item.decimals });
      const tick = function (now) {
        if (!root.isConnected || !el.isConnected) { active.delete(el); return; }
        if (media.matches) { finish(el, item); return; }
        if (start === undefined) start = now;
        const progress = Math.min(1, (now - start) / 1800);
        const value = item.value * (1 - Math.pow(1 - progress, 3));
        item.face.textContent = fmt.format(item.decimals ? value : Math.floor(value));
        if (progress < 1) active.set(el, requestAnimationFrame(tick)); else finish(el, item);
      };
      active.set(el, requestAnimationFrame(tick));
    }
    if (window.IntersectionObserver) observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { if (entry.isIntersecting && pending.has(entry.target)) { observer.unobserve(entry.target); animate(entry.target, pending.get(entry.target)); } });
    }, { threshold: 0.25 });
    function scan() {
      root.querySelectorAll('.kpi > b, .task-count, .btn-count').forEach(function (el) {
        if (seen.has(el)) return;
        const final = el.textContent.trim();
        if (!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(final)) return;
        const value = Number(final.replace(/,/g, ''));
        if (!Number.isFinite(value)) return;
        seen.add(el);
        const face = document.createElement('span'), exact = document.createElement('span');
        face.className = 'metric-face'; face.setAttribute('aria-hidden', 'true'); face.textContent = final;
        exact.className = 'sr-only metric-exact'; exact.textContent = final;
        el.textContent = ''; el.appendChild(face); el.appendChild(exact); el.classList.add('metric-3d');
        const item = { face: face, final: final, value: value, decimals: (final.split('.')[1] || '').length };
        if (!value || media.matches) return;
        face.textContent = item.decimals ? '0.' + '0'.repeat(item.decimals) : '0';
        if (observer) { pending.set(el, item); observer.observe(el); } else animate(el, item);
      });
    }
    const mutation = window.MutationObserver ? new MutationObserver(function (records) {
      // Counter text changes happen each frame; scan only when actual elements are added.
      if (records.some(function (record) { return Array.from(record.addedNodes).some(function (node) { return node.nodeType === 1; }); })) scan();
    }) : null;
    scan();
    if (mutation) mutation.observe(root, { childList: true, subtree: true });
    function reduced() {
      if (!media.matches) return;
      pending.forEach(function (item, el) { finish(el, item); }); pending.clear();
      root.querySelectorAll('.metric-3d').forEach(function (el) { const exact = el.querySelector('.metric-exact'); if (exact) finish(el, { face: el.querySelector('.metric-face'), final: exact.textContent }); });
    }
    if (media.addEventListener) media.addEventListener('change', reduced);
    stopMetrics = function () {
      if (mutation) mutation.disconnect(); if (observer) observer.disconnect();
      active.forEach(function (id) { cancelAnimationFrame(id); }); active.clear(); pending.clear();
      if (media.removeEventListener) media.removeEventListener('change', reduced);
    };
  }
  function routeLoading(el) {
    if (!el) return function () {};
    if (currentRoute) currentRoute.cancel();
    let bar = document.getElementById('route-progress');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'route-progress'; bar.className = 'route-progress'; bar.hidden = true;
      bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
      bar.innerHTML = '<span class="sr-only">กำลังโหลดข้อมูล</span><i aria-hidden="true"></i>';
      el.parentNode.insertBefore(bar, el);
    }
    let timer;
    const owner = { cancel: function () {
      clearTimeout(timer); bar.hidden = true; el.removeAttribute('aria-busy');
      if (currentRoute === owner) currentRoute = null;
    } };
    currentRoute = owner; el.setAttribute('aria-busy', 'true');
    timer = setTimeout(function () { if (currentRoute === owner && el.isConnected) bar.hidden = false; }, 180);
    return function () { if (currentRoute === owner) owner.cancel(); };
  }
  return { warmMenus: warmMenus, prepareAssets: prepareAssets, prepareHome: prepareHome, homeRead: homeRead, metrics: metrics, routeLoading: routeLoading, loginLoading: loginLoading };
})();
