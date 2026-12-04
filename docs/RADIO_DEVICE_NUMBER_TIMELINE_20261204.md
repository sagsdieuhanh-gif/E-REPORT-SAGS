# Truy tìm lịch sử bộ đàm theo mã máy — 2026-12-04

## Yêu cầu nghiệp vụ
Chọn **ĐH 01** (hoặc nhập `01`, `DH01`) để xem lịch sử của **đúng máy này**, không giới hạn ở 45/120 sự kiện gần đây trên điện thoại/PC. Giao diện mới mang tên **🔎 Truy tìm theo số**, chỉ hiện với Admin/Quản lý bộ đàm có quyền hợp lệ.

Thông tin mỗi sự kiện:
- **Nhận → Trả** hoặc đổi máy, báo lỗi, điều chuyển (nếu từng phát sinh).
- **Người giữ bộ đàm** (personName/personUid), **người ký thực tế** (actorName/actorUid); ghi chú ký hộ nếu hai UID khác nhau.
- Giờ xác nhận từ Firestore server, ca được chọn, ghi chú.
- Ảnh ký nhận/trả có chữ ký và thời gian (những sự kiện có lưu ảnh); nhấn **Phóng to ảnh & chữ ký** dùng cơ chế xem ảnh hiện có, ưu tiên nguồn chất lượng cao được xác thực trên máy chủ. Không dựng ra ảnh khi dữ liệu thiếu.

## Kỹ thuật & bảo mật
- Module lazy `app/modules/radio-device-lookup.v1.js`: tải riêng khi quản lý chọn tab; tránh tăng tải khởi động.
- Query `where('deviceCode','==',selectedCode)`, mỗi batch 80 tài liệu, dùng index một trường của Firestore; **không** lọc client từ danh sách lịch sử 45/120 gần đây.
- Sắp xếp theo thời gian sau khi tải toàn bộ trang dữ liệu của máy. Có thanh trạng thái tiến độ; tối đa 5.000 sự kiện cho một lần truy tìm để bảo vệ iPhone. Nếu vượt giới hạn, **không tuyên bố đã tải đủ**.
- Giao diện hiển thị 12 ảnh/sự kiện mỗi lượt, bấm **Xem thêm** để mở tiếp; tối đa 3 lượt lấy ảnh đồng thời. Ảnh được tải từ đúng document sự kiện trên server, đối chiếu mã máy, người ký và thời gian.
- Giữ nguyên Firebase Rules: người thường chỉ có thể xem sự kiện của mình; toàn bộ lịch sử chỉ dành cho AD hoặc vai trò được Firebase `radioMonitor()` cho phép.
- Không tải ảnh hàng loạt từ Supabase; khi người quản lý mở phóng to mới dùng cơ chế đối soát ảnh rõ hiện có.
- Không ghi/chỉnh/xóa bất kỳ bản nhận/trả, chữ ký, ảnh gốc hoặc ca nào. Không thay đổi Rules và roster.
- Việc truy vấn nhiều trang không phải ảnh chụp cơ sở dữ liệu nguyên tử: một sự kiện vừa phát sinh trong lúc tải có thể cần **Tra cứu lại** để xuất hiện.

## Trạng thái
Đã viết trên nhánh `feature/radio-device-timeline-20261204`, **chưa deploy**. Chưa thể xác nhận lịch sử thực tế hoặc ảnh của ĐH 01 khi chưa thử truy vấn trên Firebase sản xuất bằng tài khoản có quyền.

Trước khi phát hành: Release Integrity CI, thử tra cứu ĐH 01 với hơn 120 sự kiện nếu có, kiểm chứng thứ tự giờ, phân biệt người giữ/người ký hộ, ảnh nén/ảnh rõ, sự kiện không có ảnh, trạng thái offline/permission denied, iPhone Safari/Android/PC, bảo đảm không ảnh hưởng ký nhận/trả.

Khi phát hành sau V1.17, dùng phiên bản hiển thị **V1.18** và cập nhật `version.json`, `index.html`, service worker và manifest đồng bộ. Tuyệt đối không xóa nháp Safari.
