# B2B HUB Cơ khí – Điện — Thiết kế MVP

Sàn kết nối giao thương ngành cơ khí – điện do HAMEE vận hành. Đây là sản phẩm riêng, tách khỏi HAMEE HUB.
Bản hiện tại là app tĩnh một trang (HTML/CSS/JS thuần), dữ liệu mẫu hư cấu lưu trong localStorage của trình duyệt.

## 1. Cấu trúc file

| File | Vai trò |
|---|---|
| `index.html` | Khung trang, nạp thư viện CDN có phiên bản cố định (SheetJS 0.18.5, qrcode-generator 1.4.4, jsQR 1.4.0) |
| `css/app.css` | Giao diện mobile-first, xanh dương #1e9bd7/#1565d8, điểm nhấn đỏ #e23b3b |
| `js/engine.js` | Hàm thuần: 14 nhóm ngành, khu vực, chấm điểm matching, sinh slot, xếp lịch greedy, kiểm tra lịch. Chạy được cả trên trình duyệt, Node và Apps Script |
| `js/seed.js` | Dữ liệu mẫu tất định: 20 buyer, 40 supplier, 30 RFQ, 1 sự kiện, đăng ký, kết nối |
| `js/store.js` | Lớp dữ liệu (adapter). UI chỉ gọi `Store.list/get/upsert/remove`. Muốn đổi sang Sheet/Supabase thì thay adapter |
| `js/app.js` | Giao diện SPA (hash router), hành động, xuất/nhập Excel, QR, check-in camera |
| `apps-script.gs` | Mẫu backend Google Sheet + Apps Script (chỉ có placeholder, chưa triển khai) |
| `test/test-engine.js` | Test thuật toán bằng Node |
| `test/e2e.html` | Test chạy trong Chrome headless: render mọi màn với 4 vai trò, xếp lịch, check-in, báo cáo, nhập file |

## 2. Sơ đồ trang

```
#/                    Trang chủ: số liệu, RFQ mới, Supplier Day, 14 nhóm ngành
#/login               Đăng nhập bằng email hoặc SĐT + OTP (demo hiện mã), tin tưởng thiết bị 30 ngày
                      → chưa có hồ sơ: form đăng ký doanh nghiệp (Chờ duyệt)
#/directory           Danh bạ Supplier / Buyer: lọc theo ngành, khu vực, từ khoá
#/company/:id         Hồ sơ DN: ngành, sản phẩm chủ lực / cần mua, năng lực, máy móc, chứng nhận,
                      hồ sơ năng lực (link), điểm phù hợp với tôi, nút kết nối, liên hệ (khoá)
#/rfq, #/rfq/:id      Nhu cầu mua: Buyer đăng; Supplier gửi quan tâm/báo giá sơ bộ; Buyer chấp nhận → kết nối
#/match               Kết nối của tôi: yêu cầu chờ trả lời, đã kết nối (mở liên hệ), gợi ý theo điểm, đã gửi
#/event               Supplier Day: đăng ký, trạng thái + lý do, vé QR, lịch gặp 1:1, ghi kết quả buổi gặp
#/profile             Sửa hồ sơ doanh nghiệp, đăng xuất
#/live                B2B Dashboard công khai (cần mã truy cập)
#/admin/tong-quan     Dashboard BTC, việc cần làm, tự động hoá lịch
#/admin/dang-ky       Duyệt / từ chối / thu hồi đăng ký (bắt buộc lý do), duyệt hàng loạt
#/admin/ho-so         Duyệt hồ sơ DN, nhập Excel (có file mẫu), xuất Excel
#/admin/lich          Lưới lịch Buyer × slot: tự xếp, xếp tay/sửa/xoá từng ô, kiểm tra lỗi, gửi lịch, xuất Excel
#/admin/checkin       Quét QR bằng camera (jsQR) hoặc nhập mã vé
#/admin/ket-qua       Ghi kết quả + ghi chú từng buổi
#/admin/bao-cao       Báo cáo KPI, theo ngành, xuất Excel 4 sheet, in PDF
#/admin/cau-hinh      Sự kiện, hạn mức, slot, giờ nghỉ, tỷ lệ bận, tự xếp nháp N ngày, tự gửi, mã dashboard
```

## 3. Vai trò và quyền

