# Mentor Tour phiên bản 1.2.1

## Chạy bản minh họa

Cài Node.js 24 trở lên. Mở Terminal trong `tour_demo`, chạy `node server.mjs`, sau đó mở http://127.0.0.1:8787. Không cần cài gói npm để chạy máy chủ hoặc kiểm thử nghiệp vụ.

Tài khoản mẫu: admin, dieuhanh, ketoan, kinhdoanh. Mật khẩu chung: Mentor@2026. Chỉ dùng dữ liệu giả trong môi trường cục bộ.

## Các sản phẩm đã đồng bộ

- `tour_demo/`: mã nguồn, schema và kiểm thử.
- `specs/screen-contracts.json`: control, biến cố, trạng thái, tình huống của MH01–MH14.
- `figures/`: sơ đồ thiết kế, trong đó `ui_MHxx.png`, `MHxx_states.png`, `MHxx_flow.png` là bố trí, trạng thái và luồng thiết kế.
- `diagrams/`: biểu đồ trình tự tổng quan từng màn hình và nguồn Graphviz của trạng thái/luồng.
- `diagrams/chi_tiet/`: hai sequence diagram MH07 và MH13 đã gửi trước đó, giữ làm tham chiếu thiết kế chi tiết.
- `previews/MHxx.html`: bản xem bố trí từ hàm dựng giao diện với dữ liệu giả. Đây là HTML tĩnh, không phải ảnh chụp trình duyệt và nút không hoạt động.
- `screenshots_manual/`: 6 ảnh thao tác Safari và 1 ảnh kết quả Playwright do thành viên chụp ngày 14/12/2026 (dữ liệu giả); dùng để chèn báo cáo. Không phải ảnh tự động của Playwright.
- `evidence/`: SQLite mẫu, metadata và các kết quả kiểm chứng mới.
- `CHANGELOG.md`: danh sách thay đổi và phạm vi còn phụ thuộc môi trường.

## Kiểm tra

Trong `tour_demo`:

```sh
node --test --test-reporter=tap tests.mjs
node render-tests.mjs
node maintenance-check.mjs
node demo-check.mjs
node load-check.mjs
```

`load-check.mjs` mặc định chạy 600 giây với 50 phiên và dữ liệu 1.000 tour, 10.000 đơn, 30.000 hành khách. Kết quả chỉ áp dụng HTTP trên máy cục bộ, SQLite trong bộ nhớ; xem số đo thực trong `evidence/load-results.json`.

Kiểm trình duyệt là bộ riêng, cần cài phụ thuộc phát triển và Chromium:

```sh
npm install
npx playwright install chromium
npm run test:browser
```

Nếu Chromium đã có sẵn, đặt biến `CHROMIUM_PATH` bằng đường dẫn trình duyệt trước khi chạy. Đường dẫn lưu ảnh được chuyển bằng `fileURLToPath()` để xử lý đúng thư mục có khoảng trắng, ký tự Unicode và đường dẫn Windows. Kịch bản tạo thư mục `screenshots_current/` khi chạy và chỉ ghi `evidence/browser-results.json` với status pass sau khi tất cả phép kiểm trong kịch bản thành công.

## Dữ liệu và phục hồi

Chạy máy chủ lần đầu tạo `tour_demo/data/tour.sqlite`, ba mức độ, hai tour và hai đợt 45 ngày sau lúc khởi tạo. Mặc định hạn giữ 15 phút, mốc hủy 72 giờ; quản trị có thể đổi tham số trong trần dữ liệu. Đơn cũ giữ giá và thời hạn đã chốt.

CSDL minh chứng tách riêng ở `evidence/mentor_lab03.sqlite`. Để dựng lại, sao lưu/đổi tên bản này rồi chạy `node build_evidence.mjs` tại thư mục gốc. Dừng máy chủ trước khi sao chép hoặc thay `tour_demo/data/tour.sqlite`. Kịch bản phục hồi dùng tệp tạm và không sửa dữ liệu vận hành.

Schema không thay đổi so với bản trước. Tệp SQLite cũ giữ nguyên danh mục đã có; nếu cần thêm mức độ cho dữ liệu cũ, dùng câu lệnh INSERT có kiểm tra mã trong công cụ quản trị SQLite hoặc chạy một bản dữ liệu demo mới sau khi sao lưu. Không tự xóa CSDL cũ.

## Phạm vi

Bản này hoàn thiện các luồng cục bộ. Thanh toán, hộp thư và chứng từ hoàn vẫn mô phỏng, không có chuyển tiền hay gửi thư ra ngoài. Chưa tích hợp MySQL, PayOS, SMTP hoặc HTTPS. PDF/in ấn không thuộc phạm vi hoàn thiện; CSV/XLSX đã có. Kiểm nghiệm thu với người dùng và các thiết bị thực tế cần thực hiện trước triển khai.


## Bản 1.2.0 (14/12/2026) – chuẩn bị bảo vệ

