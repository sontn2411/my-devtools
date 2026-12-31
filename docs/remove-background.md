# Tài liệu kỹ thuật: Remove Background

## 1. Kiến trúc đang triển khai — Client-side (`@imgly/background-removal`)

Hiện tại, công cụ tại `/tools/remove-background` chạy **100% phía trình duyệt (Client-side)** bằng thư viện [`@imgly/background-removal`](https://www.npmjs.com/package/@imgly/background-removal) (`v1.7.0`, nạp qua `https://esm.sh/@imgly/background-removal@1.7.0`).

### Cơ chế hoạt động
- Sử dụng mô hình AI segmentation (**ISNet**) chạy trên **WebAssembly / WebGPU** thông qua `onnxruntime-web`.
- Hỗ trợ 2 tùy chọn chất lượng model:
  - `isnet_quint8` (**Fast**, ~40 MB) — mặc định, cân bằng tốc độ và chất lượng.
  - `isnet_fp16` (**Quality**, ~80 MB) — độ chính xác cao hơn cho ảnh nhiều chi tiết.
- Sau lần tải đầu tiên, trọng số model và WASM được trình duyệt tự động cache (Cache API / IndexedDB), các lần dùng sau chạy gần như tức thì.
- Hỗ trợ callback `progress(key, current, total)` để hiển thị tiến trình tải model và tách nền theo phần trăm (`%`).
- Kết quả tách nền được ghép với nền tùy chọn (**Trong suốt**, **Trắng**, **Đen**, hoặc **Màu tùy chọn**) ngay trên `<canvas>` trước khi xem trước và tải xuống (`PNG` / `WebP`).

### Cấu trúc tệp (Client-side)
- `views/components/tools/remove-background.njk`: Giao diện chọn model, dropzone, loading theo `%`, khung so sánh Before/After, chọn màu nền và nút tải xuống.
- `public/css/tools/remove-background.css`: Style kính mờ đồng bộ với giao diện dự án.
- `public/js/tools/remove-background.js`: Module ESM xử lý kéo-thả / chọn file / dán `Ctrl+V`, gọi `removeBackground()`, ghép màu nền trên Canvas và xuất file.

---

## 2. Ghi chú dự phòng — Server-side (`@imgly/background-removal-node` + `multer`)

Khi cần chuyển sang xử lý phía server trong tương lai (ví dụ: xử lý hàng loạt ảnh độ phân giải rất lớn, giảm tải cho thiết bị di động cấu hình yếu, hoặc cung cấp API):

1. **Cài đặt gói server:**
   - Cài `@imgly/background-removal-node` và `multer`.
   - Giới hạn định dạng (`image/png`, `image/jpeg`, `image/webp`) và dung lượng upload (ví dụ tối đa `15MB`).
2. **Tạo Service (`src/services/removeBackgroundService.js`):**
   - Gọi `removeBackground(inputPath, { model: 'medium' })` phía Node.js.
   - Lưu file tạm theo từng request và **luôn dọn dẹp file tạm trong khối `finally`**.
3. **Tạo API Router (`src/routes/api.js`):**
   - Endpoint `POST /api/tools/remove-background` nhận `multipart/form-data`, trả về ảnh PNG đã tách nền.
   - Trả mã lỗi chuẩn (`400` sai định dạng/thiếu file, `413` vượt dung lượng, `500` lỗi xử lý — không lộ stack trace).
4. **Cập nhật Frontend (`public/js/tools/remove-background.js`):**
   - Thay lời gọi `removeBackground(file, ...)` bằng `fetch('/api/tools/remove-background', { method: 'POST', body: formData })`.