| Chức năng | Khách | Buyer | Supplier | Ban tổ chức |
|---|---|---|---|---|
| Xem danh bạ, RFQ, sự kiện | ✓ | ✓ | ✓ | ✓ |
| Xem liên hệ của DN khác | ✗ | chỉ khi hai bên đã chấp nhận | chỉ khi hai bên đã chấp nhận | ✓ |
| Đăng RFQ, chấp nhận báo giá | | ✓ | | |
| Gửi quan tâm/báo giá RFQ | | | ✓ | |
| Gợi ý & yêu cầu kết nối | | ✓ | ✓ | xem tổng |
| Đăng ký sự kiện, vé QR, xem lịch đã gửi, ghi kết quả | | ✓ | ✓ | ✓ |
| Duyệt hồ sơ/đăng ký, nhập Excel, xếp lịch, check-in, báo cáo, cấu hình | | | | ✓ |

Bản demo chỉ phân quyền ở giao diện. Khi có backend thật phải kiểm quyền ở server (RLS của Supabase hoặc kiểm token trong Apps Script).

## 4. Mô hình dữ liệu

```
companies     id, type(buyer|supplier), name, taxId, rep, title, email, phone, region, fdi,
              industries[mã], products[] (supplier), needs[] (buyer), capacity, machines[], certs[],
              profileUrl, status(pending|approved|rejected), reason, createdAt
rfqs          id, buyerId, category(mã ngành), title, desc, qty, standard, deadline, status(open|closed)
quotes        id, rfqId, supplierId, price, leadTime, note, status
connections   id, buyerId, supplierId, score, buyerAccepted, supplierAccepted, declined, initiator, eventId
events        id, name, date, venue, desc, accessCode,
              config{quotaPerBuyer, slotMin, maxBusyRatio, autoDraftDaysBefore, autoSend,
                     days[{date, start, end, breaks[{start,end}]}]}
registrations id, eventId, companyId, role, status(pending|approved|rejected|revoked), reason, ticket, checkedInAt
meetings      id, eventId, buyerId, supplierId, date, start, end, table, score, manual,
              status(draft|sent), result(met|potential|quote|deal|unfit|absent), note
```

14 nhóm ngành: CK01 Gia công cơ khí chính xác (CNC) · CK02 Khuôn mẫu · CK03 Đúc – rèn · CK04 Kết cấu thép · CK05 Dập – gò – hàn tấm · CK06 Xử lý bề mặt – nhiệt luyện · CK07 Máy móc – thiết bị công nghiệp · CK08 Tự động hoá – robot · DI09 Thiết bị điện – tủ bảng điện · DI10 Dây cáp điện – phụ kiện · DI11 Động cơ – máy biến áp · DI12 Điện tử – linh kiện – PCB · DI13 Cơ điện công trình (M&E) – HVAC · DI14 Năng lượng tái tạo – tiết kiệm năng lượng.

## 5. Thuật toán matching (0–100 điểm)

- **Ngành (tối đa 50):** giao giữa ngành của supplier với (ngành buyer ∪ ngành các RFQ đang mở). Trùng 1 ngành được 35 điểm, mỗi ngành trùng thêm +8, tối đa 50.
- **Từ khoá sản phẩm (tối đa 35):** bỏ dấu tiếng Việt, tách từ, lấy cả cặp từ (bigram) vì nghĩa tiếng Việt nằm ở cụm 2 âm tiết ("gia công", "tủ điện"). So sản phẩm chủ lực + năng lực của supplier với nhu cầu + tiêu đề/mô tả RFQ của buyer. Mỗi cặp từ trùng +9, mỗi từ đơn trùng +3.
- **Khu vực (tối đa 15):** cùng tỉnh/thành +15, cùng miền +8 (theo địa giới sau sáp nhập 2025).
- Gợi ý chỉ ghép buyer ↔ supplier đã được duyệt, ngưỡng ≥35 điểm. Mỗi gợi ý hiện lý do ("Trùng ngành…", "Từ khoá chung…").
- **Hai bên cùng chấp nhận mới mở liên hệ.** Có ba đường tạo kết nối: bấm "Kết nối" từ gợi ý/hồ sơ, Buyer chấp nhận báo giá RFQ, hoặc BTC xếp tay.

## 6. Thuật toán xếp lịch 1:1 (greedy round-robin)

