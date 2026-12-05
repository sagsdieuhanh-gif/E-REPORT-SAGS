# Admin thử nghiệm FSAGS 42.3 không ảnh nền (V1.23)

- **Điểm vào mới:** Đăng nhập quyền **AD** → **TRANG CHỦ** → nút chức năng đầu tiên **ADMIN · 42.3 VECTOR TEST** trong phần chức năng nhanh, bên cạnh My Flight và Ký nhận bộ đàm.
- Không cần vào **DAILY ROSTER** hoặc **QUẢN LÝ ROSTER**. Nút cũ phụ thuộc việc mở Roster đã được bỏ.
- Nút chỉ được tạo khi phiên đăng nhập đang hoạt động có `session.role === "AD"`, tài khoản không bị khóa/xóa; sẽ gỡ khi thay quyền hoặc đăng xuất. Bản thử còn kiểm tra quyền AD độc lập trước khi cho mở.
- Mở thử 2 trang, tổng 206 vùng nhập (144 + 62) lấy chính xác từ registry FSAGS 42.3, với khung SVG tự vẽ không sử dụng PNG/JPG nền.
- Chọn một ô trên biểu mẫu hoặc từ danh sách bên phải để nhập thử; có thể đổi trang, xóa nội dung thử và đo thời gian SVG tạo trên máy.
- Chỉ sử dụng RAM của phiên thử; không đọc hay ghi hồ sơ chuyến, không dùng Firebase, không ảnh hưởng Roster/ảnh chữ ký/PDF.
- Các đường kẻ, vùng cố định và tiêu đề của bản SVG vẫn là nguyên mẫu, chưa được duyệt giống 100% mẫu giấy. Không dùng làm chứng từ thật.
- Nghiệm thu tiếp: so sánh tọa độ với PDF gốc, kiểm tra Safari iOS/Chrome Android/PC và thời gian mở/CPU/bộ nhớ.
