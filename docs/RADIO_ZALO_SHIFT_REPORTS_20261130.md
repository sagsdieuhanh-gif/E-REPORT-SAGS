# E-REPORT-SAGS — Tự động báo cáo bàn giao bộ đàm lên Zalo Bot Manager
Ngày chuẩn bị: 2026-11-30. Trạng thái: **STAGING ONLY / CHƯA BẬT TỰ ĐỘNG / CHƯA GỬI ZALO THẬT**.

## Zalo Bot Manager: gửi file PDF trực tiếp vào nhóm

Tài liệu Zalo Bot Platform cập nhật 14/10/2026 đã công bố endpoint `sendFile`:
https://bot.zapps.me/docs/apis/sendFile/

- Hỗ trợ gửi tài liệu PDF trực tiếp đến người dùng **hoặc nhóm** bằng `multipart/form-data` với trường `file` và `chat_id`.
- Giới hạn upload thực tế theo tài liệu: **50 MB**; worker cố ý chặn PDF lớn hơn **20 MB** để tránh lỗi và tăng độ ổn định.
- Không yêu cầu lưu public URL, signed link hay Firebase Storage bucket để bot gửi file.
- Bot Token chỉ ở GitHub Actions Secret; `chat_id` lấy từ sự kiện nhóm có @mention/reply.
- Phần nhạy cảm (ảnh chụp và chữ ký gốc) **không** được nhúng vào PDF chia sẻ nhóm. Chứng cứ đầy đủ vẫn xem trong E-REPORT khi đăng nhập có quyền.
- API nhóm vẫn cần được Zalo cấp quyền; nếu bot không được phép gửi tài liệu vào nhóm, worker báo thất bại, không tuyên bố đã gửi.

## Phân ca — không nhầm người ca tối nhận sớm

Mốc nghiệp vụ giữ nguyên: sáng 08:30–19:00, tối 19:01–08:29 hôm sau.
Để gửi sau giờ kết thúc, lịch đề xuất là:
- 19:10 VN (12:10 UTC) tạo báo cáo ca sáng **cùng ngày**.
- 08:40 VN (01:40 UTC) tạo báo cáo ca tối **ngày hôm trước**.

**Ca ký nhận đã chọn (AM/PM) có giá trị cao hơn giờ thực tế.**
Ví dụ 17:30 chọn PM là ca tối; 18:15 chọn AM là ca sáng;
trả PM lúc 08:15 hôm sau là ca tối hôm trước.
Trả PM sau 08:29 không được tự đổi về ngày trước.
Bản ghi cũ thiếu ca không được âm thầm nhập vào một ca; số lượng bản ghi chưa xác minh phải hiển thị cảnh báo.

Worker server: firebase/functions/radio-zalo-shift.cjs
Renderer PDF: firebase/functions/radio-zalo-shift-pdf.py
Schedule: .github/workflows/radio-zalo-shift.yml
Pairing: firebase/functions/radio-zalo-pair.cjs, .github/workflows/radio-zalo-pair.yml
Kiểm thử: tests/radio-zalo-shift-report.test.cjs

## Dữ liệu báo cáo

- Tổng lượt nhận, trả, báo lỗi, chưa tìm được lượt trả trong phạm vi.
- Ghép từng nhân viên và bộ đàm theo thứ tự nhận → trả; AD trả hộ vẫn giữ tên người giữ.
- Chi tiết giờ máy chủ, mã máy, loại thao tác, người thực hiện, mô tả lỗi.
- Lượt trả lẻ cần đối chiếu với kỳ cũ (không tự giả định có nhận trong kỳ).
- Danh sách đang giữ là **trạng thái hiện thời lúc xuất**, không phải hồi tố lịch sử.
- Chỉ truy xuất một kỳ và tối đa 10.000 sự kiện; không xuất PDF thiếu/truncated.
- Không nhúng ảnh và chữ ký vào phiên bản chia sẻ này: người có quyền xem bản gốc ở E-REPORT-SAGS.

### Quy tắc bảo mật

- Không đưa Bot Token, URL chứa token, private key hay service-account JSON vào GitHub code, commits, tài liệu hoặc chat.
- Không dùng một URL public không hết hạn. Signed link hết hiệu lực sau 24h, nhưng **bất kỳ ai cầm link trong hạn đều tải được**: chỉ gửi vào nhóm nhân sự được duyệt.
- Bucket Firebase Storage phải private; không bật public access hoặc public ACL.
- Cần đặt lifecycle rule cho tiền tố radio-shift-reports/ để dọn file cũ theo thời hạn lưu trữ đã được đơn vị duyệt.
- GitHub Actions log không chứa danh sách nhân viên, token, chữ ký hoặc ảnh.
- Firestore sags_radio_zalo_shift_runs_v1 là sổ chống gửi trùng: CLAIMED / SENT / FAILED / DELIVERY_UNKNOWN.
- Nếu timeout sau khi request gửi Zalo, trạng thái DELIVERY_UNKNOWN yêu cầu đối chiếu nhóm trước khi thử lại. Không tự báo "đã gửi thành công" khi chưa nhận OK và message_id.
- Trạng thái SENT không gửi lại cùng ngày+ca. Trường hợp API đã gửi nhưng ghi sổ Firestore thất bại vẫn có rủi ro gửi trùng khi phục hồi; không tuyên bố bảo đảm exactly-once tuyệt đối.

