/* B2B HUB — lớp dữ liệu (Store).
   Bản demo: LocalAdapter lưu localStorage. Muốn nối backend thật chỉ cần viết adapter mới
   cùng giao diện load()/save(db) — vd SheetsAdapter gọi Apps Script (xem apps-script.gs) hoặc Supabase.
   Toàn bộ UI chỉ gọi Store.list/get/upsert/remove, không đụng localStorage trực tiếp. */
(function (root) {
  'use strict';
  const KEY = 'b2bhub.db.v1', SKEY = 'b2bhub.session.v1';
  const COLS = ['companies', 'rfqs', 'quotes', 'events', 'registrations', 'connections', 'meetings'];

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* chế độ riêng tư: chạy trong RAM */ } }
  function safeDel(k) { try { localStorage.removeItem(k); } catch (e) { } }

  const LocalAdapter = {
    load: function () { const raw = safeGet(KEY); try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; } },
    save: function (db) { safeSet(KEY, JSON.stringify(db)); }
  };
  /* Mẫu adapter Apps Script (chưa bật — cần sếp duyệt nơi lưu):
  const SheetsAdapter = {
    url: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
    load: async function () { return (await fetch(this.url + '?action=dump')).json(); },
    save: async function (db) { await fetch(this.url, { method: 'POST', body: JSON.stringify({ action: 'replaceAll', db: db }) }); }
  }; */

  let adapter = LocalAdapter, db = null;
  const listeners = [];

  function init() {
    db = adapter.load();
    if (!db || !db.companies) { db = root.Seed.build(); persist(); }
    COLS.forEach(function (c) { db[c] = db[c] || []; });
  }
  function persist() { adapter.save(db); listeners.forEach(function (f) { f(); }); }
  function uid(prefix) { return prefix + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase(); }

  const Store = {
    init: init,
    list: function (col, pred) { const a = db[col] || []; return pred ? a.filter(pred) : a.slice(); },
    get: function (col, id) { return (db[col] || []).find(function (x) { return x.id === id; }) || null; },
    upsert: function (col, obj, prefix) {
      if (!obj.id) obj.id = uid(prefix || col[0].toUpperCase());
      const a = db[col], i = a.findIndex(function (x) { return x.id === obj.id; });
      if (i >= 0) a[i] = Object.assign({}, a[i], obj); else a.push(obj);
      persist(); return obj;
    },
    setAll: function (col, arr) { db[col] = arr; persist(); },
    remove: function (col, id) { db[col] = db[col].filter(function (x) { return x.id !== id; }); persist(); },
    reset: function () { db = root.Seed.build(); persist(); },
    dump: function () { return JSON.parse(JSON.stringify(db)); },
    onChange: function (f) { listeners.push(f); },
    uid: uid,
    session: {
      get: function () { try { const s = JSON.parse(safeGet(SKEY) || 'null'); if (s && s.until && s.until < Date.now()) { safeDel(SKEY); return null; } return s; } catch (e) { return null; } },
      set: function (s) { safeSet(SKEY, JSON.stringify(s)); },
      clear: function () { safeDel(SKEY); }
    }
  };
  root.Store = Store;
})(window);
