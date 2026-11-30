# TVJ-GO-F-035 — bàn phím nhập liệu theo mẫu giấy Rev06 (2026-11-30)

## Lý do
TVJ Quick Entry trước đây sinh `type="text" inputmode="text"` cho tất cả ô, dù phần lớn là số lượng PAX/PCS/KGS, giờ khai thác hoặc mã thiết bị chỉ gồm chữ số. Kiểu chữ ở iPhone/Android khiến nhân viên phải đổi bàn phím nhiều lần. Registry còn khai báo STA/ETA/STD/ETD bằng `text` mặc dù trên mẫu giấy chúng là giờ.

## Quy tắc đã áp dụng — riêng TVJ-GO-F-035
- `inputmode=numeric` cho tất cả trường `time`, `number`, parking position và 4 trường giờ khai thác trên (`sta`, `eta`, `std`, `etd`). Không dùng `type=number`, vì TVJ phải giữ NIL và dấu /.
- Quick Entry ưu tiên số cho mã tractor/cart; mỗi ô này có nút **ABC/123** để mở bàn phím chữ nếu mã xe chứa ký tự. Với native editor, để `text` cho các mã này vì có thể có chữ.
- Giữ `text` cho Flight Number (ví dụ VZ 968/969), Registration (HS-VZQ), Station, Routing, Baggage Loaded In (ví dụ H2), Cargo Loaded In, baggage tag (có thể chứa chữ), Name, Staff ID, ô date và mô tả Irregularities.
- Trường `number` tiếp tục dùng chuỗi ký tự, không thêm pattern chỉ chấp nhận chữ số, để `NIL` và `/` còn dùng được.
- STA/ETA/STD/ETD trong Quick Entry chấp nhận `HHMM` hoặc `HH:MM`; khi lưu sẽ chuẩn thành `HH:MM`. Native editor dùng filter `time` đang có sẵn, chỉ áp dụng cho 4 trường này.
- NIL toàn mẫu, NIL riêng ô Damage, Next trong cùng khu vực, tự điền / ở ô tùy chọn khi Next vẫn giữ. Không tự điền / cho Flight Number, Registration, Station, Routing, Parking Position, Name, Staff ID.
- **Không** thay đổi biểu mẫu registry (132 ô), tọa độ mẫu in, 14 khu vực nhập liệu (13 khu đúng khung in + 1 khu chờ đối chiếu FOD/nhân sự), kiểu dữ liệu Firestore, quyền, chữ ký, PDF hoặc các hãng khác.

## Tối ưu kích thước JS
Kiểm thử `startup-performance.test.cjs` giới hạn 3.005.000 byte JavaScript tải lúc khởi động. Trước khi tối ưu, bản thêm bộ phân loại bàn phím vượt khoảng 2.271 byte. Giữ nguyên 14 đối tượng khu vực và thứ tự khóa nhưng thu gọn JSON tĩnh, chuyển các giải thích dài ra tài liệu này, giữ lại chú thích ngắn trong mã. Không tăng giới hạn kiểm thử.

## Kiểm thử
- `tests/tvj-numeric-keyboard-v117.test.cjs`: kiểm tra 132/132 ô, kiểu bàn phím mẫu, NIL, slash, nút ABC và Next.
- `tests/tvj-nil-scope-performance-v2529.test.cjs` và tất cả kiểm thử TVJ hiện có phải tiếp tục đạt.
- Trước khi phát hành cần chạy `npm run release` và kiểm thử iPhone Safari / Android Chrome thao tác số, chuyển ABC, nhập giờ 1330, NIL, /, Next, lưu nháp và PDF thực tế.

## Mốc triển khai
Bản này là nhánh thử nghiệm. Chưa merge/deploy production cho đến khi release integrity và thử trên thiết bị thực tế đạt.
