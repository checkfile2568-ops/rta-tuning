/* ระบบบริหารวัสดุสำนักงาน · api.js — ชั้นเรียก API + คิวส่งคำขอเบิก
 *  • POST ไปที่ doPost ของ GAS ด้วย Content-Type: text/plain (ลดโอกาสเกิด CORS preflight)
 *  • ทุก action ที่เขียนข้อมูลแนบ client_uuid — ส่งซ้ำได้ผลเดิม ไม่เกิดเอกสารซ้ำ
 *  • คำขอเบิกผ่านคิวในเครื่อง: แสดง "กำลังส่ง/ส่งสำเร็จ/ส่งไม่สำเร็จ" แยกจากรายการที่บันทึกแล้ว
 *  • การจ่าย รับเข้า ปรับยอด ต้องรอผลจากเซิร์ฟเวอร์ก่อนแสดงว่าสำเร็จ */
'use strict';
class ApiError extends Error {
  constructor(code, message, details) { super(message); this.code = code; this.details = details || null; }
}

const API = (function () {
  const cfg = window.APP_CONFIG || {};
  let token = Store.token.get();
  let training = Store.training.get();
  Store.setScope(training);
  let lastCatVer = null;
  let realEpoch = '', workspaceChanged = false;
  const listeners = { session: [], catalog: [], workspace: [] };
  const writing = {};
  // Display snapshots only. Writes and authorization always use fresh server responses.
  const viewReads = new Map(), readFlights = new Map();
  const displayActions = /^(queue|issuedList|myRequests|dashboard|receipts|reorderList|accounts|masters|getConfig|listBackups|monthlyList|monthlyGet|approvedArchiveList)$/;
  // 1.23.0 คิวและคำขอเก็บ 2 นาทีเท่าเดิม · เมนูที่อ่านเพื่อแสดงผลเก็บ 10 นาที (ทุกครั้งที่เปิดยังตรวจกับเซิร์ฟเวอร์ใหม่เสมอ)
  const shortReads = /^(queue|issuedList|myRequests)$/;
  // คำสั่งที่เปลี่ยนข้อมูลแต่ไม่ได้ส่งผ่าน write: สำเร็จแล้วต้องทิ้งข้อมูลที่จำไว้เช่นกัน
  const changeActions = /^(accountCreate|accountResetPin|unlockAccount|backupNow|approvedArchivePrepare|repairOp)$/;
  let viewRevision = 0;
  function readContext() {
    const user = typeof App !== 'undefined' && App.S.user;
    return [token, training, realEpoch, user && user.code, user && user.role, user && user.dept_id].join('|');
  }
  function readKey(action, data) { return readContext() + '|' + action + '|' + canonical(data || {}); }
  function clearReads() { viewRevision++; viewReads.clear(); readFlights.clear(); }
  function peek(action, data) {
    const entry = viewReads.get(readKey(action, data));
    return entry && Date.now() - entry.at < (shortReads.test(action) ? 120000 : 600000) ? { data: JSON.parse(JSON.stringify(entry.data)), at: entry.at } : null;
  }
  /** เก็บผลที่โหลดเตรียมไว้ตอนล็อกอิน (ก่อนรู้ตัวผู้ใช้) ให้หน้าแรกใช้ซ้ำได้ */
  function remember(action, data, value) {
    if (!displayActions.test(action) || value === undefined) return;
    if (viewReads.size >= 30) viewReads.delete(viewReads.keys().next().value);
    viewReads.set(readKey(action, data), { data: JSON.parse(JSON.stringify(value)), at: Date.now() });
  }
  function read(action, data) {
    if (!displayActions.test(action)) return call(action, data);
    const key = readKey(action, data);
    if (readFlights.has(key)) return readFlights.get(key);
    const request = call(action, data).finally(function () { if (readFlights.get(key) === request) readFlights.delete(key); });
    readFlights.set(key, request);
    return request;
  }

  function userCode() { return typeof App !== 'undefined' && App.S.user ? App.S.user.code : ''; }
  function pendingWrite(action) {
    const code = userCode();
    return code ? (Store.ls.get('write:' + code, {}) || {})[action] || null : null;
  }
  function canonical(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canonical(v[k]); }).join(',') + '}';
  }
  function durableWrite(action, data) {
    if (!training && workspaceChanged) return Promise.reject(new ApiError('REAL_WORKSPACE_CHANGED', 'รอบข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชก่อนบันทึก'));
    const code = userCode(), scope = training, epoch = realEpoch, writeToken = token;
    if (!code) return Promise.reject(new ApiError('SESSION_EXPIRED', 'กรุณาเข้าสู่ระบบ'));
    const key = 'write:' + code, records = Store.ls.get(key, {}) || {};
    const payload = JSON.parse(JSON.stringify(data || {}));
    let entry = records[action];
    if (entry && canonical(entry.data) !== canonical(payload)) return Promise.reject(new ApiError('WRITE_UNRESOLVED', 'รายการเดิมยังไม่ทราบผลบันทึก กรุณาตรวจสอบผลรายการเดิมก่อนแก้ไขหรือสร้างรายการใหม่'));
    if (!entry) {
      entry = { uuid: U.uuid(), data: payload, at: new Date().toISOString() };
      records[action] = entry;
      if (!Store.ls.set(key, records)) return Promise.reject(new ApiError('STORAGE_UNAVAILABLE', 'เก็บรหัสป้องกันบันทึกซ้ำไม่ได้ กรุณาเปิดให้เว็บจัดเก็บข้อมูลแล้วลองใหม่'));
    }
    const id = [code, scope, epoch, action].join('|');
    if (writing[id]) return writing[id];
    const clear = function () {
      if (training !== scope || realEpoch !== epoch || token !== writeToken) return;
      const current = Store.ls.get(key, {}) || {};
      if (current[action] && current[action].uuid === entry.uuid) { delete current[action]; Store.ls.set(key, current); }
    };
    writing[id] = call(action, entry.data, { write: true, uuid: entry.uuid }).then(function (result) { clear(); return result; }).catch(function (e) {
      // Only release a new draft after a known validation rejection. Unknown outcomes keep the same UUID.
      if (!entry.uncertain && /^(BAD_QTY|BAD_DATE|BAD_UNIT|NEED_PRICE|NEED_SOURCE|NEED_REASON|NEED_RECEIVER|EMPTY|ALL_ZERO|TOO_MANY|COST_METHOD_UNSET|INACTIVE|NOT_FOUND|IMPORT_INVALID|ITEM_ERRORS|BAD_STATUS|APPROVAL_REQUIRED|STALE_REQUEST|FORBIDDEN|MONTH_LOCKED|NOT_ENOUGH_STOCK)$/.test(e.code)) clear();
      else if (training === scope && realEpoch === epoch && token === writeToken) { entry.uncertain = true; const current = Store.ls.get(key, {}) || {}; current[action] = entry; Store.ls.set(key, current); }
      throw e;
    }).finally(function () { delete writing[id]; });
    return writing[id];
  }

  async function call(action, data, opt) {
    opt = opt || {};
    const displayKey = !opt.write && displayActions.test(action) ? readKey(action, data) : '';
    const displayRevision = viewRevision;
    if (opt.write && !training && workspaceChanged) throw new ApiError('REAL_WORKSPACE_CHANGED', 'รอบข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชก่อนบันทึก');
    if (!cfg.API_URL || /ใส่ URL/.test(cfg.API_URL)) throw new ApiError('NO_API', 'ยังไม่ได้ตั้งค่า API_URL ใน config.js');
    const body = { action: action, token: token, data: data || {} };
    if (realEpoch) body.real_epoch = realEpoch;
    if (training && !/^(training|realTrial)\./.test(action) && !/^(login|logout|searchAccounts|changePin)$/.test(action)) body.training = training;
    if (opt.write) body.client_uuid = opt.uuid || U.uuid();
    const ctrl = window.AbortController ? new AbortController() : null;
    const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opt.timeout || 45000) : null;
    let res, text;
    try {
      res = await fetch(cfg.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body), redirect: 'follow', credentials: 'omit', signal: ctrl ? ctrl.signal : undefined });
      text = await res.text();
    } catch (e) {
      throw new ApiError('NETWORK', 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่', { offline: !navigator.onLine });
    } finally { if (timer) clearTimeout(timer); }
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new ApiError('BAD_RESPONSE', 'เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง กรุณาลองใหม่', { status: res && res.status }); }
    if (j.realEpoch) {
      if (!realEpoch) { realEpoch = j.realEpoch; Store.setEpoch(realEpoch); }
      else if (!training && realEpoch !== j.realEpoch && !workspaceChanged) {
        workspaceChanged = true;
        if (!opt.workspaceSwitch) listeners.workspace.forEach(function (f) { f(); });
      }
    }
    if (j.catalogVersion !== undefined && lastCatVer !== null && j.catalogVersion !== lastCatVer) {
      listeners.catalog.forEach(function (f) { f(j.catalogVersion); });
    }
    if (j.catalogVersion !== undefined) lastCatVer = j.catalogVersion;
    if (!j.ok) {
      const e = j.error || {};
      const err = new ApiError(e.code || 'ERROR', e.message || 'เกิดข้อผิดพลาด', e.details);
      if (/^(SESSION_EXPIRED|SESSION_REVOKED|PIN_CHANGE_REQUIRED)$/.test(err.code) && action !== 'login') {
        clearReads();
        listeners.session.forEach(function (f) { f(err); });
      }
      if (err.code === 'FORBIDDEN') clearReads();
      throw err;
    }
    if (opt.write || changeActions.test(action)) clearReads();
    else if (displayKey && j.data !== undefined && displayRevision === viewRevision && displayKey === readKey(action, data)) {
      remember(action, data, j.data);
    }
    return j.data;
  }

  return {
    call: call,
    read: read, peek: peek, remember: remember, clearReads: clearReads, readContext: readContext,
    readRevision: function () { return viewRevision; },
    scope: function () { return training; },
    epoch: function () { return realEpoch; },
    setTraining: function (g) {
      if (g && !/^[a-f0-9-]{36}$/i.test(g)) throw new Error('ชุดฝึกไม่ถูกต้อง');
      clearReads(); Store.training.set(g || ''); training = g || ''; Store.setScope(training); lastCatVer = null;
    },
    write: function (action, data, uuid) { return /^(receive|importOpenings|approveRequest|rejectRequest|prepareRequest|issueRequest|issueEdit)$/.test(action) && !uuid ? durableWrite(action, data) : call(action, data, { write: true, uuid: uuid }); },
    pendingWrite: pendingWrite,
    setToken: function (t) { clearReads(); token = t || ''; if (t) Store.token.set(t); else Store.token.del(); },
    token: function () { return token; },
    setCatalogVersion: function (v) { lastCatVer = v; },
    on: function (ev, fn) { listeners[ev].push(fn); }
  };
})();

