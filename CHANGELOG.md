# Phiên bản 1.2.1 ngày 17/12/2026

- Vá lỗi không chuyển được mã đợt trên trình duyệt tại màn hình Danh sách đoàn (MH12): đổi `name="id"` thành `name="departure_id"` trong biểu mẫu `#manifest` (`tour_demo/public/app.js`).
- Bổ sung bộ dữ liệu minh họa trực quan trong `tour_demo/data/tour.sqlite`: 6 tour du lịch trải nghiệm (3 mức độ Dễ/Trung bình/Khó), mỗi tour có sẵn 4–5 hành khách đã thanh toán cùng các đơn chờ thanh toán, hết hạn, đã hủy/chờ hoàn, đã hoàn và giao dịch chờ đối soát.
- Xóa các dòng ghi chú không cần thiết trong mã nguồn `tour_demo/`; giữ nguyên giao diện 1.2.0, schema 18 bảng và toàn bộ bộ kiểm thử tự động.

# 14/12/2026 – Rà soát cuối (vẫn là 1.2.0)

- Sửa đường dẫn lưu ảnh Playwright bằng fileURLToPath(); giữ nguyên các bước kiểm thử và mã chạy ứng dụng.
- Chạy lại đủ 600 giây trên bản 1.2.0 với 50 phiên, 1.000 tour, 10.000 đơn, 30.000 hành khách; xem kết quả mới ở evidence/load-results.json.
- Bỏ ảnh giao diện lịch sử và bản TAP trùng ở thư mục gốc; giữ 7 ảnh minh chứng mới, sơ đồ và mã nguồn.

# 14/12/2026 – Đồng bộ minh chứng sau kiểm thử (vẫn là 1.2.0)

- Giữ nguyên toàn bộ mã nguồn thực thi; không thay version.
- Thành viên chạy Playwright trên macOS: 14/14 màn hình, không page_errors; giữ kết quả gốc.
- Bổ sung 6 ảnh thao tác trên Safari và 1 ảnh kết quả kiểm thử Playwright do thành viên chụp trực tiếp.
- Giữ package-lock.json; loại khỏi bản nộp node_modules và cơ sở dữ liệu chạy thử.
- Giữ evidence/mentor_lab03.sqlite là CSDL minh chứng Lab 03 và kết quả kiểm thử cũ theo đúng phạm vi.

# Phiên bản 1.2.0 ngày 14/12/2026

- Bổ sung phân trang danh mục, giấy tờ mẫu tùy chọn, cập nhật định kỳ MH05 và phục hồi đồng nhất bộ lọc báo cáo.
- Bổ sung TC57, kịch bản HTTP đầu cuối demo-check.mjs và kết quả kiểm chứng.
- Cụ thể hóa 14 luồng thao tác và cập nhật bản xem HTML; giữ sơ đồ chi tiết MH07/MH13.
- Không thay đổi schema; vẫn chạy Node.js 24, SQLite và mô phỏng thanh toán/email.
- Tại mốc cập nhật ban đầu, chưa có kết quả kiểm trình duyệt mới; kết quả trình duyệt và thử tải 1.2.0 được bổ sung ở các mốc rà soát phía trên.

# Phiên bản 1.1.0 ngày 10/11/2026

- Chuẩn hóa mã màn hình và phản hồi trạng thái cho MH01–MH14; bổ sung giữ bản nháp khi lỗi, khóa thao tác đang ghi, xác nhận bỏ thay đổi và nhãn nhập liệu.
- MH01 lọc tên, điểm xuất phát, mức độ, khoảng giá và ngày đi; MH02 giữ thông tin hành khách khi đổi số vé và hiển thị tổng dự kiến; MH05 có tải lại trạng thái.
- MH07 lấy danh mục mức độ thật; kiểm tên trùng, dữ liệu bắt buộc và version; lỗi nhật ký hoàn tác toàn bộ giao dịch.
- MH08 chọn tour theo danh mục và chọn mở/đóng khi tạo; MH09 lọc mã đơn, email, đợt và trạng thái.
- MH10 ghi nguồn, kết luận đối soát, sự đồng ý của khách khi ghép; chặn sai tiền, đơn hết hạn và giao dịch đã có hồ sơ hoàn.
- MH11 chọn kỳ theo giờ Việt Nam, lọc tour/đợt; MH12 chọn trường theo quyền; cả hai xuất CSV/XLSX ở máy chủ và có nhật ký. Chuỗi CSV có ký tự đầu giống công thức được bảo vệ.
- MH13 chọn nhiều nhóm, sửa riêng nhóm và khóa/mở riêng; bảo vệ quản trị hoạt động cuối cùng; thay đổi quyền/khóa/đăng xuất thu hồi phiên.
- MH14 bổ sung tham số và nhật ký. Tách kết nối và giao dịch vào SQLiteStore cùng các DAL cho tour, mức độ, người dùng, nhóm, liên kết, phiên và nhật ký. Các truy vấn nghiệp vụ còn tập trung tại TourSystem và được thực thi qua SQLiteStore.
- Đồng bộ đặc tả 14 màn hình, sơ đồ bố trí/trạng thái/luồng, bản xem HTML và báo cáo Word. Giữ nguyên schema 18 bảng và 119 cột; thêm hai dòng danh mục mức độ vào dữ liệu khởi tạo mới.

Kết quả tái chạy nằm trong `tour_demo/test-results.tap` và `evidence/*.json`. Kiểm tra dựng HTML không thay thế kiểm thử bằng trình duyệt. `browser-tests.mjs` được cung cấp để chạy trên môi trường có Chromium; chưa đánh dấu đạt nếu không có `evidence/browser-results.json` của bản này.

Phạm vi cục bộ: SQLite, thanh toán và email mô phỏng. MySQL, PayOS/SMTP thực, HTTPS và nghiệm thu người dùng cần môi trường triển khai và thông tin dịch vụ. Không có kết luận về mức sẵn sàng theo tháng hoặc triển khai sản xuất.
