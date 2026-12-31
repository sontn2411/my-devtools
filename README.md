# My DevTools

Ứng dụng web tổng hợp các công cụ tiện ích xử lý ảnh & hỗ trợ lập trình viên với giao diện pastel tím kính mờ, chạy trên **Node.js (ESM)**, **Express.js**, **Nunjucks (`.njk`)** và xử lý công cụ **100% phía trình duyệt (Client-side)**.

---

## Chức năng đã có

### 1. Giao diện & Điều hướng tổng thể

- **Header nổi kính mờ (`views/components/header.njk`)**: Logo bên trái kèm hiệu ứng đám mây trượt ra từ mép trái khi cuộn trang xuống, và thanh menu pill căn giữa (`Home`, `All Tools`, `AI Agents`) với hiệu ứng pill trượt chuyển tab mượt mà (`@view-transition` + `public/js/header-nav.js`).
- **Footer minh họa (`views/components/footer.njk`)**: Trang trí hai bên bằng `footer-left.webp` / `footer-right.webp` và dòng `Built with ♥ by Me` ở giữa.
- **Tối ưu hiển thị**: Thanh cuộn phong cách glass tím, giữ ổn định khoảng trống thanh cuộn (`scrollbar-gutter: stable`) chống dịch layout khi chuyển trang, hỗ trợ responsive cho Desktop, Laptop, iPad và Mobile.

### 2. Trang chủ (`/`)

- **Home Hero (`views/components/hero.njk`)**: Giới thiệu `My DevTool` với typography vẽ tay, nút CTA `Explore Tools` và ảnh minh họa chú mèo bên phải.
- **Featured Tools (`views/components/featured-tools.njk`)**: Render động từ mảng `TOOLS` trong `src/routes/index.js`, hiển thị dạng slider ngang hỗ trợ kéo chuột và nút điều hướng prev/next (`public/js/featured-slider.js`).

### 3. Trang All Tools (`/tools`)

- **Danh sách công cụ (`views/pages/tools.njk`)**: Hiển thị các công cụ hiện có bằng component dùng chung `views/components/tool-card.njk` trên nền trời pastel riêng (`public/images/bg-tools.jpg`).

### 4. Công cụ Gemini Watermark Remover (`/tools/gemini-watermark-remover`)

- Xóa watermark bán trong suốt của Google Gemini **100% cục bộ trên trình duyệt** bằng thuật toán **Reverse Alpha Blending** thông qua browser ESM SDK chính thức của `@pilio/gemini-watermark-remover` (mount tại `/vendor/gemini-watermark-remover`).
- Hỗ trợ kéo thả, chọn file hoặc dán ảnh từ clipboard (`Ctrl+V`) với các định dạng `PNG`, `JPG`, `WebP`.
- Màn hình loading khi đang xử lý ảnh.
- Thanh kéo so sánh **Before / After** (`Compare`, `Cleaned`, `Original`), hiển thị thông số xử lý (`kích thước ảnh`, `vùng watermark`, `thời gian ms`) và tùy chọn tải xuống **PNG / WebP / JPG**.

### 5. Công cụ Remove Background (`/tools/remove-background`)

- Tách nền ảnh **100% cục bộ trên trình duyệt** bằng AI segmentation của `@imgly/background-removal` (`v1.7.0`, WebAssembly / WebGPU).
- Cho phép chọn chất lượng model trước khi chạy: **Fast (`isnet_quint8`, ~40MB)** hoặc **Quality (`isnet_fp16`, ~80MB)**; tự động cache model trong trình duyệt sau lần tải đầu tiên.
- Màn hình loading hiển thị **tiến trình thực (`%`)** cho giai đoạn tải model và tách nền.
- Thanh kéo so sánh **Before / After** (`Compare`, `Cutout`, `Original`), bộ chọn **màu nền xem trước & xuất** (**Trong suốt**, **Trắng**, **Tối**, hoặc **Custom color**) và tải xuống **PNG / WebP**.

### 6. Công cụ Xem & Định dạng JSON (`/tools/json-viewer`)