1. **Sinh slot:** với mỗi ngày, chạy từ giờ bắt đầu, bước = `slotMin`. Slot nào giao với giờ nghỉ thì nhảy tới cuối giờ nghỉ.
2. **Hạn mức:** `busyMax = floor(số slot × maxBusyRatio)`. Buyer tối đa `min(quotaPerBuyer, busyMax)` buổi, supplier tối đa `busyMax` buổi.
3. **Đầu vào:** chỉ các cặp hai bên đã chấp nhận, đồng thời cả hai bên có đăng ký sự kiện ở trạng thái Đã duyệt.
4. **Giữ buổi xếp tay:** buổi `manual` được giữ nguyên và đánh dấu bận cho cả hai phía trước khi xếp.
5. **Round-robin:** mỗi buyer có hàng đợi cặp, sắp theo điểm giảm dần. Mỗi vòng, mỗi buyer lấy 1 cặp và gán **slot sớm nhất mà cả buyer lẫn supplier đều rảnh**. Cách này chia đều slot đẹp cho mọi buyer, không để buyer đầu danh sách chiếm hết.
6. Cặp không xếp được đưa vào danh sách chờ kèm lý do: buyer đủ hạn mức / supplier chạm tỷ lệ bận / hết khung giờ chung.
7. **Bàn:** mỗi buyer ngồi cố định 1 bàn, supplier di chuyển giữa các bàn.
8. **Kiểm tra (`validate`):** chạy lại sau mỗi lần tự xếp hoặc xếp tay, bắt trùng giờ hai phía, slot ngoài khung/giờ nghỉ, vượt hạn mức. Khi xếp tay, ô supplier đang bận bị khoá, và app từ chối lưu nếu phát hiện lỗi.

Độ phức tạp O(số cặp × số slot), dư sức cho vài nghìn cặp.

## 7. So sánh với HASI HUB

**Điểm học được từ HASI:** quy trình duyệt Buyer/Supplier có lý do Từ chối/Thu hồi; Buyer Portal với hạn mức nhà cung cấp mỗi buyer (mặc định 10), độ dài slot, khung giờ và giờ nghỉ, tỷ lệ bận tối đa, tự xếp nháp N ngày trước sự kiện, tự gửi lịch; chỉ cặp "đã chấp nhận" mới được xếp; check-in QR; dashboard công khai có mã truy cập; đăng nhập bằng OTP email/SĐT kèm tin tưởng thiết bị 30 ngày; nhập supplier từ Excel.

**Khác biệt cho ngành cơ khí – điện:**
- Hồ sơ có **máy móc, năng lực xưởng, chứng nhận** (ISO 9001, IATF 16949, ISO 3834 hàn…), vì buyer FDI chọn nhà cung cấp theo năng lực sản xuất chứ không chỉ theo ngành hàng.
- **RFQ** có tiêu chuẩn kỹ thuật và dung sai, supplier gửi báo giá sơ bộ. Kết nối diễn ra quanh năm, không chỉ trong ngày sự kiện.
- **Matching có giải thích** (ngành + cụm từ sản phẩm tiếng Việt + khu vực) thay cho chọn tay từ danh sách.
- Ghi kết quả buổi gặp chi tiết đến mức **"Thành công – có đơn"**, có báo cáo theo nhóm ngành để hiệp hội đo hiệu quả nội địa hoá.
- Chi phí vận hành bằng 0 ở giai đoạn đầu (tĩnh + Sheet).

## 8. Lộ trình nối backend thật

| Giai đoạn | Việc | Chi phí ước tính |
|---|---|---|
| 0 (đã xong) | Demo tĩnh, localStorage, dữ liệu mẫu | 0 đ |
| 1 – thí điểm 1 sự kiện | Host tĩnh (GitHub Pages / Netlify / Vercel gói miễn phí) + Google Sheet + Apps Script (`apps-script.gs`): viết `SheetsAdapter` trong `store.js`, trigger theo giờ để tự xếp nháp. OTP email gửi bằng `MailApp` của Apps Script (hạn mức khoảng 100 email/ngày với tài khoản Gmail thường) | 0 đ (cần một tài khoản Google của hiệp hội) |
| 2 – vận hành nhiều sự kiện | Supabase (Postgres + Auth OTP email + RLS phân quyền). Gói Free đủ thử, gói Pro khoảng 25 USD/tháng (~650.000 đ) khi cần sao lưu và hết giới hạn tạm dừng | 0 – 650.000 đ/tháng |
| Tuỳ chọn | Tên miền .vn khoảng 750.000 – 1.000.000 đ/năm, .com khoảng 300.000 – 400.000 đ/năm; OTP qua SMS khoảng 500 – 900 đ/tin; Zalo ZNS khoảng 200 – 300 đ/tin | theo lượng dùng |

*Mọi con số chi phí ở trên là **ước tính**, cần kiểm tra lại giá tại thời điểm mua. Hạng mục nào phải trả tiền đều **chờ sếp duyệt** rồi mới làm.*

Việc kỹ thuật khi nối thật: kiểm quyền ở server, giới hạn tần suất gửi OTP, nhật ký duyệt (ai duyệt, lúc nào), gửi lịch qua email/Zalo, tải file hồ sơ năng lực lên kho lưu trữ, nhập dữ liệu từ sự kiện cũ.