## Cài đặt để sử dụng khi đã kiểm thử

1. Bot đã ở trong nhóm. Kiểm tra bot được phép gửi thông báo và tệp PDF vào nhóm. **Không xóa webhook hiện tại.**
2. Cài **GitHub Actions secret** `SAGS_ZALO_BOT_TOKEN` (Bot Token thật). Không gửi token qua chat hoặc commit.
   - Cách tự ghép nhóm khi bot **chưa cấu hình webhook**: tạo mã ngẫu nhiên 8–20 ký tự in hoa và số (ví dụ chỉ để minh họa: `SAGS583214`); trong nhóm đúng, @mention bot với nội dung `TEST E-REPORT-SAGS <MÃ_CỦA_BẠN>`, sau đó mở workflow thủ công `Pair Zalo Bot group securely`, nhập mã và chạy. Worker kiểm tra sự kiện nhóm còn mới (trong 30 phút), lưu group chat ID trong Firebase dưới `sags_radio_zalo_config_v1/default` mà **không công khai ID trong Action log**.
   - Nếu bot **đã cấu hình webhook**, workflow chỉ báo `WEBHOOK_ACTIVE`, không thay đổi webhook. Lúc đó lấy `message.chat.id` từ sự kiện nhóm trong hệ thống webhook đã có, rồi lưu vào GitHub Actions **variable** `SAGS_ZALO_GROUP_CHAT_ID` qua giao diện Settings (không lưu trong code). Không dùng `deleteWebhook` hoặc `setWebhook` để lấy ID.
   - Có thể dùng variable `SAGS_ZALO_GROUP_CHAT_ID` thủ công thay vì cặp mã trong Firebase; worker ưu tiên biến khi đã đặt.
   - Variable `SAGS_ZALO_REPORTS_ACTIVE`: giữ `false` trong lúc test; chỉ nâng `true` sau khi kiểm thử gửi đúng nhóm.
3. GitHub Actions cần Firebase Admin identity sẵn có: FIREBASE_WIF_PROVIDER + service account hoặc FIREBASE_SERVICE_ACCOUNT_JSON. Identity cần quyền đọc collection sự kiện/máy và quyền ghi ledger trong Firestore; không cần quyền Firebase Storage hoặc tạo signed URL.
4. Chạy kiểm thử: node tests/radio-zalo-shift-report.test.cjs; chạy Python renderer với dữ liệu giả lập; xem PDF trên máy tính và iPhone.
5. Workflow thủ công chạy với dry_run=true để đọc Firebase, xác nhận số sự kiện không thiếu, chưa gửi tệp Zalo.
6. Sau khi đúng nhóm, quyền bot và ngày ca: thử gửi thật một tệp PDF bằng `sendFile` với người quản trị giám sát trong nhóm. Kiểm tra người nhận có thể mở PDF đính kèm và đối chiếu với dữ liệu E-REPORT.
7. Chỉ merge vào main và đặt SAGS_ZALO_REPORTS_ACTIVE=true sau khi đủ kiểm thử. Workflow cron có thể chạy trễ theo hàng đợi GitHub Actions, không được coi là đảm bảo đúng từng phút.

## Phạm vi CHƯA làm

- Chưa bật gửi thật và chưa triển khai lên production.
- Chưa có nút "Gửi báo cáo Zalo ngay" hoặc màn hình lịch sử gửi trong trang Admin.
- Đã chuẩn bị mã `sendFile` native attachment, nhưng chưa kiểm thử upload thật vào nhóm Zalo.
- Chưa nhúng ảnh gốc/chữ ký vào bản PDF qua liên kết Zalo.
- Chưa chạy emulator Firebase hay kiểm thử live bot/group/Firestore IAM; cần kiểm tra quyền thật trước khi mở lịch.
- Chưa chạy thao tác ghép nhóm trên Zalo thật; cần có Secret được cài tại GitHub và tin nhắn thử mới trong đúng nhóm.
- Chưa thay đổi nghiệp vụ nhận/trả bộ đàm, Firestore rules, các biểu mẫu chuyến bay, version.json, cache, service worker hoặc frontend.

## Rollback

Giữ SAGS_ZALO_REPORTS_ACTIVE=false để vô hiệu hóa lịch. Revert workflow và file worker trên main nếu đã merge; không đụng lịch sử ký nhận, ảnh, chữ ký, roster, Firestore Rules hoặc database.
