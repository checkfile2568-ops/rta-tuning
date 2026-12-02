/* 1.19.0 · Original PIN loading, gold menu borders, authenticated home prefetch and counters. */
'use strict';
const Smooth = (function () {
  let warm = null, stopMetrics = function () {};
  let assetWarm = false, currentRoute = null, loginTimer = null, loginPhase = 0;
  const traces = new WeakMap();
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
  function traceMenu(el) {
    if (!el) return function () {};
    if (traces.has(el)) traces.get(el)();
    const style = window.getComputedStyle ? window.getComputedStyle(el) : null;
    const oldPosition = el.style.position;
    const positioned = !style || style.position === 'static';
    if (positioned) el.style.position = 'relative';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'gold-trace-line'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', '2'); rect.setAttribute('y', '2'); rect.setAttribute('pathLength', '100');
    const size = function () {
      const box = el.getBoundingClientRect ? el.getBoundingClientRect() : {};
      rect.setAttribute('width', Math.max(0, (el.offsetWidth || box.width || 200) - 4));
      rect.setAttribute('height', Math.max(0, (el.offsetHeight || box.height || 80) - 4));
      const radius = style ? parseFloat(style.borderTopLeftRadius) : 12;
      rect.setAttribute('rx', Math.max(0, (Number.isFinite(radius) ? radius : 12) - 2));
    };
    svg.appendChild(rect); el.appendChild(svg); el.classList.add('gold-trace'); size();
    const resize = window.ResizeObserver ? new window.ResizeObserver(size) : null;
    if (resize) resize.observe(el);
    const stop = function () {
      if (traces.get(el) !== stop) return;
      if (resize) resize.disconnect(); svg.remove(); el.classList.remove('gold-trace');
      if (positioned && el.style.position === 'relative') el.style.position = oldPosition || '';
      traces.delete(el);
    };
    traces.set(el, stop); return stop;
  }
  // Immediate feedback on the menu/button that was actually activated, including keyboard clicks.
  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target && event.target.closest ? event.target.closest('a[href^="#/"], .seg button, button[data-act="usermenu"], a[data-act="more"]') : null;
    if (!link) return;
    const stop = traceMenu(link); setTimeout(stop, 850);
  }, true);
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
    const entry = { action: action, data: JSON.stringify(data), context: context(), at: Date.now() };
    // Rejections are consumed here: a failed warm request must never cause an unhandled rejection.
    entry.result = API.call(action, data).then(function (value) { return { value: value }; }, function (error) { return { error: error }; });
    warm = entry;
  }
  function homeRead(action, data) {
    data = data || {};
    const entry = warm;
    warm = null;
    if (!entry || entry.action !== action || entry.data !== JSON.stringify(data) || entry.context !== context() || Date.now() - entry.at > 30000) return API.call(action, data);
    return entry.result.then(function (r) { if (r.error) throw r.error; return r.value; });
  }
  function metrics(root) {
    stopMetrics();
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
  function routeLoading(el, route) {
    if (!el) return function () {};
    if (currentRoute) currentRoute.cancel();
    const stops = [], started = Date.now(); let frame = null, observer, timer;
    const owner = { cancel: function () {
      clearTimeout(timer); if (observer) observer.disconnect(); stops.splice(0).forEach(function (stop) { stop(); });
      el.removeAttribute('aria-busy'); if (currentRoute === owner) currentRoute = null;
    } };
    currentRoute = owner;
    el.setAttribute('aria-busy', 'true');
    if (typeof route === 'string' && /^[a-z0-9-]+$/i.test(route)) {
      document.querySelectorAll('#nav a[data-nav="' + route + '"], .bnav a[href="#/' + route + '"]').forEach(function (link) { stops.push(traceMenu(link)); });
    }
    const attach = function () {
      if (currentRoute !== owner || (frame && el.contains(frame))) return;
      const box = el.querySelector('.bento-welcome, .card, .tablewrap');
      if (box) { frame = box; stops.push(traceMenu(box)); }
    };
    attach();
    if (window.MutationObserver) { observer = new MutationObserver(attach); observer.observe(el, { childList: true, subtree: true }); }
    return function () {
      if (currentRoute !== owner) return;
      attach(); if (observer) observer.disconnect(); el.removeAttribute('aria-busy');
      // Keep one brief circuit visible without delaying the screen or waiting for an animation.
      timer = setTimeout(owner.cancel, Math.max(0, 850 - (Date.now() - started)));
    };
  }
  return { prepareAssets: prepareAssets, prepareHome: prepareHome, homeRead: homeRead, metrics: metrics, traceMenu: traceMenu, routeLoading: routeLoading, loginLoading: loginLoading };
})();