- Phân tích, định dạng và duyệt dữ liệu JSON lồng nhiều cấp **100% cục bộ trên trình duyệt**, tự động giải mã chuỗi JSON bị escape từ log/API.
- Khung nhập dạng code editor nhẹ có **cột số dòng**, tô đỏ dòng lỗi, hỗ trợ phím `Tab` (2 khoảng trắng), phím tắt `Ctrl + Enter` để phân tích nhanh, kéo thả tệp `.json`, cùng các nút **Định dạng**, **Thu gọn**, **Sao chép**, **Dữ liệu mẫu**, **Xóa**.
- Chẩn đoán lỗi cú pháp chi tiết (`Dòng / Cột`, đoạn trích lỗi kèm mũi tên `^`, gợi ý nguyên nhân), nút **Tới chỗ lỗi** và **Thử tự sửa** (dấu nháy đơn, dấu phẩy thừa, khóa thiếu ngoặc kép, `undefined`).
- Hiển thị kết quả trong **modal toàn màn hình** với 2 chế độ: **Dạng cây** và **Dạng logs** (phong cách `console.log` trên DevTools nền sáng), hỗ trợ **Mở hết / Đóng hết**, **Tìm kiếm** theo khóa hoặc giá trị, và nút sao chép nhanh **Path / Copy** ngay cạnh từng dòng.

### 7. Các trang & route phụ trợ

- **AI Agents (`/ai-agents`)**: Trang giới thiệu & không gian chờ tính năng AI Agents (`views/pages/ai-agents.njk`).
- **Health Check (`/health`)**: Trả về JSON `{ "status": "ok" }`.
- **Trang lỗi (`404` / `500`)**: Xử lý route không tồn tại (`views/errors/404.njk`) và lỗi hệ thống (`views/errors/500.njk`).

---

## Cấu trúc thư mục

```text
my-devtools/
├── docs/                                # Tài liệu kỹ thuật từng công cụ
│   ├── gemini-watermark-remover.md
│   └── remove-background.md
├── public/
│   ├── css/
│   │   ├── components/                  # CSS header, hero, featured-tools, footer
│   │   ├── pages/                       # CSS inner-page, tools-page, tool-detail
│   │   ├── tools/                       # CSS riêng cho từng công cụ
│   │   └── style.css                    # CSS nền tảng & custom scrollbar
│   ├── images/                          # Ảnh nền, minh họa, logo
│   ├── js/
│   │   ├── tools/                       # Logic client-side từng công cụ
│   │   ├── featured-slider.js
│   │   └── header-nav.js
│   └── favicon.ico
├── src/
│   ├── routes/
│   │   └── index.js                     # Định nghĩa route & danh sách TOOLS
│   ├── app.js                           # Cấu hình Express, Nunjucks, static & error handlers
│   └── server.js                        # Khởi chạy HTTP server
├── views/
│   ├── components/
│   │   ├── tools/                       # Template từng công cụ
│   │   ├── featured-tools.njk
│   │   ├── footer.njk
│   │   ├── header.njk
│   │   ├── hero.njk
│   │   └── tool-card.njk
│   ├── errors/                          # 404.njk, 500.njk
│   ├── layouts/                         # base.njk
│   └── pages/                           # home.njk, tools.njk, tool-detail.njk, ai-agents.njk
└── package.json
```

---

## Yêu cầu & Cách chạy

- **Yêu cầu:** Node.js `>= 20` (dự án đang chạy với Node.js `v24.18.0`).
- **Cài đặt dependencies:**
  ```powershell
  npm install
  ```
- **Chạy chế độ phát triển (tự restart khi sửa file):**
  ```powershell
  npm run dev
  ```
- **Chạy chế độ thông thường:**
  ```powershell
  npm start
  ```
- **Biến môi trường:**
  - `PORT`: Cổng chạy server (mặc định `3000`).
  - `NODE_ENV`: Đặt `production` để bật cache template của Nunjucks.

### Cấu hình Database (MySQL / TiDB Cloud)
1. Tạo tệp `.env` từ mẫu `.env.example` và điền thông tin cluster TiDB Cloud của bạn (`DB_HOST`, `DB_PORT=4000`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`) hoặc dùng `DATABASE_URL`.
2. Kiểm tra kết nối database qua endpoint `GET /health/db`.

---

## Tài liệu kỹ thuật chi tiết

- [docs/gemini-watermark-remover.md](docs/gemini-watermark-remover.md)
- [docs/remove-background.md](docs/remove-background.md)
