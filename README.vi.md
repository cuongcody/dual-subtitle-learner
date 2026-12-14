🌐 [English](README.md) | **Tiếng Việt**

# Dual Subtitle Learner cho YouTube

Chrome Extension (Manifest V3) **miễn phí 100%, không cần API key**, giúp hiển thị **phụ đề song ngữ** trực tiếp trên YouTube và cho phép **bấm vào từng từ** để tra nghĩa theo ngữ cảnh câu & lưu vào sổ từ vựng.

## Tính năng chính

- **Phụ đề song ngữ trực tiếp trên YouTube**: Chỉ cần bật phụ đề gốc (nút **CC**, ví dụ Tiếng Anh), dòng dịch Tiếng Việt (hoặc 11 ngôn ngữ khác) sẽ tự động hiện ngay bên dưới.
- **Bấm vào từ để tra nghĩa theo ngữ cảnh**: Hiển thị nghĩa Tiếng Việt, từ loại, phiên âm IPA, nút 🔊 nghe phát âm, định nghĩa Tiếng Anh và câu ngữ cảnh đang xem.
- **Tự động tạm dừng / phát tiếp**: Tự dừng video khi bạn bấm tra từ và tự phát tiếp khi đóng khung tra cứu.
- **Sổ từ vựng cá nhân**: Lưu từ kèm câu ví dụ và link mở lại đúng giây đó trên YouTube (`▶ MM:SS`), gạch chân xanh các từ đã lưu ngay trên phụ đề, lọc Đang học / Đã thuộc và **Xuất CSV** (mở được bằng Excel / Google Sheets / Anki).
- **Nút bật/tắt nhanh `DS` ngay trên thanh điều khiển YouTube**, hoạt động mượt ở cả chế độ thường, rạp hát và toàn màn hình (Fullscreen).

## Hướng dẫn cài đặt lên Chrome

1. Mở trình duyệt Chrome, truy cập `chrome://extensions/`.
2. Bật chế độ **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `dual-subtitle-learner`.
4. Mở một video YouTube, bật nút **CC** (phụ đề gốc Tiếng Anh) — phụ đề song ngữ sẽ hiện ngay lập tức!

## Kiểm thử

```bash
node scripts/verify.mjs
```