- MH01 phân trang 6 tour/trang, giữ bộ lọc khi chuyển trang.
- MH02 cho nhập giấy tờ mẫu tùy chọn (tối đa 50 ký tự), không sử dụng thông tin thật.
- MH05 kiểm trạng thái mỗi 3 giây khi đang mở chi tiết có quyền; dừng khi rời trang hoặc phiên không hợp lệ.
- MH11 khôi phục kỳ, tour và đợt từ cùng bộ lọc trong phiên trình duyệt.
- MH12 quản trị được chọn trường giấy tờ mẫu; điều hành không được đọc/xuất trường này.
- Các sơ đồ luồng MH01–MH14 được cụ thể hóa; trạng thái chung dùng lại. Giữ sơ đồ trình tự MH07/MH13 chi tiết.

Chạy `node demo-check.mjs` để kiểm HTTP/SQLite toàn luồng với dữ liệu riêng: đặt 2 vé, xác minh, thanh toán 7.600.000 đ, hủy, ghi hoàn, xuất XLSX và kiểm quyền. Kết quả ở `evidence/demo-results.json`. Không sửa dữ liệu vận hành.
Chuẩn bị hai cửa sổ riêng (khách, nội bộ), kiểm tra lịch khởi hành còn hạn. Không dùng tệp SQLite Lab 03 làm dữ liệu chạy trực tiếp. 
Bộ Playwright bản 1.2.0 đã chạy đạt trên macOS ngày 14/12/2026 lúc 08:40:06 (giờ Việt Nam), 14 màn hình MH01–MH14, viewport desktop 1366×900 và mobile 390×844, không ghi nhận page_errors. Kết quả gốc ở evidence/browser-results.json; 6 ảnh Safari và ảnh Terminal ở screenshots_manual/. Phạm vi chỉ là các kiểm tra trong kịch bản, không phải nghiệm thu trên mọi trình duyệt/hệ điều hành. Thử tải phiên bản 1.2.0 hoàn tất lúc 09:42:50 ngày 14/12/2026 (giờ Việt Nam): 50 phiên, 600 giây, 29.056 yêu cầu, 0 lỗi, p95 62 ms và tối đa 624 ms. Môi trường Linux x86_64, Node.js 24.24.0; môi trường báo 9 CPU logic, RAM 9,7 GiB. Kết quả chỉ áp dụng cho HTTP cục bộ với SQLite trong bộ nhớ; xem evidence/load-results.json.

## Gói nộp sạch sau kiểm thử ngày 14/12/2026

- Giữ nguyên toàn bộ mã nguồn thực thi 1.2.0, schema, đặc tả và sơ đồ.
- Không đóng gói node_modules hoặc data/tour.sqlite sinh ra khi chạy. Máy chủ tạo dữ liệu mẫu mới khi lần đầu chạy; không cần cài npm để chạy ứng dụng chính.
- Giữ package-lock.json; khi cần chạy kiểm trình duyệt, vào tour_demo chạy npm ci, npx playwright install chromium, npm run test:browser.
- Kết quả và ảnh minh chứng thủ công tách biệt với dữ liệu vận hành.

## Rà soát cuối – bản 1.2.0

- Chỉ giữ kết quả TAP tại `tour_demo/test-results.tap`; không đóng gói bản trùng ở thư mục gốc.
- Giữ 7 ảnh minh chứng 1.2.0 trong `screenshots_manual/`; các sơ đồ thiết kế và bản xem HTML vẫn đầy đủ.
- Kết quả Playwright ngày 14/12/2026 được ghi nhận trước thay đổi chỉ liên quan đường dẫn lưu ảnh; chuyển đường dẫn được kiểm tra riêng với Node.js, chưa tái chạy Chromium sau sửa.
- Kết quả thử tải 600 giây mới được sinh trực tiếp từ `load-check.mjs` phiên bản 1.2.0; nhật ký tại `evidence/load-run.log`.

## Bản 1.2.1 (17/12/2026) – cập nhật dữ liệu demo và vá lỗi MH12

- Vá lỗi trình duyệt không đổi được mã đợt tại màn hình Danh sách đoàn (MH12) do trùng thuộc tính `name="id"` trong `<form id="manifest">` (đổi sang `name="departure_id"`).
- Chuẩn bị sẵn cơ sở dữ liệu minh họa tại `tour_demo/data/tour.sqlite` gồm 6 tour du lịch trải nghiệm kèm mô tả/lịch trình chi tiết, mỗi đợt có sẵn 4–5 hành khách đã thanh toán cùng các đơn ở trạng thái chờ thanh toán, đã hủy/chờ hoàn, đã hoàn, hết hạn và chờ đối soát.
- Giữ nguyên thiết kế giao diện bản 1.2.0, giữ nguyên schema 18 bảng và bộ 57 ca kiểm thử tự động (`core.mjs` khởi tạo `:memory:` không đổi).
- Dọn sạch các dòng ghi chú nội bộ không cần thiết trong mã nguồn.
