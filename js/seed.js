/* B2B HUB — dữ liệu mẫu tự tạo (tên công ty HƯ CẤU). Sinh tất định để test lặp lại được. */
(function (root) {
  'use strict';
  function rng(seed) { let s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  const BUYERS = [
    ['Sakuraba Motor Parts Việt Nam', 'TP.HCM', ['CK01', 'CK05', 'CK06'], ['Trục thép gia công CNC', 'Bạc lót đồng', 'Chi tiết dập tấm', 'Mạ kẽm chi tiết']],
    ['Hanwoo Electronics Vina', 'Bắc Ninh', ['DI12', 'CK02'], ['Bo mạch PCB lắp ráp', 'Khuôn ép nhựa vỏ thiết bị', 'Linh kiện điện tử thụ động']],
    ['Nordtek Pumps Việt Nam', 'Đồng Nai', ['CK03', 'CK01', 'DI11'], ['Vỏ bơm gang đúc', 'Trục bơm inox gia công CNC', 'Động cơ điện 3 pha']],
    ['Kaito Precision Bearings', 'TP.HCM', ['CK01', 'CK06'], ['Vòng bi gia công chính xác', 'Nhiệt luyện tôi cao tần', 'Mài phẳng chi tiết']],
    ['Mekong Steel Structure JSC', 'Tây Ninh', ['CK04', 'CK05'], ['Kết cấu thép nhà xưởng', 'Hàn tấm thép dày', 'Bu lông neo cường độ cao']],
    ['Taipan Bicycle Components', 'TP.HCM', ['CK05', 'CK06', 'CK02'], ['Chi tiết dập tấm', 'Sơn tĩnh điện khung', 'Khuôn dập liên hoàn']],
    ['Delmar Solar Farm Holdings', 'Tây Ninh', ['DI14', 'DI09', 'DI10'], ['Tủ điện hợp bộ trung thế', 'Cáp điện DC năng lượng mặt trời', 'Giá đỡ pin mặt trời']],
    ['Orion Food Machinery VN', 'Đồng Nai', ['CK07', 'CK08'], ['Băng tải inox thực phẩm', 'Robot gắp sản phẩm', 'Máy chiết rót tự động']],
    ['Hoshino Auto Wiring Harness', 'Hải Phòng', ['DI10', 'DI12'], ['Dây điện ô tô', 'Đầu cốt giắc nối', 'Ống co nhiệt']],
    ['Vina Cement Plant 2', 'Hải Phòng', ['CK07', 'DI11', 'CK04'], ['Phụ tùng máy nghiền', 'Động cơ điện công suất lớn', 'Kết cấu thép băng tải']],
    ['GreenTower Commercial Center', 'TP.HCM', ['DI13', 'DI09'], ['Hệ thống HVAC tòa nhà', 'Tủ bảng điện phân phối', 'Thang máng cáp']],
    ['Fujiya Home Appliances VN', 'Hưng Yên', ['CK02', 'DI12', 'CK05'], ['Khuôn ép nhựa', 'Chi tiết dập tấm vỏ máy', 'Bo mạch điều khiển']],
    ['Baltic Marine Shipyard VN', 'Hải Phòng', ['CK04', 'CK03', 'CK06'], ['Kết cấu thép vỏ tàu', 'Chân vịt đúc đồng', 'Phun cát sơn chống ăn mòn']],
    ['Saigon Water Treatment Co', 'TP.HCM', ['CK07', 'DI09', 'DI11'], ['Tủ điện điều khiển bơm', 'Động cơ biến tần', 'Bồn bể inox']],
    ['Kinto Robotics Assembly', 'Bắc Ninh', ['CK08', 'CK01'], ['Đồ gá gia công CNC', 'Cụm cơ cấu tự động', 'Robot hàn']],
    ['Lotus Textile Machinery', 'Đồng Nai', ['CK07', 'CK01'], ['Phụ tùng máy dệt gia công CNC', 'Bánh răng', 'Trục thép']],
    ['Hyosan Transformer Vina', 'Đồng Nai', ['DI11', 'CK05', 'DI10'], ['Lá thép kỹ thuật điện dập', 'Vỏ máy biến áp hàn tấm', 'Dây đồng điện từ']],
    ['Danang Port Logistics', 'Đà Nẵng', ['CK04', 'CK07'], ['Kết cấu thép kho bãi', 'Thiết bị nâng hạ', 'Băng tải']],
    ['Meridian Medical Devices', 'TP.HCM', ['CK01', 'CK06', 'DI12'], ['Chi tiết inox y tế gia công CNC', 'Đánh bóng điện hóa', 'Linh kiện điện tử']],
    ['Arcadia Data Center VN', 'TP.HCM', ['DI13', 'DI09', 'DI14'], ['Hệ thống làm mát chính xác', 'Tủ điện ATS', 'Điện mặt trời áp mái']]
  ];

  const SUP_PREFIX = ['Cơ khí', 'Kỹ thuật', 'Công nghiệp', 'Điện', 'Cơ điện', 'Chế tạo'];
  const SUP_NAMES = ['Tân Phát', 'Hưng Long', 'Đại Việt', 'Minh Trí', 'An Khang', 'Phú Thịnh', 'Bảo Tín', 'Thành Công', 'Việt Hàn', 'Nam Sơn',
    'Hoàng Gia', 'Sao Mai', 'Trường Hải', 'Phúc Lộc', 'Đông Á', 'Kim Ngân', 'Quang Minh', 'Thiên Phú', 'Hòa Bình', 'Tiến Đạt',
    'Lạc Hồng', 'Sông Đà', 'Vạn Xuân', 'Nhật Quang', 'Gia Định', 'Bình Minh', 'Hải Âu', 'Tân Tiến', 'Khải Hoàn', 'Đức Thành',
    'Thịnh Vượng', 'Mê Kông', 'Tràng An', 'Ánh Dương', 'Phương Nam', 'Trí Tín', 'Cửu Long', 'Hùng Vương', 'Bến Thành', 'Sài Gòn Mới'];
  const PRODUCTS = {
    CK01: ['Trục thép gia công CNC', 'Bánh răng', 'Đồ gá gia công CNC', 'Chi tiết inox gia công CNC', 'Bạc lót đồng'],
    CK02: ['Khuôn ép nhựa', 'Khuôn dập liên hoàn', 'Khuôn đúc áp lực'],
    CK03: ['Vỏ bơm gang đúc', 'Chân vịt đúc đồng', 'Phôi rèn thép'],
    CK04: ['Kết cấu thép nhà xưởng', 'Kết cấu thép băng tải', 'Bu lông neo cường độ cao', 'Giá đỡ pin mặt trời'],
    CK05: ['Chi tiết dập tấm', 'Hàn tấm thép dày', 'Vỏ tủ điện sắt sơn tĩnh điện', 'Lá thép kỹ thuật điện dập'],
    CK06: ['Mạ kẽm chi tiết', 'Nhiệt luyện tôi cao tần', 'Sơn tĩnh điện khung', 'Phun cát sơn chống ăn mòn', 'Đánh bóng điện hóa'],
    CK07: ['Băng tải inox thực phẩm', 'Máy chiết rót tự động', 'Phụ tùng máy nghiền', 'Thiết bị nâng hạ', 'Bồn bể inox'],
    CK08: ['Robot gắp sản phẩm', 'Cụm cơ cấu tự động', 'Robot hàn', 'Hệ thống PLC SCADA'],
    DI09: ['Tủ điện hợp bộ trung thế', 'Tủ bảng điện phân phối', 'Tủ điện điều khiển bơm', 'Tủ điện ATS'],
    DI10: ['Cáp điện DC năng lượng mặt trời', 'Dây điện ô tô', 'Thang máng cáp', 'Đầu cốt giắc nối', 'Dây đồng điện từ'],
    DI11: ['Động cơ điện 3 pha', 'Động cơ biến tần', 'Máy biến áp phân phối', 'Động cơ điện công suất lớn'],
    DI12: ['Bo mạch PCB lắp ráp', 'Bo mạch điều khiển', 'Linh kiện điện tử thụ động'],
    DI13: ['Hệ thống HVAC tòa nhà', 'Hệ thống làm mát chính xác', 'Thi công M&E nhà xưởng'],
    DI14: ['Điện mặt trời áp mái', 'Biến tần hòa lưới', 'Giải pháp tiết kiệm năng lượng']
  };
  const CERTS = ['ISO 9001:2015', 'ISO 14001:2015', 'IATF 16949', 'ISO 45001', 'ISO 13485', 'ISO 3834 (hàn)'];
  const MACHINES = ['Máy CNC 5 trục', 'Máy tiện CNC', 'Máy phay đứng', 'Máy chấn tôn 200 tấn', 'Máy dập 300 tấn', 'Máy cắt laser fiber 6kW',
    'Robot hàn', 'Lò nhiệt luyện chân không', 'Máy đo CMM', 'Dây chuyền sơn tĩnh điện', 'Máy SMT', 'Máy ép nhựa 450 tấn'];
  const PEOPLE = ['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Hoàng Cường', 'Phạm Minh Đức', 'Võ Thị Hạnh', 'Đặng Quốc Huy', 'Bùi Thu Lan', 'Huỳnh Tấn Lộc',
    'Ngô Thanh Mai', 'Đỗ Văn Nam', 'Hồ Thị Oanh', 'Dương Minh Phúc', 'Lý Gia Quân', 'Mai Thị Thu', 'Trịnh Văn Sơn', 'Phan Ngọc Trâm'];
  const SREG = ['TP.HCM', 'TP.HCM', 'TP.HCM', 'Đồng Nai', 'Tây Ninh', 'Bắc Ninh', 'Hà Nội', 'Hải Phòng', 'Đà Nẵng', 'Hưng Yên'];

  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function sample(r, arr, n) { const a = arr.slice(); const out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; }
  function slug(s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ''); }

  function build() {
    const r = rng(20261208);
    const codes = Object.keys(PRODUCTS);
    const companies = [];
    BUYERS.forEach(function (b, i) {
      const id = 'B' + String(i + 1).padStart(2, '0');
      companies.push({ id: id, type: 'buyer', name: 'Công ty TNHH ' + b[0], taxId: '03' + String(10000000 + i * 7919).slice(0, 8),
        rep: pick(r, PEOPLE), title: pick(r, ['Trưởng phòng Mua hàng', 'Giám đốc Chuỗi cung ứng', 'Kỹ sư Nội địa hoá', 'Quản lý Mua hàng']),
        email: 'muahang@' + slug(b[0]).slice(0, 14) + '.demo', phone: '09' + String(10000000 + i * 4111).slice(0, 8),
        region: b[1], industries: b[2], needs: b[3], products: [], certs: [], machines: [], capacity: '',
        profileUrl: '', status: 'approved', fdi: i % 3 !== 2, createdAt: '2026-11-0' + (1 + (i % 9)) });
    });
    for (let i = 0; i < 40; i++) {
      const id = 'S' + String(i + 1).padStart(2, '0');
      const main = codes[i % codes.length];
      const inds = [main].concat(sample(r, codes.filter(function (c) { return c !== main; }), r() < 0.6 ? 1 : 2));
      const products = [];
      inds.forEach(function (c, k) { sample(r, PRODUCTS[c], k === 0 ? 3 : 1).forEach(function (p) { if (products.indexOf(p) < 0) products.push(p); }); });
      const name = SUP_NAMES[i];
      companies.push({ id: id, type: 'supplier', name: 'Công ty TNHH ' + pick(r, SUP_PREFIX) + ' ' + name, taxId: '03' + String(20000000 + i * 6007).slice(0, 8),
        rep: pick(r, PEOPLE), title: pick(r, ['Giám đốc', 'Phó Giám đốc Kinh doanh', 'Trưởng phòng Kinh doanh']),
        email: 'kinhdoanh@' + slug(name) + '.demo', phone: '08' + String(10000000 + i * 3571).slice(0, 8),
        region: pick(r, SREG), industries: inds, needs: [], products: products,
        certs: sample(r, CERTS, 1 + Math.floor(r() * 2)), machines: sample(r, MACHINES, 2 + Math.floor(r() * 3)),
        capacity: (20 + Math.floor(r() * 180)) + ' nhân sự, xưởng ' + (1 + Math.floor(r() * 9)) * 1000 + ' m²',
        profileUrl: 'https://example.com/ho-so-nang-luc/' + slug(name) + '.pdf', status: i < 37 ? 'approved' : 'pending',
        createdAt: '2026-11-' + String(10 + (i % 18)).padStart(2, '0') });
    }

    const rfqs = [];
    companies.filter(function (c) { return c.type === 'buyer'; }).forEach(function (b, i) {
      b.needs.slice(0, i % 2 ? 1 : 2).forEach(function (n, k) {
        const cat = Object.keys(PRODUCTS).find(function (c) { return PRODUCTS[c].indexOf(n) >= 0; }) || b.industries[0];
        rfqs.push({ id: 'R' + String(rfqs.length + 1).padStart(3, '0'), buyerId: b.id, category: cat, title: n,
          desc: 'Cần nhà cung cấp ổn định cho ' + n.toLowerCase() + ', giao hàng theo đợt, có kiểm tra chất lượng đầu vào.',
          qty: (k ? 500 : 2000) + i * 50 + ' cái/tháng', standard: pick(r, ['Theo bản vẽ, dung sai ±0,02 mm', 'ISO 9001, có CO/CQ', 'JIS / tương đương', 'IEC 61439', 'RoHS']),
          deadline: '2027-01-' + String(10 + (i % 18)).padStart(2, '0'), status: 'open', createdAt: '2026-11-' + String(15 + (i % 10)) });
      });
    });

    // Sự kiện + đăng ký + cặp kết nối đã chấp nhận (để demo xếp lịch ngay)
    const event = { id: 'E1', name: 'Supplier Day Cơ khí – Điện 2027', date: '2027-01-21', venue: 'Trung tâm Hội nghị (địa điểm mẫu), TP.HCM',
      desc: 'Ngày kết nối cung – cầu 1:1 giữa nhà máy/FDI và doanh nghiệp cơ khí – điện hội viên.',
      accessCode: 'B2B2027', status: 'open',
      config: { quotaPerBuyer: 10, slotMin: 20, maxBusyRatio: 0.8, autoDraftDaysBefore: 3, autoSend: false,
        days: [{ date: '2027-01-21', start: '08:30', end: '16:30', breaks: [{ start: '11:30', end: '13:00' }, { start: '14:40', end: '15:00' }] }] } };
    const regs = [];
    companies.forEach(function (c, i) {
      if (c.status !== 'approved' && i % 2) return;
      const st = i % 13 === 5 ? 'pending' : (i % 17 === 9 ? 'rejected' : 'approved');
      regs.push({ id: 'G' + String(regs.length + 1).padStart(3, '0'), eventId: 'E1', companyId: c.id, role: c.type, status: st,
        reason: st === 'rejected' ? 'Ngành hàng chưa phù hợp chủ đề sự kiện' : '', ticket: 'TK' + (100000 + i * 7331).toString(36).toUpperCase(),
        checkedInAt: null, createdAt: '2026-12-0' + (1 + (i % 7)) });
    });
    const E = root.Engine || (typeof require !== 'undefined' ? require('./engine.js') : null);
    const connections = [];
    const approvedIds = new Set(regs.filter(function (g) { return g.status === 'approved'; }).map(function (g) { return g.companyId; }));
    companies.filter(function (c) { return c.type === 'buyer'; }).forEach(function (b) {
      E.suggest(b, companies, rfqs, { min: 40, limit: 14 }).forEach(function (s, k) {
        const both = k < 11 && approvedIds.has(b.id) && approvedIds.has(s.company.id);
        connections.push({ id: 'C' + String(connections.length + 1).padStart(4, '0'), buyerId: b.id, supplierId: s.company.id, score: s.score.total,
          buyerAccepted: both || k % 3 === 0, supplierAccepted: both || k % 4 === 1, initiator: k % 2 ? 'supplier' : 'buyer', eventId: 'E1', createdAt: '2026-12-05' });
      });
    });
    const quotes = rfqs.slice(0, 12).map(function (q, i) {
      const s = companies.filter(function (c) { return c.type === 'supplier' && c.industries.indexOf(q.category) >= 0; })[i % 2] ||
        companies.find(function (c) { return c.type === 'supplier'; });
      return { id: 'Q' + String(i + 1).padStart(3, '0'), rfqId: q.id, supplierId: s.id, price: (15 + i * 3) * 1000 + ' đ/cái (sơ bộ)',
        leadTime: (7 + i) + ' ngày', note: 'Đã có kinh nghiệm sản xuất mặt hàng tương tự, có thể gửi mẫu.', status: 'sent', createdAt: '2026-12-0' + (1 + i % 7) };
    });
    return { companies: companies, rfqs: rfqs, quotes: quotes, events: [event], registrations: regs, connections: connections, meetings: [] };
  }

  const api = { build: build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Seed = api;
})(typeof window !== 'undefined' ? window : globalThis);
