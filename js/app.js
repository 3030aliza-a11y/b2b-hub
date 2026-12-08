/* B2B HUB — giao diện (SPA hash router). Dữ liệu chỉ qua Store, thuật toán qua Engine. */
(function () {
  'use strict';
  const E = window.Engine, S = window.Store;
  const $ = function (s) { return document.querySelector(s); };
  const esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  const STATUS = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', revoked: 'Thu hồi' };
  const ROLE = { buyer: 'Buyer', supplier: 'Supplier', admin: 'Ban tổ chức' };
  const ADMIN_EMAIL = 'btc@b2bhub.demo';
  let lastRun = null, loginState = {}, liveOpen = false, camStream = null, modalHandler = null;

  // ---------- tiện ích ----------
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  function fmtDate(d) { if (!d) return ''; const p = String(d).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : d; }
  function me() {
    const s = S.session.get(); if (!s) return null;
    if (s.role === 'admin') return { role: 'admin', name: 'Ban tổ chức' };
    const c = S.get('companies', s.companyId); return c ? { role: c.type, company: c, name: c.name } : null;
  }
  function ev() { return S.list('events')[0]; }
  function co(id) { return S.get('companies', id) || { id: id, name: id, industries: [], products: [], needs: [] }; }
  function short(name) { return String(name).replace(/^Công ty (TNHH|CP|Cổ phần)\s*/i, ''); }
  function chips(codes, cls) { return (codes || []).map(function (c) { return '<span class="chip ' + (cls || '') + '">' + esc(E.industryName(c)) + '</span>'; }).join(''); }
  function tags(arr, cls) { return (arr || []).map(function (c) { return '<span class="chip ' + (cls || 'gray') + '">' + esc(c) + '</span>'; }).join(''); }
  function st(s) { return '<span class="st ' + s + '">' + (STATUS[s] || s) + '</span>'; }
  function scoreBadge(n) { return '<span class="score ' + (n >= 70 ? 'hi' : n < 50 ? 'lo' : '') + '">' + n + '</span>'; }
  function conn(b, s) { return S.list('connections').find(function (c) { return c.buyerId === b && c.supplierId === s; }); }
  function mutual(c) { return c && c.buyerAccepted && c.supplierAccepted && !c.declined; }
  function myReg(cid) { const e = ev(); return S.list('registrations').find(function (g) { return g.eventId === e.id && g.companyId === cid; }); }
  function indOptions(sel) { return '<option value="">Tất cả nhóm ngành</option>' + E.INDUSTRIES.map(function (i) { return '<option value="' + i.code + '"' + (sel === i.code ? ' selected' : '') + '>' + esc(i.name) + '</option>'; }).join(''); }
  function regOptions(sel, all) { return (all ? '<option value="">Mọi khu vực</option>' : '') + Object.keys(E.REGIONS).map(function (r) { return '<option' + (sel === r ? ' selected' : '') + '>' + r + '</option>'; }).join(''); }
  function splitList(s) { return String(s || '').split(/[;\n]/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function qrSvg(text) {
    if (!window.qrcode) return '<div class="lock">Không tải được thư viện QR (cần mạng). Mã vé: ' + esc(text) + '</div>';
    const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2 });
  }
  function ticketText(g) { return 'B2BHUB|' + g.eventId + '|' + g.ticket; }
  function eventMeetings() { const e = ev(); return S.list('meetings', function (m) { return m.eventId === e.id; }); }
  function approvedIds(role) { const e = ev(); return S.list('registrations', function (g) { return g.eventId === e.id && g.status === 'approved' && (!role || g.role === role); }).map(function (g) { return g.companyId; }); }
  function openModal(html, handler) { $('#modalBody').innerHTML = html; modalHandler = handler || null; const d = $('#modal'); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  function closeModal() { const d = $('#modal'); if (d.close) d.close(); else d.removeAttribute('open'); }
  function askReason(title, cb) {
    openModal('<h2>' + esc(title) + '</h2><label>Lý do (bắt buộc)</label><textarea name="reason" rows="3" required></textarea>' +
      '<div class="row" style="margin-top:12px"><button class="btn red" type="submit">Xác nhận</button><button class="btn light" type="button" data-act="modal-close">Huỷ</button></div>',
      function (fd) { cb(fd.get('reason')); });
  }
  function need(role) {
    const u = me();
    if (!u) return '<div class="card empty"><h2>Cần đăng nhập</h2><p>Đăng nhập bằng email hoặc số điện thoại để dùng chức năng này.</p><a class="btn" href="#/login">Đăng nhập</a></div>';
    if (role && u.role !== role) return '<div class="card empty"><h2>Không có quyền</h2><p>Trang này dành cho ' + ROLE[role] + '.</p></div>';
    return '';
  }

  // ---------- trang ----------
  const views = {};

  views.home = function () {
    const u = me(), e = ev();
    const cs = S.list('companies', function (c) { return c.status === 'approved'; });
    const rfqs = S.list('rfqs', function (r) { return r.status === 'open'; });
    const m = S.list('connections').filter(mutual).length;
    return '<section class="hero"><span class="tag">HAMEE vận hành</span><h1>Sàn kết nối giao thương Cơ khí – Điện</h1>' +
      '<p>Nhà máy, doanh nghiệp FDI tìm nhà cung cấp cơ khí – điện nội địa: đăng nhu cầu mua, nhận gợi ý đối tác phù hợp, gặp 1:1 tại Supplier Day.</p>' +
      '<div class="row">' + (u ? '<a class="btn red" href="#/match">Xem gợi ý kết nối</a>' : '<a class="btn red" href="#/login">Đăng nhập / Đăng ký</a>') +
      '<a class="btn ghost" href="#/event">Supplier Day</a></div></section>' +
      '<div class="grid g4" style="margin-bottom:16px">' +
      kpi(cs.filter(function (c) { return c.type === 'buyer'; }).length, 'Buyer (nhà máy, FDI)') +
      kpi(cs.filter(function (c) { return c.type === 'supplier'; }).length, 'Supplier cơ khí – điện') +
      kpi(rfqs.length, 'Nhu cầu mua đang mở') + kpi(m, 'Cặp đã kết nối', 'red') + '</div>' +
      '<div class="grid g2"><div class="card"><div class="row between"><h2>Nhu cầu mua mới</h2><a href="#/rfq">Xem tất cả</a></div><div class="list">' +
      rfqs.slice(-5).reverse().map(rfqItem).join('') + '</div></div>' +
      '<div class="card"><h2>' + esc(e.name) + '</h2><p class="muted">' + fmtDate(e.date) + ' · ' + esc(e.venue) + '</p><p>' + esc(e.desc) + '</p>' +
      '<p class="small muted">Gặp 1:1 mỗi buổi ' + e.config.slotMin + ' phút · mỗi Buyer tối đa ' + e.config.quotaPerBuyer + ' nhà cung cấp</p>' +
      '<a class="btn" href="#/event">Đăng ký tham dự</a></div></div>' +
      '<div class="card"><h2>14 nhóm ngành</h2>' + chips(E.INDUSTRIES.map(function (i) { return i.code; })) + '</div>';
  };
  function kpi(n, label, cls) { return '<div class="kpi ' + (cls || '') + '"><b>' + n + '</b><span>' + label + '</span></div>'; }
  function rfqItem(r) {
    const b = co(r.buyerId), n = S.list('quotes', function (q) { return q.rfqId === r.id; }).length;
    return '<a class="item" href="#/rfq/' + r.id + '" style="color:inherit"><div class="grow"><h3>' + esc(r.title) + '</h3>' +
      '<div class="small muted">' + esc(short(b.name)) + ' · ' + esc(b.region || '') + ' · hạn ' + fmtDate(r.deadline) + '</div>' +
      chips([r.category]) + (r.status !== 'open' ? '<span class="chip red">Đã đóng</span>' : '') + '</div><span class="small muted">' + n + ' quan tâm</span></a>';
  }

  views.login = function () {
    const u = me();
    if (u) return '<div class="card empty"><h2>Bạn đã đăng nhập</h2><p>' + esc(u.name) + ' (' + ROLE[u.role] + ')</p><a class="btn" href="#/profile">Hồ sơ</a></div>';
    if (loginState.step === 'register') return registerForm();
    return '<div class="card" style="max-width:440px;margin:0 auto"><h1>Đăng nhập</h1>' +
      (loginState.step !== 'otp' ?
        '<form data-form="login-send"><label>Email hoặc số điện thoại</label><input name="contact" required placeholder="vd muahang@congty.vn hoặc 09xxxxxxxx" value="' + esc(loginState.contact || '') + '">' +
        '<button class="btn" style="width:100%;margin-top:12px" type="submit">Gửi mã OTP</button></form>'
        : '<form data-form="login-verify"><p class="small">Đã gửi mã đến <b>' + esc(loginState.contact) + '</b>.</p>' +
        '<div class="lock">Bản demo không gửi email/SMS thật. Mã của bạn: <b>' + loginState.code + '</b></div>' +
        '<label>Mã OTP 6 số</label><input name="code" inputmode="numeric" maxlength="6" required autofocus>' +
        '<label class="check"><input type="checkbox" name="trust" checked> Tin tưởng thiết bị này trong 30 ngày</label>' +
        '<button class="btn" style="width:100%;margin-top:12px" type="submit">Xác nhận</button>' +
        '<button class="btn light sm" style="margin-top:8px" type="button" data-act="login-back">Đổi email/số điện thoại</button></form>') +
      '<hr style="border:0;border-top:1px solid var(--line);margin:18px 0"><p class="small muted">Vào nhanh tài khoản mẫu (demo):</p><div class="row">' +
      '<button class="btn ghost sm" data-act="quick" data-id="B01">Buyer mẫu</button><button class="btn ghost sm" data-act="quick" data-id="S01">Supplier mẫu</button>' +
      '<button class="btn red sm" data-act="quick" data-id="admin">Ban tổ chức</button></div></div>';
  };
  function registerForm() {
    const contact = loginState.contact || '', isMail = contact.indexOf('@') > 0;
    return '<div class="card" style="max-width:640px;margin:0 auto"><h1>Đăng ký hồ sơ doanh nghiệp</h1><p class="muted small">Chưa có hồ sơ cho ' + esc(contact) + '. Hồ sơ mới sẽ ở trạng thái Chờ duyệt.</p>' +
      '<form data-form="register"><label>Bạn là</label><select name="type"><option value="supplier">Supplier – doanh nghiệp cung cấp</option><option value="buyer">Buyer – nhà máy/doanh nghiệp cần mua</option></select>' +
      '<label>Tên công ty</label><input name="name" required><div class="grid g2"><div><label>Mã số thuế</label><input name="taxId" required></div><div><label>Khu vực</label><select name="region">' + regOptions('TP.HCM') + '</select></div></div>' +
      '<div class="grid g2"><div><label>Người đại diện</label><input name="rep" required></div><div><label>Chức vụ</label><input name="title"></div></div>' +
      '<div class="grid g2"><div><label>Email</label><input name="email" type="email" value="' + (isMail ? esc(contact) : '') + '"></div><div><label>Điện thoại</label><input name="phone" value="' + (!isMail ? esc(contact) : '') + '"></div></div>' +
      '<label>Nhóm ngành (chọn 1–3)</label><div class="grid g2">' + E.INDUSTRIES.map(function (i) { return '<label class="check"><input type="checkbox" name="ind" value="' + i.code + '"> ' + esc(i.name) + '</label>'; }).join('') + '</div>' +
      '<label>Sản phẩm chủ lực (Supplier) / Sản phẩm cần mua (Buyer) — mỗi dòng một mục</label><textarea name="items" rows="3"></textarea>' +
      '<button class="btn" style="margin-top:12px" type="submit">Gửi đăng ký</button> <button class="btn light" type="button" data-act="login-back">Quay lại</button></form></div>';
  }

  views.directory = function (p, q) {
    const type = q.type === 'buyer' ? 'buyer' : 'supplier';
    const kw = E.norm(q.q || '');
    let list = S.list('companies', function (c) { return c.type === type && c.status === 'approved'; });
    if (q.ind) list = list.filter(function (c) { return c.industries.indexOf(q.ind) >= 0; });
    if (q.reg) list = list.filter(function (c) { return c.region === q.reg; });
    if (kw) list = list.filter(function (c) { return E.norm([c.name, c.products.join(' '), c.needs.join(' '), c.certs.join(' ')].join(' ')).indexOf(kw) >= 0; });
    return '<h1>Danh bạ doanh nghiệp</h1><div class="tabs"><a class="' + (type === 'supplier' ? 'on' : '') + '" href="#/directory?type=supplier">Supplier</a><a class="' + (type === 'buyer' ? 'on' : '') + '" href="#/directory?type=buyer">Buyer</a></div>' +
      '<form class="filters" data-form="dir-filter"><input type="hidden" name="type" value="' + type + '"><input name="q" placeholder="Tìm tên, sản phẩm, chứng nhận…" value="' + esc(q.q || '') + '">' +
      '<select name="ind" data-submit>' + indOptions(q.ind) + '</select><select name="reg" data-submit>' + regOptions(q.reg, true) + '</select></form>' +
      '<p class="small muted">' + list.length + ' doanh nghiệp</p><div class="grid g2">' +
      (list.map(function (c) {
        return '<a class="card" href="#/company/' + c.id + '" style="color:inherit;margin:0"><h3>' + esc(short(c.name)) + '</h3><div class="small muted">' + esc(c.region) + (c.fdi ? ' · FDI' : '') + (c.certs.length ? ' · ' + esc(c.certs.join(', ')) : '') + '</div>' +
          chips(c.industries) + '<div class="small" style="margin-top:4px">' + esc((type === 'supplier' ? c.products : c.needs).slice(0, 4).join(' · ')) + '</div></a>';
      }).join('') || '<div class="empty">Không có kết quả phù hợp.</div>') + '</div>';
  };

  views.company = function (p) {
    const c = S.get('companies', p[0]); if (!c) return '<div class="card empty">Không tìm thấy doanh nghiệp.</div>';
    const u = me();
    let rel = '', contactOk = u && (u.role === 'admin' || (u.company && u.company.id === c.id));
    if (u && u.company && u.company.type !== c.type) {
      const b = c.type === 'buyer' ? c : u.company, s = c.type === 'buyer' ? u.company : c;
      const sc = E.score(b, s, S.list('rfqs', function (r) { return r.buyerId === b.id && r.status === 'open'; }));
      const cn = conn(b.id, s.id);
      contactOk = contactOk || mutual(cn);
      rel = '<div class="card"><div class="row">' + scoreBadge(sc.total) + '<div class="grow"><b>Mức phù hợp với bạn</b><div class="small muted">' + esc(sc.reasons.join(' · ') || 'Ít điểm chung') + '</div></div></div>' +
        '<div style="margin-top:10px">' + connButton(cn, c.id, u) + '</div></div>';
    }
    const rf = c.type === 'buyer' ? S.list('rfqs', function (r) { return r.buyerId === c.id; }) : [];
    return '<div class="card"><div class="row between"><div><h1>' + esc(c.name) + '</h1><div class="muted small">' + ROLE[c.type] + ' · ' + esc(c.region) + (c.fdi ? ' · Doanh nghiệp FDI' : '') + ' · MST ' + esc(c.taxId) + '</div></div>' + st(c.status) + '</div>' +
      chips(c.industries) + '</div>' + rel +
      '<div class="grid g2"><div class="card"><h2>' + (c.type === 'supplier' ? 'Sản phẩm chủ lực' : 'Sản phẩm cần mua') + '</h2>' + tags(c.type === 'supplier' ? c.products : c.needs, ' ') +
      (c.type === 'supplier' ? '<h3 style="margin-top:12px">Năng lực</h3><p>' + esc(c.capacity || '—') + '</p><h3>Máy móc chính</h3>' + tags(c.machines) + '<h3 style="margin-top:12px">Chứng nhận</h3>' + (tags(c.certs, 'red') || '—') +
        (c.profileUrl ? '<p><a href="' + esc(c.profileUrl) + '" target="_blank" rel="noopener">Hồ sơ năng lực (PDF) ↗</a></p>' : '') : '') + '</div>' +
      '<div class="card"><h2>Liên hệ</h2>' + (contactOk ? '<p><b>' + esc(c.rep) + '</b> – ' + esc(c.title) + '<br>' + esc(c.email) + '<br>' + esc(c.phone) + '</p>'
        : '<div class="lock">Thông tin liên hệ chỉ mở khi <b>hai bên cùng chấp nhận</b> kết nối.</div>') +
      (rf.length ? '<h3 style="margin-top:14px">Nhu cầu mua</h3><div class="list">' + rf.map(rfqItem).join('') + '</div>' : '') + '</div></div>';
  };
  function connButton(cn, otherId, u) {
    if (!cn || cn.declined && !mutual(cn)) return cn && cn.declined ? '<span class="st rejected">Đã từ chối</span>' : '<button class="btn" data-act="connect" data-id="' + otherId + '">Gửi yêu cầu kết nối</button>';
    if (mutual(cn)) return '<span class="st ok">Đã kết nối – mở liên hệ</span>';
    const mine = u.role === 'buyer' ? cn.buyerAccepted : cn.supplierAccepted;
    if (mine) return '<span class="st pending">Đã gửi, chờ đối tác chấp nhận</span>';
    return '<div class="row"><button class="btn" data-act="conn-accept" data-id="' + cn.id + '">Chấp nhận kết nối</button><button class="btn light" data-act="conn-decline" data-id="' + cn.id + '">Từ chối</button></div>';
  }

  views.rfq = function (p, q) {
    if (p[0]) return rfqDetail(p[0]);
    const u = me();
    let list = S.list('rfqs').reverse();
    if (q.ind) list = list.filter(function (r) { return r.category === q.ind; });
    if (q.mine && u && u.company) list = list.filter(function (r) { return r.buyerId === u.company.id; });
    return '<div class="row between"><h1>Nhu cầu mua (RFQ)</h1>' + (u && u.role === 'buyer' ? '<button class="btn red" data-act="rfq-new">+ Đăng nhu cầu</button>' : '') + '</div>' +
      '<form class="filters" data-form="rfq-filter"><select name="ind" data-submit style="grid-column:1/-1">' + indOptions(q.ind) + '</select></form>' +
      '<div class="card list">' + (list.map(rfqItem).join('') || '<div class="empty">Chưa có nhu cầu.</div>') + '</div>';
  };
  function rfqDetail(id) {
    const r = S.get('rfqs', id); if (!r) return '<div class="card empty">Không tìm thấy RFQ.</div>';
    const u = me(), b = co(r.buyerId), quotes = S.list('quotes', function (x) { return x.rfqId === id; });
    const owner = u && (u.role === 'admin' || (u.company && u.company.id === r.buyerId));
    let side = '';
    if (owner) {
      side = '<div class="card"><h2>Nhà cung cấp quan tâm (' + quotes.length + ')</h2><div class="list">' + (quotes.map(function (x) {
        const s = co(x.supplierId), cn = conn(r.buyerId, x.supplierId);
        return '<div class="item"><div class="grow"><h3><a href="#/company/' + s.id + '">' + esc(short(s.name)) + '</a></h3><div class="small">Giá sơ bộ: <b>' + esc(x.price) + '</b> · Giao: ' + esc(x.leadTime) + '</div><div class="small muted">' + esc(x.note) + '</div></div>' +
          (mutual(cn) ? '<span class="st ok">Đã kết nối</span>' : (u.role === 'buyer' ? '<button class="btn sm" data-act="quote-accept" data-id="' + x.id + '">Chấp nhận kết nối</button>' : '')) + '</div>';
      }).join('') || '<div class="empty">Chưa có phản hồi.</div>') + '</div>' + (r.status === 'open' && u.role === 'buyer' ? '<button class="btn light sm" data-act="rfq-close" data-id="' + r.id + '">Đóng nhu cầu</button>' : '') + '</div>';
    } else if (u && u.role === 'supplier') {
      const mine = quotes.find(function (x) { return x.supplierId === u.company.id; });
      side = '<div class="card"><h2>Gửi quan tâm / báo giá sơ bộ</h2>' + (mine ? '<p><span class="st ok">Đã gửi</span> ' + esc(mine.price) + ' · ' + esc(mine.leadTime) + '</p>' :
        r.status !== 'open' ? '<p class="muted">Nhu cầu đã đóng.</p>' :
        '<form data-form="quote" data-id="' + r.id + '"><div class="grid g2"><div><label>Giá sơ bộ</label><input name="price" required placeholder="vd 25.000 đ/cái"></div><div><label>Thời gian giao</label><input name="leadTime" required placeholder="vd 15 ngày"></div></div>' +
        '<label>Ghi chú năng lực</label><textarea name="note" rows="3" placeholder="Kinh nghiệm, máy móc, chứng nhận liên quan…"></textarea><button class="btn" style="margin-top:10px" type="submit">Gửi quan tâm</button></form>') + '</div>';
    } else if (!u) side = '<div class="card"><a class="btn" href="#/login">Đăng nhập để gửi báo giá</a></div>';
    else side = '<div class="card muted">' + quotes.length + ' nhà cung cấp đã quan tâm.</div>';
    return '<p><a href="#/rfq">← Nhu cầu mua</a></p><div class="card"><h1>' + esc(r.title) + '</h1>' + chips([r.category]) + (r.status !== 'open' ? '<span class="chip red">Đã đóng</span>' : '') +
      '<p class="muted small">Đăng bởi <a href="#/company/' + b.id + '">' + esc(short(b.name)) + '</a> · ' + esc(b.region) + '</p><p>' + esc(r.desc) + '</p>' +
      '<div class="grid g3"><div><b>Số lượng</b><br>' + esc(r.qty) + '</div><div><b>Tiêu chuẩn</b><br>' + esc(r.standard) + '</div><div><b>Hạn chót</b><br>' + fmtDate(r.deadline) + '</div></div></div>' + side;
  }

  views.match = function () {
    const g = need(); if (g) return g;
    const u = me();
    if (u.role === 'admin') {
      const cs = S.list('connections');
      return '<h1>Kết nối (toàn sàn)</h1><div class="grid g4">' + kpi(cs.length, 'Yêu cầu kết nối') + kpi(cs.filter(mutual).length, 'Hai bên chấp nhận', 'red') +
        kpi(cs.filter(function (c) { return !mutual(c) && !c.declined; }).length, 'Đang chờ') + kpi(cs.filter(function (c) { return c.declined; }).length, 'Từ chối') + '</div>' +
        '<p style="margin-top:12px"><a class="btn" href="#/admin/lich">Sang xếp lịch gặp</a></p>';
    }
    const c = u.company, isB = c.type === 'buyer';
    const mine = S.list('connections', function (x) { return isB ? x.buyerId === c.id : x.supplierId === c.id; });
    const other = function (x) { return co(isB ? x.supplierId : x.buyerId); };
    const incoming = mine.filter(function (x) { return !x.declined && !mutual(x) && !(isB ? x.buyerAccepted : x.supplierAccepted); });
    const done = mine.filter(mutual);
    const sugg = E.suggest(c, S.list('companies'), S.list('rfqs')).filter(function (s) { const cn = conn(isB ? c.id : s.company.id, isB ? s.company.id : c.id); return !cn; });
    const row = function (o, right, sub) {
      return '<div class="item"><div class="grow"><h3><a href="#/company/' + o.id + '">' + esc(short(o.name)) + '</a></h3><div class="small muted">' + esc(o.region) + ' · ' + esc((isB ? o.products : o.needs).slice(0, 3).join(' · ')) + '</div>' + (sub || '') + '</div>' + right + '</div>';
    };
    return '<h1>Kết nối của tôi</h1>' + (c.status !== 'approved' ? '<div class="lock">Hồ sơ đang ' + STATUS[c.status] + ' — sau khi BTC duyệt, bạn mới xuất hiện trong gợi ý của đối tác.</div>' : '') +
      '<div class="card"><h2>Yêu cầu chờ bạn trả lời (' + incoming.length + ')</h2><div class="list">' + (incoming.map(function (x) { return row(other(x), connButton(x, other(x).id, u), '<span class="small">Điểm phù hợp ' + x.score + '</span>'); }).join('') || '<div class="empty">Không có yêu cầu mới.</div>') + '</div></div>' +
      '<div class="card"><h2>Đã kết nối (' + done.length + ')</h2><div class="list">' + (done.map(function (x) { const o = other(x); return row(o, '<span class="st ok">Đã mở liên hệ</span>', '<div class="small">' + esc(o.rep) + ' · ' + esc(o.phone) + ' · ' + esc(o.email) + '</div>'); }).join('') || '<div class="empty">Chưa có.</div>') + '</div></div>' +
      '<div class="card"><h2>Gợi ý cho bạn</h2><p class="small muted">Điểm = nhóm ngành (50) + từ khoá sản phẩm (35) + khu vực (15).</p><div class="list">' +
      (sugg.map(function (s) { return '<div class="item">' + scoreBadge(s.score.total) + '<div class="grow"><h3><a href="#/company/' + s.company.id + '">' + esc(short(s.company.name)) + '</a></h3><div class="small muted">' + esc(s.score.reasons.join(' · ')) + '</div></div><button class="btn sm" data-act="connect" data-id="' + s.company.id + '">Kết nối</button></div>'; }).join('') || '<div class="empty">Chưa có gợi ý mới — bổ sung sản phẩm/nhóm ngành trong hồ sơ.</div>') + '</div></div>' +
      '<div class="card"><h2>Đã gửi, chờ phản hồi</h2><div class="list">' + (mine.filter(function (x) { return !mutual(x) && !x.declined && (isB ? x.buyerAccepted : x.supplierAccepted); }).map(function (x) { return row(other(x), '<span class="st pending">Chờ</span>'); }).join('') || '<div class="empty">Không có.</div>') + '</div></div>';
  };

  views.event = function () {
    const e = ev(), u = me(), cfg = e.config;
    let body = '';
    if (!u) body = '<div class="card"><a class="btn" href="#/login">Đăng nhập để đăng ký tham dự</a></div>';
    else if (u.role === 'admin') body = '<div class="card"><a class="btn" href="#/admin">Vào trang quản trị sự kiện</a></div>';
    else {
      const g = myReg(u.company.id);
      if (!g) body = '<div class="card"><h2>Đăng ký tham dự</h2><p>Đăng ký với vai trò <b>' + ROLE[u.role] + '</b>. BTC sẽ duyệt trước khi cấp vé.</p><button class="btn red" data-act="event-register">Đăng ký</button></div>';
      else if (g.status !== 'approved') body = '<div class="card"><h2>Đăng ký của bạn</h2><p>' + st(g.status) + '</p>' + (g.reason ? '<p><b>Lý do:</b> ' + esc(g.reason) + '</p>' : '') + (g.status === 'pending' ? '<p class="muted">BTC đang xem xét hồ sơ.</p>' : '') + '</div>';
      else {
        const ms = eventMeetings().filter(function (m) { return (m.buyerId === u.company.id || m.supplierId === u.company.id); }).sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); });
        const sent = ms.filter(function (m) { return m.status === 'sent'; });
        body = '<div class="grid g2"><div class="card"><div class="ticket"><div class="small muted">VÉ THAM DỰ · ' + ROLE[u.role].toUpperCase() + '</div><h2>' + esc(short(u.company.name)) + '</h2><div class="qr">' + qrSvg(ticketText(g)) + '</div><div class="code">' + esc(g.ticket) + '</div>' +
          '<div class="small muted">' + (g.checkedInAt ? 'Đã check-in lúc ' + new Date(g.checkedInAt).toLocaleTimeString('vi-VN') : 'Đưa mã QR này tại quầy check-in') + '</div></div></div>' +
          '<div class="card"><h2>Lịch gặp 1:1 của tôi</h2>' + (sent.length ? '<div class="list">' + sent.map(function (m) { return meetingRow(m, u); }).join('') + '</div>'
            : '<div class="lock">' + (ms.length ? 'BTC đang hoàn thiện lịch (bản nháp ' + ms.length + ' buổi), sẽ gửi trước sự kiện.' : 'Chưa có lịch. Lịch chỉ xếp cho các cặp đã được hai bên chấp nhận kết nối.') + '</div>') + '</div></div>';
      }
    }
    return '<div class="card"><span class="chip red">Supplier Day</span><h1>' + esc(e.name) + '</h1><p class="muted">' + fmtDate(e.date) + ' · ' + esc(e.venue) + '</p><p>' + esc(e.desc) + '</p>' +
      '<div class="grid g3 small"><div><b>Khung giờ gặp</b><br>' + cfg.days.map(function (d) { return fmtDate(d.date) + ' ' + d.start + '–' + d.end; }).join('<br>') + '</div>' +
      '<div><b>Giờ nghỉ</b><br>' + cfg.days.map(function (d) { return d.breaks.map(function (b) { return b.start + '–' + b.end; }).join(', '); }).join('<br>') + '</div>' +
      '<div><b>Mỗi buổi</b><br>' + cfg.slotMin + ' phút · tối đa ' + cfg.quotaPerBuyer + ' NCC/Buyer</div></div></div>' + body;
  }
  function meetingRow(m, u) {
    const isB = u.role === 'buyer', o = co(isB ? m.supplierId : m.buyerId);
    return '<div class="item"><div style="min-width:64px"><b>' + m.start + '</b><div class="small muted">Bàn ' + m.table + '</div></div><div class="grow"><h3><a href="#/company/' + o.id + '">' + esc(short(o.name)) + '</a></h3>' +
      '<select data-change="result" data-id="' + m.id + '"><option value="">— Kết quả buổi gặp —</option>' + Object.keys(E.MEETING_RESULTS).map(function (k) { return '<option value="' + k + '"' + (m.result === k ? ' selected' : '') + '>' + E.MEETING_RESULTS[k] + '</option>'; }).join('') + '</select></div></div>';
  }

  views.profile = function () {
    const g = need(); if (g) return g;
    const u = me();
    if (u.role === 'admin') return '<div class="card"><h1>Ban tổ chức</h1><p>Đăng nhập với quyền quản trị (' + ADMIN_EMAIL + ').</p><div class="row"><a class="btn" href="#/admin">Quản trị</a><button class="btn light" data-act="logout">Đăng xuất</button></div></div>' +
      '<div class="card"><h2>Dữ liệu demo</h2><p class="small muted">Dữ liệu lưu trong trình duyệt (localStorage). Khôi phục để quay về dữ liệu mẫu ban đầu.</p><button class="btn red sm" data-act="reset">Khôi phục dữ liệu mẫu</button></div>';
    const c = u.company, isS = c.type === 'supplier';
    return '<div class="card"><div class="row between"><h1>Hồ sơ doanh nghiệp</h1>' + st(c.status) + '</div><form data-form="profile">' +
      '<label>Tên công ty</label><input name="name" value="' + esc(c.name) + '" required><div class="grid g2"><div><label>Mã số thuế</label><input name="taxId" value="' + esc(c.taxId) + '"></div><div><label>Khu vực</label><select name="region">' + regOptions(c.region) + '</select></div></div>' +
      '<div class="grid g2"><div><label>Người đại diện</label><input name="rep" value="' + esc(c.rep) + '"></div><div><label>Chức vụ</label><input name="title" value="' + esc(c.title) + '"></div></div>' +
      '<div class="grid g2"><div><label>Email</label><input name="email" value="' + esc(c.email) + '"></div><div><label>Điện thoại</label><input name="phone" value="' + esc(c.phone) + '"></div></div>' +
      '<label>Nhóm ngành</label><div class="grid g2">' + E.INDUSTRIES.map(function (i) { return '<label class="check"><input type="checkbox" name="ind" value="' + i.code + '"' + (c.industries.indexOf(i.code) >= 0 ? ' checked' : '') + '> ' + esc(i.name) + '</label>'; }).join('') + '</div>' +
      '<label>' + (isS ? 'Sản phẩm chủ lực' : 'Sản phẩm cần mua') + ' (mỗi dòng một mục)</label><textarea name="items" rows="4">' + esc((isS ? c.products : c.needs).join('\n')) + '</textarea>' +
      (isS ? '<label>Năng lực (nhân sự, diện tích xưởng…)</label><input name="capacity" value="' + esc(c.capacity) + '"><label>Máy móc chính (mỗi dòng một mục)</label><textarea name="machines" rows="3">' + esc(c.machines.join('\n')) + '</textarea>' +
        '<label>Chứng nhận (ISO 9001, IATF 16949…; mỗi dòng một mục)</label><textarea name="certs" rows="2">' + esc(c.certs.join('\n')) + '</textarea><label>Link hồ sơ năng lực (PDF/Drive)</label><input name="profileUrl" value="' + esc(c.profileUrl) + '">' : '') +
      '<div class="row" style="margin-top:14px"><button class="btn" type="submit">Lưu hồ sơ</button><a class="btn light" href="#/company/' + c.id + '">Xem trang công khai</a><button class="btn light" type="button" data-act="logout">Đăng xuất</button></div></form></div>';
  };

  // ---------- Bảng điều khiển công khai (mã truy cập) ----------
  views.live = function () {
    const e = ev();
    if (!liveOpen) return '<div class="card" style="max-width:420px;margin:0 auto"><h1>B2B Dashboard công khai</h1><p class="muted small">Nhập mã truy cập do BTC cung cấp (demo: ' + esc(e.accessCode) + ').</p><form data-form="live"><input name="code" required><button class="btn" style="margin-top:10px" type="submit">Xem</button></form></div>';
    const r = report();
    return '<h1>' + esc(e.name) + ' – trực tiếp</h1>' + reportKpis(r) + '<div class="card"><h2>Thành công theo ngành</h2>' + industryBars(r) + '</div>';
  };

  // ---------- Quản trị ----------
  const ADMIN_TABS = [['tong-quan', 'Dashboard'], ['dang-ky', 'Đăng ký'], ['ho-so', 'Hồ sơ DN'], ['lich', 'Lịch gặp'], ['checkin', 'Check-in QR'], ['ket-qua', 'Kết quả'], ['bao-cao', 'Báo cáo'], ['cau-hinh', 'Cấu hình']];
  views.admin = function (p, q) {
    const g = need('admin'); if (g) return g;
    const tab = p[0] || 'tong-quan';
    const fn = admin[tab] || admin['tong-quan'];
    return '<div class="tabs">' + ADMIN_TABS.map(function (t) { return '<a href="#/admin/' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>'; }).join('') + '</div>' + fn(q);
  };
  const admin = {};
  admin['tong-quan'] = function () {
    const e = ev(), regs = S.list('registrations', function (g) { return g.eventId === e.id; }), r = report();
    const pendC = S.list('companies', function (c) { return c.status === 'pending'; }).length;
    const draftAt = new Date(new Date(e.date).getTime() - e.config.autoDraftDaysBefore * 864e5);
    return '<h1>' + esc(e.name) + '</h1>' + reportKpis(r) +
      '<div class="grid g2" style="margin-top:14px"><div class="card"><h2>Việc cần làm</h2><div class="list">' +
      '<a class="item" href="#/admin/dang-ky?status=pending"><div class="grow">Đăng ký chờ duyệt</div><b>' + regs.filter(function (g) { return g.status === 'pending'; }).length + '</b></a>' +
      '<a class="item" href="#/admin/ho-so?status=pending"><div class="grow">Hồ sơ doanh nghiệp chờ duyệt</div><b>' + pendC + '</b></a>' +
      '<a class="item" href="#/admin/lich"><div class="grow">Cặp đã chấp nhận chưa có lịch</div><b>' + unscheduledPairs().length + '</b></a></div></div>' +
      '<div class="card"><h2>Tự động hoá lịch</h2><p class="small">Tự xếp lịch nháp trước sự kiện <b>' + e.config.autoDraftDaysBefore + ' ngày</b> (ngày ' + fmtDate(draftAt.toISOString()) + '). Tự gửi lịch: <b>' + (e.config.autoSend ? 'Bật' : 'Tắt') + '</b>.</p>' +
      '<p class="small muted">Bản demo không có máy chủ nên việc “tự động” chạy khi BTC mở trang sau mốc này; khi nối Apps Script sẽ dùng trigger theo giờ.</p><a class="btn sm" href="#/admin/cau-hinh">Sửa cấu hình</a> <a class="btn ghost sm" href="#/live">Dashboard công khai</a></div></div>';
  };
  admin['dang-ky'] = function (q) {
    const e = ev();
    let regs = S.list('registrations', function (g) { return g.eventId === e.id; });
    if (q.role) regs = regs.filter(function (g) { return g.role === q.role; });
    if (q.status) regs = regs.filter(function (g) { return g.status === q.status; });
    const sel = function (name, opts, v) { return '<select name="' + name + '" data-submit>' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (v === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
    return '<div class="row between"><h1>Đăng ký tham dự (' + regs.length + ')</h1><button class="btn sm" data-act="reg-bulk">Duyệt tất cả đang chờ</button></div>' +
      '<form class="filters" data-form="admin-filter" data-tab="dang-ky">' + sel('role', [['', 'Buyer + Supplier'], ['buyer', 'Buyer'], ['supplier', 'Supplier']], q.role) +
      sel('status', [['', 'Mọi trạng thái'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['revoked', 'Thu hồi']], q.status) + '</form>' +
      '<div class="tbl-wrap"><table><tr><th>Doanh nghiệp</th><th>Vai trò</th><th>Người đại diện</th><th>Sản phẩm cần mua / chủ lực</th><th>Ban chuyên ngành</th><th>Trạng thái</th><th></th></tr>' +
      regs.map(function (g) {
        const c = co(g.companyId);
        return '<tr><td><a href="#/company/' + c.id + '">' + esc(short(c.name)) + '</a><div class="small muted">MST ' + esc(c.taxId) + '</div></td><td>' + ROLE[g.role] + '</td><td>' + esc(c.rep) + '<div class="small muted">' + esc(c.title) + '</div></td>' +
          '<td class="small">' + esc((g.role === 'buyer' ? c.needs : c.products).slice(0, 3).join('; ')) + '</td><td>' + chips(c.industries.slice(0, 2)) + '</td><td>' + st(g.status) + (g.reason ? '<div class="small muted">' + esc(g.reason) + '</div>' : '') + '</td><td style="white-space:nowrap">' +
          (g.status !== 'approved' ? '<button class="btn sm" data-act="reg-approve" data-id="' + g.id + '">Duyệt</button> ' : '') +
          (g.status === 'pending' ? '<button class="btn light sm" data-act="reg-reject" data-id="' + g.id + '">Từ chối</button>' : '') +
          (g.status === 'approved' ? '<button class="btn light sm" data-act="reg-revoke" data-id="' + g.id + '">Thu hồi</button>' : '') + '</td></tr>';
      }).join('') + '</table></div>';
  };
  admin['ho-so'] = function (q) {
    let cs = S.list('companies');
    if (q.type) cs = cs.filter(function (c) { return c.type === q.type; });
    if (q.status) cs = cs.filter(function (c) { return c.status === q.status; });
    return '<div class="row between"><h1>Hồ sơ doanh nghiệp (' + cs.length + ')</h1><div class="row"><button class="btn ghost sm" data-act="tpl">Tải file Excel mẫu</button>' +
      '<label class="btn sm" style="margin:0">Nhập từ Excel<input type="file" accept=".xlsx,.xls,.csv" data-change="import" hidden></label><button class="btn light sm" data-act="export-companies">Xuất Excel</button></div></div>' +
      '<label class="check small"><input type="checkbox" id="importReg" checked> Khi nhập Excel: tự đăng ký vào sự kiện (trạng thái Đã duyệt)</label>' +
      '<form class="filters" data-form="admin-filter" data-tab="ho-so"><select name="type" data-submit><option value="">Buyer + Supplier</option><option value="buyer"' + (q.type === 'buyer' ? ' selected' : '') + '>Buyer</option><option value="supplier"' + (q.type === 'supplier' ? ' selected' : '') + '>Supplier</option></select>' +
      '<select name="status" data-submit><option value="">Mọi trạng thái</option><option value="pending"' + (q.status === 'pending' ? ' selected' : '') + '>Chờ duyệt</option><option value="approved"' + (q.status === 'approved' ? ' selected' : '') + '>Đã duyệt</option><option value="rejected"' + (q.status === 'rejected' ? ' selected' : '') + '>Từ chối</option></select></form>' +
      '<div class="tbl-wrap"><table><tr><th>Mã</th><th>Doanh nghiệp</th><th>Loại</th><th>Khu vực</th><th>Nhóm ngành</th><th>Chứng nhận</th><th>Trạng thái</th><th></th></tr>' +
      cs.map(function (c) {
        return '<tr><td>' + c.id + '</td><td><a href="#/company/' + c.id + '">' + esc(short(c.name)) + '</a></td><td>' + ROLE[c.type] + '</td><td>' + esc(c.region) + '</td><td>' + chips(c.industries.slice(0, 2)) + '</td><td class="small">' + esc(c.certs.join(', ')) + '</td><td>' + st(c.status) + (c.reason ? '<div class="small muted">' + esc(c.reason) + '</div>' : '') + '</td><td style="white-space:nowrap">' +
          (c.status !== 'approved' ? '<button class="btn sm" data-act="co-approve" data-id="' + c.id + '">Duyệt</button> ' : '') + (c.status === 'pending' ? '<button class="btn light sm" data-act="co-reject" data-id="' + c.id + '">Từ chối</button>' : '') + '</td></tr>';
      }).join('') + '</table></div>';
  };

  function acceptedPairs() {
    const ok = new Set(approvedIds());
    return S.list('connections').filter(function (c) { return mutual(c) && ok.has(c.buyerId) && ok.has(c.supplierId); });
  }
  function unscheduledPairs() {
    const has = new Set(eventMeetings().map(function (m) { return m.buyerId + '|' + m.supplierId; }));
    return acceptedPairs().filter(function (c) { return !has.has(c.buyerId + '|' + c.supplierId); });
  }
  admin.lich = function () {
    const e = ev(), cfg = e.config, slots = E.buildSlots(cfg), ms = eventMeetings();
    const errs = E.validate(ms, cfg), cap = E.capacities(cfg, slots.length);
    const buyers = approvedIds('buyer').map(co).sort(function (a, b) { return a.id.localeCompare(b.id); });
    const at = {}; ms.forEach(function (m) { at[m.buyerId + '@' + m.date + ' ' + m.start] = m; });
    const sent = ms.filter(function (m) { return m.status === 'sent'; }).length;
    let head = '<tr><th>Buyer (bàn)</th>', prevEnd = null;
    const cols = [];
    slots.forEach(function (s) { if (prevEnd && prevEnd !== s.start && cols.length) { cols.push({ brk: true, label: prevEnd + '–' + s.start }); } cols.push(s); prevEnd = s.end; });
    cols.forEach(function (c) { head += c.brk ? '<th class="small muted">Nghỉ</th>' : '<th>' + c.start + '</th>'; });
    head += '<th>Số buổi</th></tr>';
    const rows = buyers.map(function (b) {
      let n = 0;
      return '<tr><td><a href="#/company/' + b.id + '">' + esc(short(b.name)).slice(0, 26) + '</a></td>' + cols.map(function (c) {
        if (c.brk) return '<td><span class="cell brk"></span></td>';
        const m = at[b.id + '@' + c.key]; if (m) n++;
        return '<td><span class="cell ' + (m ? 'has' : '') + (m && m.manual ? ' man' : '') + '" data-act="cell" data-b="' + b.id + '" data-k="' + c.key + '">' + (m ? esc(short(co(m.supplierId).name)).slice(0, 14) : '+') + '</span></td>';
      }).join('') + '<td><b>' + n + '</b>/' + cap.buyer + '</td></tr>';
    }).join('');
    const uns = lastRun ? lastRun.unscheduled : [];
    return '<div class="row between"><h1>Lịch gặp 1:1 (Buyer Portal)</h1><div class="row noprint"><button class="btn red" data-act="sched-auto">Tự xếp lịch</button><button class="btn light sm" data-act="sched-clear">Xoá lịch nháp</button>' +
      '<button class="btn sm" data-act="sched-send">Gửi lịch</button><button class="btn light sm" data-act="export-schedule">Xuất Excel</button></div></div>' +
      '<div class="grid g4" style="margin-bottom:12px">' + kpi(acceptedPairs().length, 'Cặp đã chấp nhận (đủ điều kiện)') + kpi(ms.length, 'Buổi đã xếp') + kpi(unscheduledPairs().length, 'Cặp chưa có lịch', 'red') + kpi(sent + '/' + ms.length, 'Đã gửi lịch') + '</div>' +
      '<p class="small muted">' + slots.length + ' slot × ' + cfg.slotMin + ' phút · hạn mức ' + cap.buyer + ' NCC/Buyer · Supplier bận tối đa ' + cap.supplier + ' slot (' + Math.round(cfg.maxBusyRatio * 100) + '%). Ô viền đỏ = xếp tay (được giữ khi tự xếp lại). Bấm ô để thêm/sửa.</p>' +
      (errs.length ? '<div class="card" style="border-color:var(--red)"><b style="color:var(--red)">Phát hiện ' + errs.length + ' lỗi lịch:</b><ul class="small">' + errs.slice(0, 10).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : (ms.length ? '<p class="st ok">Kiểm tra: không trùng giờ, đúng khung giờ và hạn mức</p>' : '')) +
      '<div class="tbl-wrap sched"><table>' + head + rows + '</table></div>' +
      (uns.length ? '<div class="card" style="margin-top:12px"><h2>Không xếp được ở lần chạy gần nhất (' + uns.length + ')</h2><div class="list">' + uns.map(function (u) { return '<div class="item small"><div class="grow">' + esc(short(co(u.pair.buyerId).name)) + ' ↔ ' + esc(short(co(u.pair.supplierId).name)) + '</div><span class="muted">' + esc(u.reason) + '</span></div>'; }).join('') + '</div></div>' : '');
  };
  admin.checkin = function () {
    const e = ev(), regs = S.list('registrations', function (g) { return g.eventId === e.id && g.status === 'approved'; });
    const inn = regs.filter(function (g) { return g.checkedInAt; });
    return '<h1>Check-in QR</h1><div class="grid g2"><div class="card"><p class="small muted">Quét vé QR bằng camera (cần cho phép camera; chạy trên localhost hoặc https) hoặc nhập mã vé.</p>' +
      '<div class="row"><button class="btn" data-act="cam-start">Bật camera quét</button><button class="btn light" data-act="cam-stop">Tắt</button></div><video id="cam" playsinline muted hidden></video><canvas id="camCanvas" hidden></canvas>' +
      '<form data-form="checkin" class="row" style="margin-top:12px"><input name="code" placeholder="Mã vé, vd TK2BJK" style="flex:1" required><button class="btn red" type="submit">Check-in</button></form><div id="ciResult" style="margin-top:10px"></div></div>' +
      '<div class="card"><h2>Đã check-in ' + inn.length + '/' + regs.length + '</h2><div class="bar"><i style="width:' + (regs.length ? Math.round(inn.length * 100 / regs.length) : 0) + '%"></i></div><div class="list">' +
      inn.sort(function (a, b) { return b.checkedInAt - a.checkedInAt; }).slice(0, 30).map(function (g) { return '<div class="item small"><div class="grow">' + esc(short(co(g.companyId).name)) + ' <span class="chip gray">' + ROLE[g.role] + '</span></div>' + new Date(g.checkedInAt).toLocaleTimeString('vi-VN') + '</div>'; }).join('') + '</div></div></div>';
  };
  admin['ket-qua'] = function () {
    const ms = eventMeetings().sort(function (a, b) { return (a.date + a.start + a.table).localeCompare(b.date + b.start + b.table); });
    return '<h1>Kết quả buổi gặp (' + ms.length + ')</h1>' + (ms.length ? '<div class="tbl-wrap"><table><tr><th>Giờ</th><th>Bàn</th><th>Buyer</th><th>Supplier</th><th>Kết quả</th><th>Ghi chú</th></tr>' + ms.map(function (m) {
      return '<tr><td>' + m.start + '</td><td>' + m.table + '</td><td>' + esc(short(co(m.buyerId).name)) + '</td><td>' + esc(short(co(m.supplierId).name)) + '</td><td><select data-change="result" data-id="' + m.id + '"><option value="">—</option>' +
        Object.keys(E.MEETING_RESULTS).map(function (k) { return '<option value="' + k + '"' + (m.result === k ? ' selected' : '') + '>' + E.MEETING_RESULTS[k] + '</option>'; }).join('') + '</select></td><td><input data-change="note" data-id="' + m.id + '" value="' + esc(m.note || '') + '" placeholder="Ghi chú"></td></tr>';
    }).join('') + '</table></div>' : '<div class="card empty">Chưa có lịch gặp. <a href="#/admin/lich">Xếp lịch</a></div>');
  };
  function report() {
    const e = ev(), regs = S.list('registrations', function (g) { return g.eventId === e.id; }), ms = eventMeetings(), cs = S.list('connections');
    const by = {};
    E.INDUSTRIES.forEach(function (i) { by[i.code] = { name: i.name, meetings: 0, met: 0, deal: 0 }; });
    ms.forEach(function (m) {
      const k = (co(m.supplierId).industries || [])[0]; if (!by[k]) return;
      by[k].meetings++; if (m.result && m.result !== 'absent') by[k].met++; if (m.result === 'deal') by[k].deal++;
    });
    const withRes = ms.filter(function (m) { return m.result; });
    return { buyers: regs.filter(function (g) { return g.role === 'buyer' && g.status === 'approved'; }).length, suppliers: regs.filter(function (g) { return g.role === 'supplier' && g.status === 'approved'; }).length,
      requests: cs.length, mutual: cs.filter(mutual).length, meetings: ms.length, recorded: withRes.length,
      met: withRes.filter(function (m) { return m.result !== 'absent'; }).length, deals: ms.filter(function (m) { return m.result === 'deal'; }).length,
      potential: ms.filter(function (m) { return m.result === 'potential' || m.result === 'quote'; }).length,
      checkedIn: regs.filter(function (g) { return g.checkedInAt; }).length, byInd: by, meetingsList: ms };
  }
  function reportKpis(r) {
    const rate = r.recorded ? Math.round(r.met * 100 / r.recorded) : 0;
    return '<div class="grid g4">' + kpi(r.buyers + ' / ' + r.suppliers, 'Buyer / Supplier đã duyệt') + kpi(r.mutual + ' / ' + r.requests, 'Cặp kết nối / yêu cầu') + kpi(r.meetings, 'Buổi gặp đã xếp') + kpi(r.checkedIn, 'Đã check-in') +
      kpi(rate + '%', 'Tỉ lệ gặp (trên ' + r.recorded + ' buổi có kết quả)') + kpi(r.potential, 'Tiềm năng / đã báo giá') + kpi(r.deals, 'Thành công – có đơn', 'red') + kpi(r.meetings ? Math.round(r.deals * 100 / r.meetings) + '%' : '0%', 'Tỉ lệ chốt đơn') + '</div>';
  }
  function industryBars(r) {
    const rows = Object.keys(r.byInd).map(function (k) { return r.byInd[k]; }).filter(function (x) { return x.meetings; }).sort(function (a, b) { return b.meetings - a.meetings; });
    if (!rows.length) return '<div class="empty">Chưa có dữ liệu buổi gặp.</div>';
    const max = Math.max.apply(null, rows.map(function (x) { return x.meetings; }));
    return rows.map(function (x) { return '<div style="margin:8px 0"><div class="row between small"><span>' + esc(x.name) + '</span><span>' + x.meetings + ' buổi · ' + x.met + ' đã gặp · <b style="color:var(--red)">' + x.deal + ' có đơn</b></span></div><div class="bar"><i style="width:' + Math.round(x.meetings * 100 / max) + '%"></i></div></div>'; }).join('');
  }
  admin['bao-cao'] = function () {
    const r = report();
    return '<div class="row between"><h1>Báo cáo kết nối</h1><div class="row"><button class="btn" data-act="export-report">Xuất Excel</button><button class="btn light sm" data-act="print">In / PDF</button></div></div>' + reportKpis(r) +
      '<div class="card" style="margin-top:14px"><h2>Theo nhóm ngành của Supplier</h2>' + industryBars(r) + '</div>';
  };
  admin['cau-hinh'] = function () {
    const e = ev(), c = e.config;
    const days = c.days.map(function (d) { return d.date + ' ' + d.start + '-' + d.end + (d.breaks.length ? ' nghỉ ' + d.breaks.map(function (b) { return b.start + '-' + b.end; }).join(',') : ''); }).join('\n');
    return '<h1>Cấu hình sự kiện</h1><form class="card" data-form="config"><div class="grid g2"><div><label>Tên sự kiện</label><input name="name" value="' + esc(e.name) + '" required></div><div><label>Ngày</label><input type="date" name="date" value="' + esc(e.date) + '"></div></div>' +
      '<label>Địa điểm</label><input name="venue" value="' + esc(e.venue) + '"><label>Mô tả</label><textarea name="desc" rows="2">' + esc(e.desc) + '</textarea>' +
      '<div class="grid g4"><div><label>Hạn mức NCC mỗi Buyer</label><input type="number" name="quotaPerBuyer" min="1" max="40" value="' + c.quotaPerBuyer + '"></div><div><label>Độ dài slot (phút)</label><input type="number" name="slotMin" min="5" max="120" value="' + c.slotMin + '"></div>' +
      '<div><label>Tỷ lệ buổi bận tối đa (%)</label><input type="number" name="maxBusy" min="10" max="100" value="' + Math.round(c.maxBusyRatio * 100) + '"></div><div><label>Tự xếp nháp trước (ngày)</label><input type="number" name="autoDraftDaysBefore" min="0" max="30" value="' + c.autoDraftDaysBefore + '"></div></div>' +
      '<label>Khung giờ gặp theo ngày (mỗi dòng: YYYY-MM-DD HH:MM-HH:MM nghỉ HH:MM-HH:MM,HH:MM-HH:MM)</label><textarea name="days" rows="3">' + esc(days) + '</textarea>' +
      '<div class="grid g2"><div><label>Mã truy cập Dashboard công khai</label><input name="accessCode" value="' + esc(e.accessCode) + '"></div><div><label>&nbsp;</label><label class="check"><input type="checkbox" name="autoSend"' + (c.autoSend ? ' checked' : '') + '> Tự gửi lịch sau khi xếp nháp</label></div></div>' +
      '<button class="btn" style="margin-top:14px" type="submit">Lưu cấu hình</button></form>' +
      '<div class="card"><h2>Dữ liệu demo</h2><button class="btn red sm" data-act="reset">Khôi phục dữ liệu mẫu</button></div>';
  };

  // ---------- hành động ----------
  function login(s) { S.session.set(s); toast('Đăng nhập thành công'); go(s.role === 'admin' ? '#/admin' : '#/match'); }
  function go(h) { if (location.hash === h) render(); else location.hash = h; }
  function regFor(cid) { return myReg(cid); }
  function doConnect(otherId) {
    const u = me(); if (!u || !u.company) return go('#/login');
    const isB = u.role === 'buyer', b = isB ? u.company.id : otherId, s = isB ? otherId : u.company.id;
    let cn = conn(b, s);
    const sc = E.score(co(b), co(s), S.list('rfqs', function (r) { return r.buyerId === b; })).total;
    if (!cn) cn = { buyerId: b, supplierId: s, score: sc, buyerAccepted: false, supplierAccepted: false, initiator: u.role, eventId: ev().id, createdAt: new Date().toISOString() };
    if (isB) cn.buyerAccepted = true; else cn.supplierAccepted = true;
    cn.declined = false;
    S.upsert('connections', cn, 'C');
    toast(mutual(cn) ? 'Hai bên đã chấp nhận — đã mở thông tin liên hệ' : 'Đã gửi yêu cầu kết nối');
  }
  function runSchedule(silent) {
    const e = ev();
    const existing = eventMeetings();
    const res = E.schedule({ cfg: e.config, pairs: acceptedPairs().map(function (c) { return { buyerId: c.buyerId, supplierId: c.supplierId, score: c.score }; }),
      existing: existing, buyerOrder: approvedIds('buyer').sort() });
    const keep = existing.filter(function (m) { return m.manual; });
    const fresh = res.meetings.filter(function (m) { return !m.manual; }).map(function (m) {
      return Object.assign(m, { id: S.uid('M'), eventId: e.id, status: e.config.autoSend ? 'sent' : 'draft', result: null, note: '' });
    });
    S.setAll('meetings', S.list('meetings', function (m) { return m.eventId !== e.id; }).concat(keep, fresh));
    lastRun = res;
    if (!silent) toast('Đã xếp ' + res.created + ' buổi mới, giữ ' + res.kept + ' buổi xếp tay, ' + res.unscheduled.length + ' cặp chưa xếp được');
  }
  function maybeAutoDraft() {
    const e = ev(); if (!e) return;
    const due = new Date(e.date).getTime() - e.config.autoDraftDaysBefore * 864e5;
    if (Date.now() >= due && Date.now() < new Date(e.date).getTime() + 864e5 && !eventMeetings().length && !e.autoDrafted) {
      runSchedule(true); e.autoDrafted = true; S.upsert('events', e); toast('Đã tự xếp lịch nháp theo cấu hình');
    }
  }
  function xlsxOk() { if (!window.XLSX) { toast('Chưa tải được thư viện Excel (cần mạng)'); return false; } return true; }
  function exportBook(name, sheets) {
    if (!xlsxOk()) return;
    const wb = XLSX.utils.book_new();
    Object.keys(sheets).forEach(function (k) { XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheets[k]), k.slice(0, 31)); });
    XLSX.writeFile(wb, name);
  }
  function meetingRows(ms) {
    return ms.map(function (m) { const b = co(m.buyerId), s = co(m.supplierId); return { 'Ngày': fmtDate(m.date), 'Giờ': m.start + '–' + m.end, 'Bàn': m.table, 'Buyer': b.name, 'Supplier': s.name, 'Ngành Supplier': E.industryName(s.industries[0]), 'Điểm phù hợp': m.score, 'Xếp tay': m.manual ? 'Có' : '', 'Trạng thái lịch': m.status === 'sent' ? 'Đã gửi' : 'Nháp', 'Kết quả': E.MEETING_RESULTS[m.result] || '', 'Ghi chú': m.note || '' }; });
  }
  const COLMAP = { 'Loại': 'type', 'Tên công ty': 'name', 'MST': 'taxId', 'Người đại diện': 'rep', 'Chức vụ': 'title', 'Email': 'email', 'Điện thoại': 'phone', 'Khu vực': 'region', 'Mã nhóm ngành': 'industries', 'Sản phẩm': 'items', 'Chứng nhận': 'certs', 'Hồ sơ năng lực': 'profileUrl' };
  function importRows(rows, alsoReg) {
    let n = 0; const e = ev();
    rows.forEach(function (r) {
      const o = {}; Object.keys(COLMAP).forEach(function (k) { if (r[k] != null) o[COLMAP[k]] = String(r[k]).trim(); });
      if (!o.name) return;
      const type = /buyer|mua/i.test(o.type || '') ? 'buyer' : 'supplier';
      const ex = S.list('companies').find(function (c) { return (o.taxId && c.taxId === o.taxId) || E.norm(c.name) === E.norm(o.name); });
      const items = splitList(o.items);
      const c = Object.assign(ex || { type: type, needs: [], products: [], machines: [], capacity: '', createdAt: new Date().toISOString() }, {
        name: o.name, taxId: o.taxId || (ex && ex.taxId) || '', rep: o.rep || '', title: o.title || '', email: o.email || '', phone: o.phone || '',
        region: E.REGIONS[o.region] ? o.region : 'TP.HCM', industries: String(o.industries || '').split(/[,;\s]+/).filter(function (x) { return /^(CK|DI)\d\d$/.test(x); }),
        certs: splitList(o.certs), profileUrl: o.profileUrl || '', status: 'approved' });
      if (type === 'buyer') c.needs = items; else c.products = items;
      S.upsert('companies', c, type === 'buyer' ? 'B' : 'S'); n++;
      if (alsoReg && !myReg(c.id)) S.upsert('registrations', { eventId: e.id, companyId: c.id, role: c.type, status: 'approved', reason: '', ticket: 'TK' + Math.random().toString(36).slice(2, 8).toUpperCase(), checkedInAt: null, createdAt: new Date().toISOString() }, 'G');
    });
    return n;
  }
  function doCheckin(code) {
    const t = String(code).trim().split('|').pop().toUpperCase();
    const g = S.list('registrations').find(function (x) { return x.ticket.toUpperCase() === t; });
    const box = $('#ciResult');
    let msg;
    if (!g) msg = '<span class="st rejected">Không tìm thấy vé ' + esc(t) + '</span>';
    else if (g.status !== 'approved') msg = '<span class="st rejected">Vé không hợp lệ: ' + STATUS[g.status] + '</span>';
    else if (g.checkedInAt) msg = '<span class="st pending">' + esc(short(co(g.companyId).name)) + ' đã check-in trước đó</span>';
    else { g.checkedInAt = Date.now(); S.upsert('registrations', g); msg = '<span class="st ok">Check-in thành công: ' + esc(short(co(g.companyId).name)) + '</span>'; render(); }
    const b2 = $('#ciResult'); if (b2) b2.innerHTML = msg; else if (box) box.innerHTML = msg;
  }
  function stopCam() { if (camStream) { camStream.getTracks().forEach(function (t) { t.stop(); }); camStream = null; } }
  function startCam() {
    if (!navigator.mediaDevices || !window.jsQR) return toast('Trình duyệt không hỗ trợ camera hoặc chưa tải jsQR');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
      camStream = s; const v = $('#cam'), cv = $('#camCanvas'); v.hidden = false; v.srcObject = s; v.play();
      let last = '';
      (function loop() {
        if (!camStream || !document.body.contains(v)) return stopCam();
        if (v.readyState === v.HAVE_ENOUGH_DATA) {
          cv.width = v.videoWidth; cv.height = v.videoHeight; const ctx = cv.getContext('2d'); ctx.drawImage(v, 0, 0);
          const r = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          if (r && r.data && r.data !== last) { last = r.data; doCheckin(r.data); }
        }
        requestAnimationFrame(loop);
      })();
    }).catch(function () { toast('Không mở được camera'); });
  }
  function parseDays(txt) {
    return String(txt).split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      const m = l.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})(?:\s+nghỉ\s+(.+))?$/i);
      if (!m) throw new Error('Dòng khung giờ sai định dạng: ' + l);
      const pad = function (t) { return t.length === 4 ? '0' + t : t; };
      return { date: m[1], start: pad(m[2]), end: pad(m[3]), breaks: (m[4] || '').split(',').map(function (b) { return b.trim(); }).filter(Boolean).map(function (b) { const x = b.split('-'); return { start: pad(x[0].trim()), end: pad(x[1].trim()) }; }) };
    });
  }

  const acts = {
    'modal-close': closeModal,
    'login-back': function () { loginState = {}; render(); },
    quick: function (el) { const id = el.dataset.id; login(id === 'admin' ? { role: 'admin', until: Date.now() + 30 * 864e5 } : { role: co(id).type, companyId: id, until: Date.now() + 30 * 864e5 }); },
    logout: function () { S.session.clear(); toast('Đã đăng xuất'); go('#/'); },
    connect: function (el) { doConnect(el.dataset.id); render(); },
    'conn-accept': function (el) { const c = S.get('connections', el.dataset.id); const u = me(); if (u.role === 'buyer') c.buyerAccepted = true; else c.supplierAccepted = true; S.upsert('connections', c); toast('Đã chấp nhận — mở thông tin liên hệ'); render(); },
    'conn-decline': function (el) { const c = S.get('connections', el.dataset.id); c.declined = true; S.upsert('connections', c); toast('Đã từ chối'); render(); },
    'rfq-new': function () {
      openModal('<h2>Đăng nhu cầu mua</h2><label>Hạng mục / tên sản phẩm</label><input name="title" required><label>Nhóm ngành</label><select name="category" required>' + indOptions('').replace('Tất cả nhóm ngành', '— Chọn —') + '</select>' +
        '<label>Mô tả yêu cầu</label><textarea name="desc" rows="3"></textarea><div class="grid g2"><div><label>Số lượng</label><input name="qty" placeholder="vd 1.000 cái/tháng"></div><div><label>Hạn chót</label><input type="date" name="deadline" required></div></div>' +
        '<label>Tiêu chuẩn kỹ thuật</label><input name="standard" placeholder="vd ISO 9001, dung sai ±0,02 mm"><div class="row" style="margin-top:12px"><button class="btn" type="submit">Đăng</button><button class="btn light" type="button" data-act="modal-close">Huỷ</button></div>',
        function (fd) { const u = me(); const r = S.upsert('rfqs', { buyerId: u.company.id, title: fd.get('title'), category: fd.get('category'), desc: fd.get('desc'), qty: fd.get('qty'), deadline: fd.get('deadline'), standard: fd.get('standard'), status: 'open', createdAt: new Date().toISOString() }, 'R'); toast('Đã đăng nhu cầu'); go('#/rfq/' + r.id); });
    },
    'rfq-close': function (el) { const r = S.get('rfqs', el.dataset.id); r.status = 'closed'; S.upsert('rfqs', r); render(); },
    'quote-accept': function (el) { const q = S.get('quotes', el.dataset.id), r = S.get('rfqs', q.rfqId); let c = conn(r.buyerId, q.supplierId); c = Object.assign(c || { buyerId: r.buyerId, supplierId: q.supplierId, score: E.score(co(r.buyerId), co(q.supplierId), [r]).total, initiator: 'supplier', eventId: ev().id, createdAt: new Date().toISOString() }, { buyerAccepted: true, supplierAccepted: true, declined: false }); S.upsert('connections', c, 'C'); toast('Đã kết nối với nhà cung cấp'); render(); },
    'event-register': function () { const u = me(); S.upsert('registrations', { eventId: ev().id, companyId: u.company.id, role: u.role, status: 'pending', reason: '', ticket: 'TK' + Math.random().toString(36).slice(2, 8).toUpperCase(), checkedInAt: null, createdAt: new Date().toISOString() }, 'G'); toast('Đã gửi đăng ký, chờ BTC duyệt'); render(); },
    'reg-approve': function (el) { const g = S.get('registrations', el.dataset.id); g.status = 'approved'; g.reason = ''; S.upsert('registrations', g); toast('Đã duyệt'); render(); },
    'reg-reject': function (el) { askReason('Từ chối đăng ký', function (r) { const g = S.get('registrations', el.dataset.id); g.status = 'rejected'; g.reason = r; S.upsert('registrations', g); render(); }); },
    'reg-revoke': function (el) { askReason('Thu hồi vé đã duyệt', function (r) { const g = S.get('registrations', el.dataset.id); g.status = 'revoked'; g.reason = r; S.upsert('registrations', g); render(); }); },
    'reg-bulk': function () { const e = ev(); let n = 0; S.list('registrations', function (g) { return g.eventId === e.id && g.status === 'pending'; }).forEach(function (g) { g.status = 'approved'; S.upsert('registrations', g); n++; }); toast('Đã duyệt ' + n + ' đăng ký'); render(); },
    'co-approve': function (el) { const c = S.get('companies', el.dataset.id); c.status = 'approved'; c.reason = ''; S.upsert('companies', c); render(); },
    'co-reject': function (el) { askReason('Từ chối hồ sơ doanh nghiệp', function (r) { const c = S.get('companies', el.dataset.id); c.status = 'rejected'; c.reason = r; S.upsert('companies', c); render(); }); },
    'sched-auto': function () { const hasRes = eventMeetings().some(function (m) { return m.result && !m.manual; }); if (hasRes && !confirm('Đã có kết quả buổi gặp. Xếp lại sẽ xoá các buổi tự động (giữ buổi xếp tay). Tiếp tục?')) return; runSchedule(); render(); },
    'sched-clear': function () { const e = ev(); if (!confirm('Xoá các buổi tự động (giữ buổi xếp tay)?')) return; S.setAll('meetings', S.list('meetings', function (m) { return m.eventId !== e.id || m.manual; })); lastRun = null; render(); },
    'sched-send': function () { const ms = eventMeetings(); ms.forEach(function (m) { m.status = 'sent'; }); S.setAll('meetings', S.list('meetings', function (m) { return m.eventId !== ev().id; }).concat(ms)); toast('Đã gửi lịch ' + ms.length + ' buổi tới Buyer/Supplier trong app (bản demo không gửi email)'); render(); },
    cell: function (el) {
      const e = ev(), b = el.dataset.b, key = el.dataset.k, ms = eventMeetings();
      const cur = ms.find(function (m) { return m.buyerId === b && m.date + ' ' + m.start === key; });
      const busy = new Set(ms.filter(function (m) { return m.date + ' ' + m.start === key && m !== cur; }).map(function (m) { return m.supplierId; }));
      const accepted = new Set(acceptedPairs().filter(function (c) { return c.buyerId === b; }).map(function (c) { return c.supplierId; }));
      const sups = approvedIds('supplier').map(co).sort(function (x, y) { return (accepted.has(y.id) - accepted.has(x.id)) || x.name.localeCompare(y.name); });
      openModal('<h2>' + esc(short(co(b).name)) + '</h2><p class="muted small">Khung ' + esc(key) + ' · ' + e.config.slotMin + ' phút</p><label>Nhà cung cấp</label><select name="sup" required><option value="">— Chọn —</option>' +
        sups.map(function (s) { return '<option value="' + s.id + '"' + (cur && cur.supplierId === s.id ? ' selected' : '') + (busy.has(s.id) ? ' disabled' : '') + '>' + (accepted.has(s.id) ? '★ ' : '') + esc(short(s.name)) + (busy.has(s.id) ? ' (bận giờ này)' : '') + '</option>'; }).join('') + '</select>' +
        '<p class="small muted">★ = cặp hai bên đã chấp nhận. BTC được xếp tay cặp khác (ghi nhận là xếp tay).</p><div class="row" style="margin-top:12px"><button class="btn" type="submit">Lưu</button>' + (cur ? '<button class="btn red" type="button" data-act="meeting-del" data-id="' + cur.id + '">Xoá buổi</button>' : '') + '<button class="btn light" type="button" data-act="modal-close">Huỷ</button></div>',
        function (fd) {
          const sid = fd.get('sup'); if (!sid) return;
          const p = key.split(' '), slot = E.buildSlots(e.config).find(function (s) { return s.key === key; });
          const trial = ms.filter(function (m) { return m !== cur; }).concat([{ buyerId: b, supplierId: sid, date: p[0], start: p[1] }]);
          const errs = E.validate(trial, e.config).filter(function (x) { return x.indexOf(sid) >= 0 || x.indexOf(b) >= 0; });
          if (errs.length) { toast('Không lưu: ' + errs[0]); return; }
          const tb = (ms.find(function (m) { return m.buyerId === b; }) || {}).table || (approvedIds('buyer').sort().indexOf(b) + 1);
          const cn = conn(b, sid);
          S.upsert('meetings', Object.assign(cur || { eventId: e.id, result: null, note: '' }, { buyerId: b, supplierId: sid, date: p[0], start: p[1], end: slot.end, table: tb, manual: true, status: cur ? cur.status : 'draft', score: cn ? cn.score : 0 }), 'M');
          toast('Đã lưu buổi gặp (xếp tay)'); render();
        });
    },
    'meeting-del': function (el) { S.remove('meetings', el.dataset.id); closeModal(); render(); },
    'cam-start': startCam, 'cam-stop': function () { stopCam(); const v = $('#cam'); if (v) v.hidden = true; },
    tpl: function () { exportBook('mau-nhap-doanh-nghiep.xlsx', { 'Doanh nghiệp': [{ 'Loại': 'Supplier', 'Tên công ty': 'Công ty TNHH Cơ khí Mẫu', 'MST': '0312345678', 'Người đại diện': 'Nguyễn Văn A', 'Chức vụ': 'Giám đốc', 'Email': 'a@congty.vn', 'Điện thoại': '0900000000', 'Khu vực': 'TP.HCM', 'Mã nhóm ngành': 'CK01,CK06', 'Sản phẩm': 'Trục thép gia công CNC; Mạ kẽm chi tiết', 'Chứng nhận': 'ISO 9001:2015', 'Hồ sơ năng lực': 'https://...' }],
      'Mã nhóm ngành': E.INDUSTRIES.map(function (i) { return { 'Mã': i.code, 'Nhóm ngành': i.name }; }) }); },
    'export-companies': function () { exportBook('doanh-nghiep.xlsx', { 'Doanh nghiệp': S.list('companies').map(function (c) { return { 'Mã': c.id, 'Loại': ROLE[c.type], 'Tên công ty': c.name, 'MST': c.taxId, 'Người đại diện': c.rep, 'Chức vụ': c.title, 'Email': c.email, 'Điện thoại': c.phone, 'Khu vực': c.region, 'Mã nhóm ngành': c.industries.join(','), 'Sản phẩm': (c.type === 'buyer' ? c.needs : c.products).join('; '), 'Chứng nhận': c.certs.join('; '), 'Hồ sơ năng lực': c.profileUrl, 'Trạng thái': STATUS[c.status] }; }) }); },
    'export-schedule': function () { exportBook('lich-gap-1-1.xlsx', { 'Lịch gặp': meetingRows(eventMeetings().sort(function (a, b) { return (a.table + '').localeCompare(b.table + '') || a.start.localeCompare(b.start); })) }); },
    'export-report': function () {
      const r = report();
      exportBook('bao-cao-ket-noi.xlsx', {
        'Tổng quan': [{ 'Chỉ số': 'Buyer đã duyệt', 'Giá trị': r.buyers }, { 'Chỉ số': 'Supplier đã duyệt', 'Giá trị': r.suppliers }, { 'Chỉ số': 'Yêu cầu kết nối', 'Giá trị': r.requests }, { 'Chỉ số': 'Cặp hai bên chấp nhận', 'Giá trị': r.mutual },
          { 'Chỉ số': 'Buổi gặp đã xếp', 'Giá trị': r.meetings }, { 'Chỉ số': 'Buổi có kết quả', 'Giá trị': r.recorded }, { 'Chỉ số': 'Đã gặp', 'Giá trị': r.met }, { 'Chỉ số': 'Tỉ lệ gặp (%)', 'Giá trị': r.recorded ? Math.round(r.met * 100 / r.recorded) : 0 }, { 'Chỉ số': 'Thành công – có đơn', 'Giá trị': r.deals }, { 'Chỉ số': 'Đã check-in', 'Giá trị': r.checkedIn }],
        'Theo ngành': Object.keys(r.byInd).map(function (k) { const x = r.byInd[k]; return { 'Mã': k, 'Nhóm ngành': x.name, 'Buổi gặp': x.meetings, 'Đã gặp': x.met, 'Có đơn': x.deal, 'Tỉ lệ thành công (%)': x.meetings ? Math.round(x.deal * 100 / x.meetings) : 0 }; }),
        'Buổi gặp': meetingRows(r.meetingsList),
        'Kết nối': S.list('connections').map(function (c) { return { 'Buyer': co(c.buyerId).name, 'Supplier': co(c.supplierId).name, 'Điểm': c.score, 'Buyer chấp nhận': c.buyerAccepted ? 'Có' : '', 'Supplier chấp nhận': c.supplierAccepted ? 'Có' : '', 'Từ chối': c.declined ? 'Có' : '' }; })
      });
    },
    print: function () { window.print(); },
    reset: function () { if (confirm('Khôi phục toàn bộ dữ liệu mẫu? Mọi thay đổi sẽ mất.')) { S.reset(); lastRun = null; toast('Đã khôi phục dữ liệu mẫu'); render(); } }
  };

  const forms = {
    'login-send': function (fd) {
      const contact = String(fd.get('contact')).trim();
      loginState = { contact: contact, step: 'otp', code: String(Math.floor(100000 + Math.random() * 900000)) };
      render();
    },
    'login-verify': function (fd) {
      if (String(fd.get('code')).trim() !== loginState.code) return toast('Mã OTP không đúng');
      const until = Date.now() + (fd.get('trust') ? 30 * 864e5 : 12 * 3600e3);
      const ct = E.norm(loginState.contact).replace(/ /g, ''), raw = loginState.contact.toLowerCase();
      if (raw === ADMIN_EMAIL) { loginState = {}; return login({ role: 'admin', until: until }); }
      const c = S.list('companies').find(function (x) { return x.email.toLowerCase() === raw || x.phone.replace(/\D/g, '') === ct.replace(/\D/g, '') && ct.replace(/\D/g, '').length >= 9; });
      if (c) { loginState = {}; return login({ role: c.type, companyId: c.id, until: until }); }
      loginState.step = 'register'; loginState.until = until; render();
    },
    register: function (fd) {
      const type = fd.get('type'), items = splitList(fd.get('items'));
      const c = S.upsert('companies', { type: type, name: fd.get('name'), taxId: fd.get('taxId'), rep: fd.get('rep'), title: fd.get('title'), email: fd.get('email'), phone: fd.get('phone'), region: fd.get('region'),
        industries: fd.getAll('ind').slice(0, 3), needs: type === 'buyer' ? items : [], products: type === 'supplier' ? items : [], certs: [], machines: [], capacity: '', profileUrl: '', status: 'pending', createdAt: new Date().toISOString() }, type === 'buyer' ? 'B' : 'S');
      const until = loginState.until; loginState = {};
      S.session.set({ role: type, companyId: c.id, until: until || Date.now() + 864e5 }); toast('Đã gửi hồ sơ — chờ BTC duyệt'); go('#/profile');
    },
    profile: function (fd) {
      const c = me().company, isS = c.type === 'supplier';
      Object.assign(c, { name: fd.get('name'), taxId: fd.get('taxId'), region: fd.get('region'), rep: fd.get('rep'), title: fd.get('title'), email: fd.get('email'), phone: fd.get('phone'), industries: fd.getAll('ind') });
      if (isS) Object.assign(c, { products: splitList(fd.get('items')), capacity: fd.get('capacity'), machines: splitList(fd.get('machines')), certs: splitList(fd.get('certs')), profileUrl: fd.get('profileUrl') });
      else c.needs = splitList(fd.get('items'));
      S.upsert('companies', c); toast('Đã lưu hồ sơ'); render();
    },
    quote: function (fd, f) { const u = me(); S.upsert('quotes', { rfqId: f.dataset.id, supplierId: u.company.id, price: fd.get('price'), leadTime: fd.get('leadTime'), note: fd.get('note'), status: 'sent', createdAt: new Date().toISOString() }, 'Q'); toast('Đã gửi quan tâm tới Buyer'); render(); },
    'dir-filter': function (fd) { go('#/directory?' + new URLSearchParams(fd).toString()); },
    'rfq-filter': function (fd) { go('#/rfq?' + new URLSearchParams(fd).toString()); },
    'admin-filter': function (fd, f) { go('#/admin/' + f.dataset.tab + '?' + new URLSearchParams(fd).toString()); },
    checkin: function (fd) { doCheckin(fd.get('code')); },
    live: function (fd) { if (String(fd.get('code')).trim() === ev().accessCode) { liveOpen = true; render(); } else toast('Sai mã truy cập'); },
    config: function (fd) {
      const e = ev();
      try {
        const days = parseDays(fd.get('days'));
        Object.assign(e, { name: fd.get('name'), date: fd.get('date'), venue: fd.get('venue'), desc: fd.get('desc'), accessCode: fd.get('accessCode') });
        Object.assign(e.config, { quotaPerBuyer: +fd.get('quotaPerBuyer'), slotMin: +fd.get('slotMin'), maxBusyRatio: (+fd.get('maxBusy')) / 100, autoDraftDaysBefore: +fd.get('autoDraftDaysBefore'), autoSend: !!fd.get('autoSend'), days: days });
        S.upsert('events', e); toast('Đã lưu cấu hình'); render();
      } catch (err) { toast(err.message); }
    }
  };

  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const f = acts[el.dataset.act]; if (!f) return;
    e.preventDefault(); f(el);
  });
  document.addEventListener('submit', function (e) {
    const f = e.target; e.preventDefault();
    if (f.id === 'modalBody') { const h = modalHandler; closeModal(); if (h) h(new FormData(f)); return; }
    const h = forms[f.dataset.form]; if (h) h(new FormData(f), f);
  });
  document.addEventListener('change', function (e) {
    const el = e.target;
    if (el.matches('[data-submit]')) { el.form.requestSubmit ? el.form.requestSubmit() : el.form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); return; }
    const k = el.dataset.change;
    if (k === 'result' || k === 'note') { const m = S.get('meetings', el.dataset.id); m[k] = el.value || null; S.upsert('meetings', m); toast('Đã lưu'); }
    if (k === 'import') {
      const file = el.files[0]; if (!file || !xlsxOk()) return;
      file.arrayBuffer().then(function (buf) {
        const wb = XLSX.read(buf, { type: 'array' }), rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        const n = importRows(rows, $('#importReg') && $('#importReg').checked); toast('Đã nhập ' + n + ' doanh nghiệp'); render();
      }).catch(function (er) { toast('Lỗi đọc file: ' + er.message); });
    }
  });

  // ---------- router ----------
  function nav() {
    const u = me(), h = location.hash;
    const items = [['#/', 'Trang chủ', '⌂'], ['#/directory', 'Danh bạ', '☰'], ['#/rfq', 'Nhu cầu mua', '✎'], ['#/match', 'Kết nối', '⇄'], ['#/event', 'Sự kiện', '★']];
    if (u && u.role === 'admin') items.splice(3, 1, ['#/admin', 'Quản trị', '⚙']);
    const on = function (href) { return href === '#/' ? (h === '' || h === '#/' ) : h.indexOf(href) === 0; };
    const html = items.map(function (i) { return '<a href="' + i[0] + '" class="' + (on(i[0]) ? 'on' : '') + '"><span class="ic">' + i[2] + '</span>' + i[1] + '</a>'; }).join('');
    $('#bottomnav').innerHTML = html;
    $('#topnav').innerHTML = items.map(function (i) { return '<a href="' + i[0] + '" class="' + (on(i[0]) ? 'on' : '') + '">' + i[1] + '</a>'; }).join('');
    $('#userbox').innerHTML = u ? '<a href="#/profile" class="btn light sm" title="' + esc(u.name) + '">' + ROLE[u.role] + ': ' + esc(short(u.name)).slice(0, 18) + '</a>' : '<a class="btn sm" href="#/login">Đăng nhập</a>';
  }
  function render() {
    try {
      const raw = location.hash.replace(/^#\/?/, ''), qi = raw.indexOf('?');
      const path = (qi >= 0 ? raw.slice(0, qi) : raw).split('/').filter(Boolean);
      const q = Object.fromEntries(new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : ''));
      const name = path.shift() || 'home';
      if (name !== 'admin' || path[0] !== 'checkin') stopCam();
      const v = views[name] || views.home;
      $('#app').innerHTML = v(path, q);
      nav();
      document.title = 'B2B HUB Cơ khí – Điện';
    } catch (err) { showErr(err); }
  }
  function showErr(err) { const b = $('#err'); b.hidden = false; b.textContent = 'Lỗi: ' + (err && err.message || err); console.error(err); }
  window.addEventListener('error', function (e) { showErr(e.error || e.message); });
  window.addEventListener('hashchange', function () { window.scrollTo(0, 0); render(); });

  S.init();
  // Tham số demo ?as=admin|B01|S01 để vào nhanh (dùng cho test tự động)
  const as = new URLSearchParams(location.search).get('as');
  if (as) S.session.set(as === 'admin' ? { role: 'admin', until: Date.now() + 864e5 } : { role: co(as).type, companyId: as, until: Date.now() + 864e5 });
  if ((me() || {}).role === 'admin') maybeAutoDraft();
  render();
  window.B2BHub = { runSchedule: runSchedule, report: report, importRows: importRows, doCheckin: doCheckin, render: render };
})();
