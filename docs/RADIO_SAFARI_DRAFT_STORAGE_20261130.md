# Bảo vệ bản nháp ký nhận/trả bộ đàm Safari — 2026-11-30

Bản hiện tại ghép File camera trực tiếp với chữ ký, ca và mã máy vào IndexedDB. Trước khi sửa, một lượt chụp đã ghi cùng File hai lần (đầu tiên lưu sớm, sau đó lưu lại với thời điểm chụp), làm tăng hoạt động ghi khi Safari thiếu chỗ. Mọi lỗi IndexedDB bị hiển thị thành một thông báo giả định Safari đầy dung lượng.

## Cơ chế sửa (chưa triển khai production)

- Lưu một lần File camera cùng metadata, với giao dịch IndexedDB nguyên tử; trạng thái Firebase vẫn là nguồn xác nhận duy nhất.
- Phân biệt QuotaExceededError, SecurityError, InvalidStateError, AbortError, DataCloneError và giao dịch bị chặn. Không coi mọi lỗi là đầy bộ nhớ.
- Khi phát hiện lỗi quota/clone **thực tế**, dùng một lần mã hóa JPEG 1600 px / 0.85 với tỷ lệ ảnh gốc và giữ màu; ảnh gốc vẫn giữ trong RAM để người dùng thử lại khi chưa ghi được. Không nén mọi ảnh bình thường.
- Cho phép bấm **Thử lưu lại ảnh vừa chụp** trong cùng phiên, không buộc mở camera lại. Đóng tab có thể mất File *chưa từng được lưu*; nếu giao dịch thất bại, hệ thống không báo đã ký.
- Không xóa IndexedDB, Cache, Supabase queue, localStorage, bản nháp, ảnh, chữ ký hay dữ liệu hãng/chuyến bay để giải phóng chỗ.
- Nếu ảnh đã lưu thành công vào IndexedDB mà decode lỗi, bản nháp vẫn còn để khôi phục, không xóa ảnh.
- Nếu Safari bị lỗi IndexedDB liên tục, chỉ hướng dẫn nhân viên giữ tab và báo Admin; không mở đường vòng xác nhận giao nhận thiếu ảnh/chữ ký.

## Lưu ý
Thời gian ảnh vẫn lưu riêng so với giờ Firebase nhận bản ghi; mọi bản ghi custody/chữ ký đều phải đợi commit Firebase xác nhận. Đừng dùng clear Safari website data để “sửa” khi có nháp chưa đồng bộ.

