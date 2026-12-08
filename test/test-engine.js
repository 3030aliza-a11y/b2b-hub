// Chạy: node test/test-engine.js
const E = require('../js/engine.js');
global.Engine = E;
const Seed = require('../js/seed.js');
let fail = 0;
const ok = (c, msg) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + msg); if (!c) fail++; };

const db = Seed.build();
const buyers = db.companies.filter(c => c.type === 'buyer'), sups = db.companies.filter(c => c.type === 'supplier');
ok(buyers.length === 20 && sups.length === 40, `Dữ liệu mẫu: ${buyers.length} buyer, ${sups.length} supplier, ${db.rfqs.length} RFQ`);

// Matching
const sg = E.suggest(buyers[0], db.companies, db.rfqs);
ok(sg.length > 0 && sg[0].score.total >= sg[sg.length - 1].score.total, `Gợi ý cho ${buyers[0].name}: ${sg.length} đối tác, top ${sg[0].score.total}đ (${sg[0].score.reasons.join(' | ')})`);
ok(sg.every(x => x.company.type === 'supplier'), 'Gợi ý chỉ ghép buyer ↔ supplier');

// Slots
const cfg = db.events[0].config;
const slots = E.buildSlots(cfg);
const inBreak = slots.filter(s => cfg.days[0].breaks.some(b => E.toMin(s.start) < E.toMin(b.end) && E.toMin(s.end) > E.toMin(b.start)));
ok(inBreak.length === 0, `Sinh ${slots.length} slot ${cfg.slotMin}′, không slot nào rơi vào giờ nghỉ`);

// Xếp lịch
const approved = new Set(db.registrations.filter(g => g.status === 'approved').map(g => g.companyId));
const pairs = db.connections.filter(c => c.buyerAccepted && c.supplierAccepted && approved.has(c.buyerId) && approved.has(c.supplierId));
const res = E.schedule({ cfg, pairs, existing: [] });
const errs = E.validate(res.meetings, cfg);
ok(errs.length === 0, `Xếp ${res.created} buổi từ ${pairs.length} cặp đã chấp nhận, chờ ${res.unscheduled.length}; lỗi kiểm tra: ${errs.length}`);
const perB = {}; res.meetings.forEach(m => perB[m.buyerId] = (perB[m.buyerId] || 0) + 1);
ok(Math.max(...Object.values(perB)) <= res.cap.buyer, `Hạn mức buyer ≤ ${res.cap.buyer} (max thực tế ${Math.max(...Object.values(perB))})`);

// Ép hạn mức nhỏ + nhiều cặp để kiểm tra chặn
const tight = Object.assign({}, cfg, { quotaPerBuyer: 3 });
const allPairs = db.connections.map(c => ({ buyerId: c.buyerId, supplierId: c.supplierId, score: c.score }));
const r2 = E.schedule({ cfg: tight, pairs: allPairs, existing: [] });
const perB2 = {}; r2.meetings.forEach(m => perB2[m.buyerId] = (perB2[m.buyerId] || 0) + 1);
ok(E.validate(r2.meetings, tight).length === 0 && Math.max(...Object.values(perB2)) <= 3, `Hạn mức 3: ${r2.created} buổi, không trùng giờ, mỗi buyer ≤3`);

// Giữ buổi xếp tay
const manual = { buyerId: 'B01', supplierId: 'S40', date: slots[0].date, start: slots[2].start, end: slots[2].end, manual: true };
const r3 = E.schedule({ cfg, pairs, existing: [manual] });
ok(r3.meetings.some(m => m.manual && m.supplierId === 'S40') && E.validate(r3.meetings, cfg).length === 0, 'Buổi xếp tay được giữ nguyên, không bị trùng');

// Bộ kiểm tra phát hiện trùng giờ
const bad = [{ buyerId: 'B01', supplierId: 'S01', date: slots[0].date, start: slots[0].start }, { buyerId: 'B02', supplierId: 'S01', date: slots[0].date, start: slots[0].start },
  { buyerId: 'B03', supplierId: 'S02', date: slots[0].date, start: '12:00' }];
const be = E.validate(bad, cfg);
ok(be.length === 2, `Bộ kiểm tra bắt được trùng giờ supplier + giờ nghỉ (${be.length} lỗi)`);

console.log(fail ? `\n${fail} kiểm tra LỖI` : '\nTẤT CẢ ĐẠT');
process.exit(fail ? 1 : 0);
