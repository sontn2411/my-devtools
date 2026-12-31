# Tài liệu kỹ thuật: Gemini Watermark Remover

## 1. Kiến trúc đang triển khai — Phương án B (Client-side HTML5 Canvas)

Hiện tại, công cụ tại `/tools/gemini-watermark-remover` chạy **100% phía trình duyệt (Client-side)** bằng browser ESM SDK chính thức từ gói `@pilio/gemini-watermark-remover` (`/vendor/gemini-watermark-remover/sdk/browser.js`, ánh xạ tới `node_modules/@pilio/gemini-watermark-remover/src`).

### Cơ chế hoạt động (Reverse Alpha Blending)
- Khi Gemini gắn watermark bán trong suốt lên ảnh gốc, mỗi pixel trong vùng watermark tuân theo công thức alpha compositing:
  `C_watermarked = alpha * C_logo + (1 - alpha) * C_original`
- Engine khôi phục pixel gốc bằng phép toán đảo ngược (`Reverse Alpha Blending`):
  `C_original = (C_watermarked - alpha * C_logo) / (1 - alpha)`
- Sử dụng các alpha map nhúng sẵn (`48x48`, `96x96`, `36-v2`, `96-20260520`, `outline-light`, `outline-dark`) kèm bộ phát hiện thích ứng (`adaptiveDetector`) và xử lý đa lớp (`multiPassRemoval`) từ `@pilio/gemini-watermark-remover`.

### Cấu trúc tệp (Phương án B)
- `src/app.js`: Mount tĩnh `node_modules/@pilio/gemini-watermark-remover/src` tại `/vendor/gemini-watermark-remover`.
- `views/components/tools/gemini-watermark-remover.njk`: Giao diện dropzone, thanh trạng thái, khung so sánh Before/After, chọn định dạng xuất (`PNG`, `WebP`, `JPG`) và nút tải xuống.
- `public/css/tools/gemini-watermark-remover.css`: Style kính mờ đồng bộ với giao diện trang.
- `public/js/tools/gemini-watermark-remover.js`: Module ESM xử lý kéo-thả / chọn file / dán `Ctrl+V`, gọi `removeWatermarkFromImage(img)`, hiển thị so sánh và xuất file.

### Ưu điểm
- Ảnh không rời khỏi thiết bị người dùng (bảo mật & riêng tư tuyệt đối).
- Tốc độ xử lý tức thì, 0 tải lên server.

---

## 2. Ghi chú dự phòng — Phương án A (Server-side với Express + `@pilio/gemini-watermark-remover`)

Khi cần chuyển sang xử lý phía server trong tương lai (ví dụ: xử lý hàng loạt file lớn, tích hợp API cho client khác, hoặc lưu lịch sử xử lý), có thể triển khai theo kiến trúc sau:

1. **Cài thêm middleware upload:**
   - Cài `multer` (và `sharp` nếu dùng SDK Node của `@pilio/gemini-watermark-remover`).
   - Giới hạn kích thước file (ví dụ tối đa `15MB`) và chỉ cho phép MIME type `image/png`, `image/jpeg`, `image/webp`.
2. **Tạo Service xử lý (`src/services/geminiWatermarkService.js`):**
   - Dùng `removeWatermarkFromImageData` từ `@pilio/gemini-watermark-remover/image-data` (hoặc gọi CLI `gwr` qua `node:child_process` `execFile` — **không dùng shell** để tránh command injection).
   - Lưu file tạm vào thư mục riêng theo từng request và **luôn xóa file tạm trong khối `finally`**.
3. **Tạo API Router (`src/routes/api.js`):**
   - Gắn tại `/api` trong `src/app.js`.
   - Endpoint `POST /api/tools/gemini-watermark-remover` nhận `multipart/form-data`, trả về ảnh đã xử lý hoặc JSON metadata + URL tải tạm.
   - Trả mã lỗi rõ ràng (`400` sai định dạng/thiếu file, `413` vượt dung lượng, `500` lỗi xử lý — không lộ stack trace ra client).
4. **Cập nhật Frontend (`public/js/tools/gemini-watermark-remover.js`):**
   - Thay bước gọi `removeWatermarkFromImage(img)` bằng `fetch('/api/tools/gemini-watermark-remover', { method: 'POST', body: formData })`.
