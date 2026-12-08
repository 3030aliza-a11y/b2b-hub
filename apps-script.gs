/**
 * B2B HUB — mẫu backend Google Sheet + Apps Script (CHƯA TRIỂN KHAI).
 * Mỗi collection = 1 sheet (companies, rfqs, quotes, events, registrations, connections, meetings),
 * hàng 1 là tiêu đề cột, mỗi hàng sau là 1 bản ghi; mảng/đối tượng lưu dạng JSON trong ô.
 * Không chứa khoá thật. Thay các giá trị YOUR_... trước khi dùng. Việc triển khai cần sếp duyệt.
 */
const SHEET_ID = 'YOUR_SPREADSHEET_ID';
const ADMIN_TOKEN = 'YOUR_ADMIN_TOKEN'; // chuỗi bí mật BTC tự đặt, lưu trong Script Properties thì tốt hơn
const COLS = ['companies', 'rfqs', 'quotes', 'events', 'registrations', 'connections', 'meetings'];

function sheet_(name) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  return ss.getSheetByName(name) || ss.insertSheet(name);
}
function readAll_(name) {
  const v = sheet_(name).getDataRange().getValues();
  if (v.length < 2) return [];
  const head = v[0];
  return v.slice(1).filter(r => r[0] !== '').map(r => {
    const o = {};
    head.forEach((h, i) => { const x = r[i]; o[h] = (typeof x === 'string' && /^[\[{]/.test(x)) ? JSON.parse(x) : x; });
    return o;
  });
}
function writeAll_(name, rows) {
  const sh = sheet_(name);
  sh.clearContents();
  if (!rows.length) return;
  const head = [...new Set(rows.flatMap(r => Object.keys(r)))];
  head.sort((a, b) => (a === 'id' ? -1 : b === 'id' ? 1 : 0));
  const data = rows.map(r => head.map(h => (r[h] !== null && typeof r[h] === 'object') ? JSON.stringify(r[h]) : (r[h] ?? '')));
  sh.getRange(1, 1, 1, head.length).setValues([head]);
  sh.getRange(2, 1, data.length, head.length).setValues(data);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e) {
  const action = e.parameter.action;
  if (action === 'dump') { const db = {}; COLS.forEach(c => db[c] = readAll_(c)); return json_(db); }
  return json_({ error: 'unknown action' });
}

function doPost(e) {
  const body = JSON.parse(e.postData.contents || '{}');
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (body.action === 'upsert' && COLS.includes(body.col)) {
      const rows = readAll_(body.col);
      const i = rows.findIndex(r => r.id === body.obj.id);
      if (i >= 0) rows[i] = Object.assign(rows[i], body.obj); else rows.push(body.obj);
      writeAll_(body.col, rows);
      return json_({ ok: true });
    }
    if (body.action === 'replaceAll') {
      if (body.token !== ADMIN_TOKEN) return json_({ error: 'forbidden' });
      COLS.forEach(c => writeAll_(c, body.db[c] || []));
      return json_({ ok: true });
    }
    return json_({ error: 'unknown action' });
  } finally { lock.releaseLock(); }
}

/** Trigger theo giờ (Edit > Triggers): tự xếp lịch nháp khi tới mốc N ngày trước sự kiện.
 *  Thuật toán dùng lại đúng js/engine.js (dán nội dung engine.js vào file engine.gs cùng project). */
function autoDraftSchedule() {
  const ev = readAll_('events')[0]; if (!ev) return;
  const due = new Date(ev.date).getTime() - ev.config.autoDraftDaysBefore * 864e5;
  const meetings = readAll_('meetings').filter(m => m.eventId === ev.id);
  if (Date.now() < due || meetings.length) return;
  const ok = new Set(readAll_('registrations').filter(g => g.eventId === ev.id && g.status === 'approved').map(g => g.companyId));
  const pairs = readAll_('connections').filter(c => c.buyerAccepted && c.supplierAccepted && !c.declined && ok.has(c.buyerId) && ok.has(c.supplierId))
    .map(c => ({ buyerId: c.buyerId, supplierId: c.supplierId, score: c.score }));
  const res = Engine.schedule({ cfg: ev.config, pairs: pairs, existing: [] }); // Engine từ engine.gs
  const rows = res.meetings.map((m, i) => Object.assign(m, { id: 'M' + Date.now() + i, eventId: ev.id, status: ev.config.autoSend ? 'sent' : 'draft', result: '', note: '' }));
  writeAll_('meetings', readAll_('meetings').filter(m => m.eventId !== ev.id).concat(rows));
}
