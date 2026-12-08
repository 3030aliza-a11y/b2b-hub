/* B2B HUB — engine: danh mục ngành, chấm điểm matching, xếp lịch gặp 1:1 (greedy).
   Hàm thuần, không đụng DOM → chạy được cả trình duyệt lẫn Node (test). */
(function (root) {
  'use strict';

  const INDUSTRIES = [
    { code: 'CK01', name: 'Gia công cơ khí chính xác (CNC)' },
    { code: 'CK02', name: 'Khuôn mẫu' },
    { code: 'CK03', name: 'Đúc – rèn kim loại' },
    { code: 'CK04', name: 'Kết cấu thép – chế tạo' },
    { code: 'CK05', name: 'Dập – gò – hàn tấm' },
    { code: 'CK06', name: 'Xử lý bề mặt – nhiệt luyện' },
    { code: 'CK07', name: 'Máy móc – thiết bị công nghiệp' },
    { code: 'CK08', name: 'Tự động hoá – robot' },
    { code: 'DI09', name: 'Thiết bị điện – tủ bảng điện' },
    { code: 'DI10', name: 'Dây cáp điện – phụ kiện' },
    { code: 'DI11', name: 'Động cơ – máy biến áp' },
    { code: 'DI12', name: 'Điện tử – linh kiện – PCB' },
    { code: 'DI13', name: 'Cơ điện công trình (M&E) – HVAC' },
    { code: 'DI14', name: 'Năng lượng tái tạo – tiết kiệm năng lượng' }
  ];

  // Khu vực theo địa giới sau sáp nhập tỉnh 2025, gom 3 miền để chấm điểm gần.
  const REGIONS = {
    'TP.HCM': 'Nam', 'Đồng Nai': 'Nam', 'Tây Ninh': 'Nam', 'Cần Thơ': 'Nam',
    'Hà Nội': 'Bắc', 'Bắc Ninh': 'Bắc', 'Hải Phòng': 'Bắc', 'Hưng Yên': 'Bắc',
    'Đà Nẵng': 'Trung', 'Huế': 'Trung'
  };

  const MEETING_RESULTS = {
    met: 'Đã gặp', potential: 'Tiềm năng', quote: 'Đã gửi báo giá',
    deal: 'Thành công – có đơn', unfit: 'Không phù hợp', absent: 'Vắng mặt'
  };

  const STOP = new Set(['va', 'cac', 'cho', 'loai', 'bang', 'theo', 'tu', 'cua', 'mot', 'nhung', 'the', 'co', 'khong', 'den', 'voi', 'tren', 'duoi', 'cai', 'bo', 'chiec', 'hang']);

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  // Từ đơn + cặp từ (bigram) vì tiếng Việt nghĩa nằm ở cụm 2 âm tiết ("gia cong", "tu dien").
  function tokens(list) {
    const out = new Set();
    (list || []).forEach(function (s) {
      const w = norm(s).split(' ').filter(function (x) { return x.length >= 2 && !STOP.has(x); });
      for (let i = 0; i < w.length; i++) {
        if (i + 1 < w.length) out.add(w[i] + ' ' + w[i + 1]);
        if (w[i].length >= 3 || /\d/.test(w[i])) out.add(w[i]);
      }
    });
    return out;
  }
  function industryName(code) {
    const f = INDUSTRIES.find(function (i) { return i.code === code; });
    return f ? f.name : code;
  }

  /* Điểm 0–100 = Ngành (tối đa 50) + Từ khoá sản phẩm (35) + Khu vực (15). */
  function score(buyer, supplier, buyerRfqs) {
    const rfqs = buyerRfqs || [];
    const want = new Set((buyer.industries || []).concat(rfqs.map(function (r) { return r.category; })));
    const overlap = (supplier.industries || []).filter(function (c) { return want.has(c); });
    const ind = overlap.length ? Math.min(50, 35 + (overlap.length - 1) * 8) : 0;

    const bTok = tokens((buyer.needs || []).concat(rfqs.map(function (r) { return r.title + ' ' + (r.desc || ''); })));
    const sTok = tokens((supplier.products || []).concat(supplier.capacity ? [supplier.capacity] : []));
    const common = [];
    sTok.forEach(function (t) { if (bTok.has(t)) common.push(t); });
    const bigrams = common.filter(function (t) { return t.indexOf(' ') > 0; }).length;
    const kw = Math.min(35, bigrams * 9 + (common.length - bigrams) * 3);

    let reg = 0, regNote = '';
    if (buyer.region && buyer.region === supplier.region) { reg = 15; regNote = 'Cùng khu vực ' + buyer.region; }
    else if (REGIONS[buyer.region] && REGIONS[buyer.region] === REGIONS[supplier.region]) { reg = 8; regNote = 'Cùng miền ' + REGIONS[buyer.region]; }

    const reasons = [];
    if (overlap.length) reasons.push('Trùng ngành: ' + overlap.map(industryName).join(', '));
    if (common.length) { const bg = common.filter(function (t) { return t.indexOf(' ') > 0; }); reasons.push('Từ khoá chung: ' + (bg.length ? bg : common).slice(0, 4).join(', ')); }
    if (regNote) reasons.push(regNote);
    return { total: ind + kw + reg, ind: ind, kw: kw, reg: reg, reasons: reasons };
  }

  /* Gợi ý đối tác cho 1 doanh nghiệp: chỉ ghép buyer ↔ supplier, lọc điểm tối thiểu. */
  function suggest(me, companies, rfqs, opts) {
    const o = Object.assign({ min: 35, limit: 20 }, opts || {});
    const others = companies.filter(function (c) { return c.type !== me.type && c.status === 'approved'; });
    return others.map(function (c) {
      const buyer = me.type === 'buyer' ? me : c, supplier = me.type === 'buyer' ? c : me;
      const s = score(buyer, supplier, rfqs.filter(function (r) { return r.buyerId === buyer.id && r.status === 'open'; }));
      return { company: c, score: s };
    }).filter(function (x) { return x.score.total >= o.min; })
      .sort(function (a, b) { return b.score.total - a.score.total; }).slice(0, o.limit);
  }

  // ---------- Xếp lịch ----------
  function toMin(hhmm) { const p = String(hhmm).split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function fromMin(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }

  /* Sinh slot theo từng ngày: bước = slotMin, bỏ slot giao với giờ nghỉ. */
  function buildSlots(cfg) {
    const slots = [];
    (cfg.days || []).forEach(function (d) {
      const breaks = (d.breaks || []).map(function (b) { return [toMin(b.start), toMin(b.end)]; });
      let t = toMin(d.start);
      const end = toMin(d.end);
      while (t + cfg.slotMin <= end) {
        const s = t, e = t + cfg.slotMin;
        const hit = breaks.find(function (b) { return s < b[1] && e > b[0]; });
        if (hit) { t = hit[1]; continue; }
        slots.push({ key: d.date + ' ' + fromMin(s), date: d.date, start: fromMin(s), end: fromMin(e) });
        t = e;
      }
    });
    return slots;
  }

  function capacities(cfg, nSlots) {
    const ratio = cfg.maxBusyRatio == null ? 1 : cfg.maxBusyRatio;
    const busyMax = Math.max(1, Math.floor(nSlots * ratio));
    return { buyer: Math.min(cfg.quotaPerBuyer || 10, busyMax), supplier: busyMax };
  }

  /* Greedy round-robin:
     1) Giữ nguyên buổi gặp xếp tay (manual) — đánh dấu bận cho cả 2 phía.
     2) Mỗi buyer có hàng đợi cặp đã chấp nhận, sắp theo điểm giảm dần.
     3) Lần lượt từng vòng: mỗi buyer lấy 1 cặp kế tiếp → gán slot SỚM NHẤT mà buyer và supplier đều rảnh,
        chưa vượt hạn mức buyer (quotaPerBuyer) và tỷ lệ bận tối đa của supplier.
     4) Cặp không xếp được → danh sách chờ kèm lý do. */
  function schedule(input) {
    const cfg = input.cfg, pairs = input.pairs || [], existing = input.existing || [];
    const slots = buildSlots(cfg);
    const cap = capacities(cfg, slots.length);
    const busyB = {}, busyS = {}, cntB = {}, cntS = {};
    const mark = function (m) {
      (busyB[m.buyerId] = busyB[m.buyerId] || new Set()).add(m.date + ' ' + m.start);
      (busyS[m.supplierId] = busyS[m.supplierId] || new Set()).add(m.date + ' ' + m.start);
      cntB[m.buyerId] = (cntB[m.buyerId] || 0) + 1;
      cntS[m.supplierId] = (cntS[m.supplierId] || 0) + 1;
    };
    const kept = existing.filter(function (m) { return m.manual; });
    kept.forEach(mark);
    const keptPair = new Set(kept.map(function (m) { return m.buyerId + '|' + m.supplierId; }));

    const buyers = [...new Set(pairs.map(function (p) { return p.buyerId; }))].sort();
    const tables = {};
    (input.buyerOrder || buyers).forEach(function (b, i) { tables[b] = i + 1; });
    const queues = {};
    pairs.forEach(function (p) {
      if (keptPair.has(p.buyerId + '|' + p.supplierId)) return;
      (queues[p.buyerId] = queues[p.buyerId] || []).push(p);
    });
    Object.keys(queues).forEach(function (b) { queues[b].sort(function (x, y) { return (y.score || 0) - (x.score || 0) || (x.supplierId < y.supplierId ? -1 : 1); }); });

    const out = [], unscheduled = [];
    let progressed = true;
    while (progressed) {
      progressed = false;
      buyers.forEach(function (b) {
        const q = queues[b];
        if (!q || !q.length) return;
        const p = q.shift();
        progressed = true;
        if ((cntB[b] || 0) >= cap.buyer) { unscheduled.push({ pair: p, reason: 'Buyer đã đủ hạn mức ' + cap.buyer + ' buổi' }); return; }
        if ((cntS[p.supplierId] || 0) >= cap.supplier) { unscheduled.push({ pair: p, reason: 'Supplier đã chạm tỷ lệ bận tối đa' }); return; }
        const slot = slots.find(function (s) {
          return !(busyB[b] && busyB[b].has(s.key)) && !(busyS[p.supplierId] && busyS[p.supplierId].has(s.key));
        });
        if (!slot) { unscheduled.push({ pair: p, reason: 'Không còn khung giờ trống chung' }); return; }
        const m = { buyerId: b, supplierId: p.supplierId, date: slot.date, start: slot.start, end: slot.end, table: tables[b] || 0, score: p.score || 0, manual: false };
        mark(m); out.push(m);
      });
    }
    return { meetings: kept.concat(out), created: out.length, kept: kept.length, unscheduled: unscheduled, slots: slots, cap: cap };
  }

  /* Kiểm tra lịch: trùng giờ 2 phía, rơi vào giờ nghỉ/ngoài khung, vượt hạn mức. */
  function validate(meetings, cfg) {
    const errors = [];
    const slots = buildSlots(cfg);
    const valid = new Set(slots.map(function (s) { return s.key; }));
    const cap = capacities(cfg, slots.length);
    const seenB = {}, seenS = {}, cntB = {}, cntS = {};
    meetings.forEach(function (m) {
      const k = m.date + ' ' + m.start;
      if (!valid.has(k)) errors.push('Buổi ' + m.buyerId + '–' + m.supplierId + ' lúc ' + k + ' nằm ngoài khung giờ/giờ nghỉ');
      const kb = m.buyerId + '@' + k, ks = m.supplierId + '@' + k;
      if (seenB[kb]) errors.push('Buyer ' + m.buyerId + ' trùng giờ ' + k);
      if (seenS[ks]) errors.push('Supplier ' + m.supplierId + ' trùng giờ ' + k);
      seenB[kb] = seenS[ks] = true;
      cntB[m.buyerId] = (cntB[m.buyerId] || 0) + 1;
      cntS[m.supplierId] = (cntS[m.supplierId] || 0) + 1;
    });
    Object.keys(cntB).forEach(function (b) { if (cntB[b] > cap.buyer) errors.push('Buyer ' + b + ' vượt hạn mức (' + cntB[b] + '/' + cap.buyer + ')'); });
    Object.keys(cntS).forEach(function (s) { if (cntS[s] > cap.supplier) errors.push('Supplier ' + s + ' vượt tỷ lệ bận (' + cntS[s] + '/' + cap.supplier + ')'); });
    return errors;
  }

  const api = { INDUSTRIES: INDUSTRIES, REGIONS: REGIONS, MEETING_RESULTS: MEETING_RESULTS, norm: norm, tokens: tokens, industryName: industryName,
    score: score, suggest: suggest, toMin: toMin, fromMin: fromMin, buildSlots: buildSlots, capacities: capacities, schedule: schedule, validate: validate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
