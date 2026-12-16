# Phần mềm Quản lý Đặt Tour Du lịch Trải nghiệm (Mentor Tour v1.2.0)

Bài tập lớn cuối kỳ học phần **Nhập môn Công nghệ phần mềm** (`2611COMP104401`)  
Trường Đại học Sư phạm Thành phố Hồ Chí Minh — Giảng viên hướng dẫn: **ThS. NCS. Trần Thanh Nhã**

## Thành viên Nhóm Mentor

| Họ tên | Mã số sinh viên | Vai trò chính |
| :--- | :---: | :--- |
| Trần Lê Thanh Trúc | 50.01.103.080 | Khảo sát, quy trình nghiệp vụ, biểu mẫu |
| Đào Lê Quang Nhựt | 50.01.103.056 | Tổng hợp yêu cầu, kiểm soát giữ chỗ và thanh toán |
| Trần Anh Minh | 50.01.103.042 | Thiết kế dữ liệu và xử lý phía máy chủ |
| Phạm Như Quỳnh | 50.01.103.064 | Thiết kế giao diện và luồng thao tác |
| Võ Thị Kim Ngân | 50.01.103.045 | Kiểm thử, tiêu chí nghiệm thu và rà soát báo cáo |

## Cấu trúc thư mục

- `tour_demo/`: Mã nguồn ứng dụng Web (Node.js 24 + SQLite `node:sqlite`, không cần cài thêm thư viện npm để chạy).
  - `server.mjs`: Máy chủ HTTP, định tuyến, kiểm tra phiên & phân quyền.
  - `core.mjs`: Lớp nghiệp vụ `TourSystem` (giữ chỗ nguyên tử 15 phút, thanh toán mô phỏng HMAC, hủy/hoàn 72h, báo cáo).
  - `storage.mjs`: Lớp truy cập dữ liệu (SQLiteStore & DAL).
  - `exports.mjs`: Kết xuất CSV / XLSX có kiểm soát quyền và nhật ký.
  - `schema.sql`: Cấu trúc 18 bảng và 16 khóa ngoại SQLite.
  - `public/`: Giao diện HTML5 / CSS3 / JavaScript (14 màn hình `MH01`–`MH14`).
  - `tests.mjs`: 57 ca kiểm thử tự động (nghiệp vụ, đồng thời, HTTP, ràng buộc CSDL).
- `specs/`: Đặc tả hợp đồng 14 màn hình (`screen-contracts.json`).
- `diagrams/`: Biểu đồ trình tự PDF và nguồn Graphviz `.dot`.
- `evidence/`: CSDL mẫu (`mentor_lab03.sqlite`) và kết quả kiểm chứng (`browser-results.json`, `load-results.json`, ...).
- `screenshots_manual/`: Ảnh chụp kiểm thử giao diện bản 1.2.0.

## Hướng dẫn cài đặt và chạy nhanh

Yêu cầu: **Node.js >= 24** (tích hợp sẵn `node:sqlite`, không cần `npm install`).

```bash
cd tour_demo
node server.mjs
```

Mở trình duyệt tại: `http://127.0.0.1:8787`

### Tài khoản nội bộ mẫu (mật khẩu chung: `Mentor@2026`)
- `admin` — Quản trị viên (toàn quyền)
- `dieuhanh` — Điều hành (tour, đợt khởi hành, danh sách đoàn)
- `kinhdoanh` — Kinh doanh (tra cứu đơn, hỗ trợ hủy)
- `ketoan` — Kế toán (đối soát, hoàn tiền, báo cáo dòng tiền)

## Chạy bộ kiểm thử tự động

```bash
cd tour_demo
node --test --test-reporter=tap tests.mjs   # 57/57 ca kiểm thử nghiệp vụ & HTTP
node render-tests.mjs                       # Kiểm thử dựng giao diện 14/14 màn hình
node demo-check.mjs                         # Kiểm chứng luồng đầu-cuối
node maintenance-check.mjs                  # Kiểm thử sao lưu & phục hồi SQLite
```

## Liên kết liên quan
- Folder sơ đồ gốc (Google Drive): https://drive.google.com/drive/folders/10ZhmqKALrakxrCdnDh40bvQEUM_L8cfm
