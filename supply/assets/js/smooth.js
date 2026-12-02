/* 1.18.0 · Loading feedback, authenticated home prefetch and visible summary counters. */
'use strict';
const Smooth = (function () {
  let warm = null, stopMetrics = function () {};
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
  function routeLoading(el) {
    if (!el) return function () {};
    const status = document.getElementById('route-status');
    el.setAttribute('aria-busy', 'true');
    const timer = setTimeout(function () { if (el.isConnected && status) status.hidden = false; }, 180);
    return function () { clearTimeout(timer); el.removeAttribute('aria-busy'); if (status) status.hidden = true; };
  }
  return { prepareHome: prepareHome, homeRead: homeRead, metrics: metrics, routeLoading: routeLoading };
})();
