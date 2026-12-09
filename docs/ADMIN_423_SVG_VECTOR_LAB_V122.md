# Admin thử nghiệm FSAGS 42.3 vector (V1.67)
- AD → menu BIỂU MẪU THỬ NGHIỆM → 42.3 VECTOR. Có mục riêng PC/mobile; trong workspace có 2 tab trang 1/2.
- Nguồn: chính hai PNG sạch forms/fsags42.3/page-01.png và page-02.png (Revision 04, effective 07Jun26). tools/build-423-vector.cjs trích biên vùng màu, giản lược đường nét dưới 1 pixel; không tự đặt tiêu đề/bảng, không vẽ lại logo bằng tay. Không nhúng bitmap ở runtime; màu/nét vẫn xấp xỉ nguồn raster, không phải PDF vector gốc.
- 206 trường có tọa độ và font registry đầy đủ. Nền không vẽ khung nhập giả, dữ liệu thử tách khỏi nền; mặc định mở trắng (CXR mặc định). Trang tải riêng theo nhu cầu; vector không đưa thêm vào SAGS_BOOTSTRAP cho mọi người.
- Chỉ AD, dữ liệu trong RAM, đóng sẽ xóa thử. Không lưu/ký/xuất chứng từ, không đổi biểu mẫu chính thức, roster hoặc Firebase Rules.
- Kiểm tra tái tạo: node tools/build-423-vector.cjs --check. So sánh trực quan trước khi nghiệm thu. Kích thước dữ liệu hai trang 424946 byte chưa tính schema/mã; không suy ra tốc độ thực tế từ số byte.
- Chưa đo iPhone/Android, chưa xác nhận chất lượng in. GitHub-only release, rollback bằng revert release và phát hành phiên bản mới.