## Bản ghi chú mã nguồn được chuyển ra khỏi JS khởi động
- (Dòng nguồn 1096) Stock location is independent from a device's custody status and advisory faults.
- (Dòng nguồn 1231) Query a broad civil-date window; then classify every receipt by the explicitly
- (Dòng nguồn 1232) confirmed duty rather than discarding night-duty receipts signed before 19:01.
- (Dòng nguồn 1233) Keep shiftBounds() unchanged: 08:30/19:01 remain the official duty boundaries.
- (Dòng nguồn 1235) Query by a super-set of actual timestamps; only the confirmed AM/PM
- (Dòng nguồn 1236) duty associated with the event decides which date belongs in the range.
- (Dòng nguồn 1313) Never treat a previous-night return after midnight as the new day's event.
- (Dòng nguồn 1316) Keep compact history in memory: fetch photo evidence only when requested.
- (Dòng nguồn 1364) Pair immutable receipt/return events by device and holder (NOT by the signer).
- (Dòng nguồn 1365) A return signed by ADMIN is shown under the original holder. A return whose
- (Dòng nguồn 1366) receipt was outside the selected report stays visibly unmatched.
- (Dòng nguồn 1404) A conflicting holder must not silently close the earlier open receipt.
- (Dòng nguồn 1481) Reconcile immutable custody events by device, not by subtracting total ISSUE and RETURN:
- (Dòng nguồn 1482) an AD may sign a RETURN on behalf of the original holder and SWAP_OUT closes a device.
- (Dòng nguồn 1483) The result is an historical snapshot at cutoff, never a claim that a past holder
- (Dòng nguồn 1484) is still holding the device today. Missing prior-period ISSUE must remain explicit.
- (Dòng nguồn 1660) A single transaction commits both the compact receipt and high-quality proof.
- (Dòng nguồn 1672) All currently registered devices are transactionally read before any write.
- (Dòng nguồn 1673) Concurrent sign-ins on different radios share read dependencies, so the
- (Dòng nguồn 1674) second transaction retries and observes the newly held machine.
- (Dòng nguồn 1714) A tiny but complete photo can fit directly in the event. Firestore
- (Dòng nguồn 1715) requires full-proof documents to have more than 12k characters.
- (Dòng nguồn 1720) Compact signed camera evidence is mandatory and encoded FIRST.
- (Dòng nguồn 1721) Full-resolution proof is best-effort: oversized photos must not block
- (Dòng nguồn 1722) accepting/returning a radio or initiating a flight after signing.
- (Dòng nguồn 1782) Downgrade on Firestore photo-size or Rules rejections only. Keep every
- (Dòng nguồn 1783) receipt/device write atomic; do not hide network failures.
- (Dòng nguồn 1804) The full-colour image was too heavy or not encodable. The signed compact
- (Dòng nguồn 1805) camera frame still has the real image, timestamp, and ink signature.
- (Dòng nguồn 1812) Older V2.2 server rules may accept only 235k full-colour proofs.
- (Dòng nguồn 1839) Firebase transaction is ALREADY committed. Store the real signed, high-res
- (Dòng nguồn 1840) photo locally before starting optional Supabase upload. Failure to archive
- (Dòng nguồn 1841) must never retroactively pretend a Firebase signed event was unsuccessful.
- (Dòng nguồn 1905) Separate two-document transactions avoid the Firestore getAfter limit
- (Dòng nguồn 1906) of a single multi-asset batch. Safe to re-run after partial failures.
- (Dòng nguồn 2147) On PC generate a denser raster so PDF zoom retains camera serial details.
- (Dòng nguồn 2148) Keep the original footprint on iOS to avoid Safari memory pressure.
- (Dòng nguồn 2173) Preserve smaller JPEG proofs byte-for-byte. For large photos, only the
- (Dòng nguồn 2174) PDF attachment is resized/re-encoded: Firebase/Supabase originals stay
- (Dòng nguồn 2175) untouched and remain available in the full-resolution evidence viewer.
- (Dòng nguồn 2195) Do not substitute a larger or invalid PDF image for the original JPEG.
- (Dòng nguồn 2205) This line is outside the embedded photograph, so it cannot obscure serials.
- (Dòng nguồn 2206) A 44KB receipt is evidence of signing, never a high-resolution device photo.
- (Dòng nguồn 2218) is never overwritten or downsampled. Keep at least 1280px on the long side
- (Dòng nguồn 2219) unless the camera source was already smaller.
- (Dòng nguồn 2243) Each page pairs a real receipt and the matching return for the SAME machine
- (Dòng nguồn 2244) and holder. Originals stay zoomable as independent JPEG XObjects in the PDF.
- (Dòng nguồn 2312) Export all verified events; search / device filters only affect screen rows.
- (Dòng nguồn 2330) Exactly one image-pair page per custody episode. Each proof is fetched only
- (Dòng nguồn 2331) when that page is prepared, to keep iOS memory bounded.
- (Dòng nguồn 2401) Avoid downloading up to 120 compressed photographs at every application launch.
- (Dòng nguồn 2402) Fetch only when the user explicitly opens history or summary.
- (Dòng nguồn 2420) Resume immutable high-res originals left in IndexedDB if Safari closed
- (Dòng nguồn 2421) during upload. Firebase signed transactions are never replayed here.
- (Dòng nguồn 2430) Heavy photographic history is fetched only when its tab is opened.

## Chưa xác nhận
Cần chạy CI toàn dự án và kiểm tra trên iPhone Safari thật (ảnh HEIC/JPEG, có/không quota, tab bị treo, camera/đổi máy, nháp và ảnh lưu/Firebase). Chưa triển khai main.