/** คิวส่งคำขอเบิก (เก็บในเครื่องแยกตามบัญชี) */
const Outbox = (function () {
  let code = '';
  let items = [];
  const subs = [];
  function save() { if (code) Store.ls.set('outbox:' + code, items); subs.forEach(function (f) { f(items); }); }
  async function send(it) {
    if (!API.scope() && it.real_epoch !== API.epoch()) throw new ApiError('REAL_WORKSPACE_CHANGED', 'คำขอค้างนี้เป็นของรอบเก่าและจะไม่ส่งเข้ารอบใหม่');
    if ((it.scope || '') !== API.scope()) throw new ApiError('SCOPE_CHANGED', 'คำขอนี้เป็นของคนละพื้นที่ กรุณาเปิดพื้นที่เดิมก่อนส่ง');
    it.status = 'sending'; it.error = null; save();
    try {
      const r = await API.write('submitRequest', it.data, it.uuid);
      it.status = 'done'; it.result = r; save();
      return r;
    } catch (e) {
      if (e.code === 'NETWORK' || e.code === 'BAD_RESPONSE' || e.code === 'BUSY') it.status = 'failed';
      else if (/^SESSION_/.test(e.code)) it.status = 'needs_login';
      else it.status = 'rejected';
      it.error = { code: e.code, message: e.message, details: e.details };
      save();
      throw e;
    }
  }
  return {
    load: function (c) { code = c; items = (Store.ls.get('outbox:' + c, []) || []).filter(function (x) { return x.status !== 'done'; }); save(); },
    list: function () { return items.slice(); },
    pending: function () { return items.filter(function (x) { return x.status !== 'done'; }); },
    add: function (data) {
      const it = { uuid: U.uuid(), scope: API.scope(), real_epoch: API.epoch(), data: data, created: new Date().toISOString(), status: 'queued' };
      items.push(it); save();
      return it;
    },
    send: send,
    retry: function (uuid) { const it = items.find(function (x) { return x.uuid === uuid; }); return it ? send(it) : Promise.reject(new Error('ไม่พบรายการ')); },
    /** หลังล็อกอินใหม่: ส่งรายการที่ค้างเพราะหมดเวลา (uuid เดิม — เซิร์ฟเวอร์ตรวจซ้ำให้) */
    resumeAll: function () {
      return Promise.all(items.filter(function (x) { return x.status === 'needs_login' || x.status === 'failed' || x.status === 'sending' || x.status === 'queued'; })
        .map(function (x) { return send(x).catch(function () { return null; }); }));
    },
    remove: function (uuid) { items = items.filter(function (x) { return x.uuid !== uuid; }); save(); },
    clearDone: function () { items = items.filter(function (x) { return x.status !== 'done'; }); save(); },
    subscribe: function (f) { subs.push(f); }
  };
})();


