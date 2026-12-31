🌐 [English](README.md) | **Tiếng Việt**

# Watchword CC

*Tên cũ: Dual Subtitle Learner cho YouTube.*

Tiện ích mở rộng đa trình duyệt (Manifest V3) hỗ trợ **Chrome, Microsoft Edge, Brave, Opera, Vivaldi, Firefox (Desktop & Android) và Safari (macOS & iOS/iPadOS)** — hiển thị **phụ đề song ngữ** trực tiếp trên YouTube kèm **phiên âm IPA**, **Karaoke highlight từng từ**, **dịch trước 0ms** và **sổ từ vựng ôn tập**.

## Tính năng chính

- **Phụ đề song ngữ & Dịch trước 0ms**: Tự động dịch trước toàn bộ video chạy ngầm (kể cả khi đang pause), có vòng tròn `%` tiến độ và lưu cache 20 video gần nhất.
- **Động cơ dịch Miễn phí & AI**:
  - **Miễn phí**: Microsoft Translate (Natural — Mặc định), Google Translate, và Chrome Built-in Translator offline.
  - **AI**: Cloud AI (bằng tài khoản được cho phép) hoặc tự nhập Gemini / Claude API key, tự động lùi về Microsoft Translate khi Cloud AI không khả dụng.
- **Phiên âm IPA chuẩn & Karaoke Highlight**: Hiển thị phiên âm IPA trên từng từ tiếng Anh (từ điển CMU 134k+ từ) và bôi sáng từng từ theo lời nhân vật nói.
- **Tra từ / cụm từ theo ngữ cảnh**: Click từ (hoặc `Shift+Click` cụm từ) để tự dừng video, xem nghĩa theo ngữ cảnh và tự lưu vào Sổ từ vựng + Ôn tập Cloze + Xuất Anki `.tsv` / CSV.
- **Tùy biến giao diện tự do**: Đổi màu chữ gốc, bản dịch, highlight, màu nền & độ mờ (0–100%), kéo thả vị trí phụ đề và phím tắt (`A/S/D/V`).
- **Lặp câu & Giảm tốc độ**: Lặp lại một câu phụ đề (`R` hoặc 🔁) và giảm tốc độ phát xuống 0.75× / 0.5× để nghe rõ đoạn nói nhanh.
- **Chấm điểm phát âm**: Click vào 1 từ để highlight và đọc thử ngay (double-click để tra nghĩa), hoặc nhấn 🎤 để đọc cả câu phụ đề và xem từ nào đúng/sai cùng điểm % (Chrome, Edge, Safari).
- **Phân tích ngữ pháp bằng AI**: Một cú nhấp trong popup từ vựng giải thích cấu trúc câu, thì và thành ngữ bằng ngôn ngữ của bạn (cần Claude hoặc Gemini).
- **Tab Write — Sửa câu**: Dán câu vào popup để sửa ngữ pháp và chính tả, xem lý do, xem bản dịch và click vào từ bất kỳ để lưu. Chọn cách kiểm tra: **Free** (LanguageTool kết hợp bộ kiểm tra offline, chỉ tiếng Anh), hoặc **Claude** / **Gemini** bằng API key riêng để sửa mọi ngôn ngữ và có thêm cách nói trang trọng, thân mật, dễ hiểu hơn và theo band IELTS. AI bạn chọn trong Settings → AI & translation được dùng cho phụ đề, tra từ, ngữ pháp và viết.
- **Trên các trang web khác (tùy chọn, mặc định tắt)**: Gạch chân lỗi chính tả và ngữ pháp tiếng Anh khi bạn gõ (kiểm tra ngay trên máy), tô sáng từ đã lưu trên mọi trang và double-click vào từ bất kỳ để tra nghĩa.
- **Giao diện tối ưu cho điện thoại (`m.youtube.com`)**: Dải phụ đề ngay dưới video khi cầm dọc + chế độ tràn màn hình (`⛶`) khi xoay ngang (thay cho iOS fullscreen), tap vào từ để tra nghĩa và luyện đọc `🎤` ngay trong popup trên iPhone Safari & Firefox Android.
- **Đăng nhập & Đồng bộ đám mây**: Tùy chọn Đăng ký / Đăng nhập (`dual-subtitle-backend`) để tự động đồng bộ Sổ từ vựng (kèm tiến độ SRS & trạng thái xóa) và Transcript/bản dịch video YouTube giữa mọi thiết bị.
- **Hướng dẫn**: Tự mở sau lần cài đầu tiên, và có trong Settings → Shortcuts & help. Giải thích từng tính năng theo từng bước, kèm đoạn phim ngắn, bằng tiếng Anh và tiếng Việt.

## Hỗ trợ đa trình duyệt & Cài đặt

Tải gói cài đặt mới nhất tại [GitHub Releases](https://github.com/cuongcody/dual-subtitle-learner/releases):

- **Chrome / Brave / Opera / Vivaldi / Arc / Cốc Cốc**:
  - Tải `dual-subtitle-learner-v<VER>-chrome.zip`, giải nén, mở `chrome://extensions/` (hoặc `brave://extensions/`), bật **Developer mode** → **Load unpacked** chọn thư mục vừa giải nén.
- **Microsoft Edge**:
  - Tải `dual-subtitle-learner-v<VER>-edge.zip`, giải nén, mở `edge://extensions/`, bật **Developer mode** → **Load unpacked**.
  - **Khi cập nhật, đừng gỡ bản cũ**: gỡ ra mới là lúc cài đặt bị xóa. Giải nén bản mới, bấm **Load unpacked** lần nữa và chọn thư mục mới. Bản mới thay chỗ bản cũ và giữ nguyên cài đặt, từ vựng và đăng nhập. (Từ bản 2.8.0 trở về trước, bạn cần cài đặt lại một lần cuối, vì các bản đó có ID khác nhau theo từng thư mục.)
- **Mozilla Firefox (Desktop & Android 128+)**:
  - Tải `dual-subtitle-learner-v<VER>-firefox.zip`. Trên máy tính, mở `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → chọn file `manifest.json` (hoặc file `.zip`).
- **Safari (macOS & iOS/iPadOS)**:
  - Chạy `./scripts/convert-safari-macos.sh` (macOS) hoặc `./scripts/convert-ios-safari.sh` (iOS/iPadOS), sau đó mở Xcode để Build & Run. Chạy lại sau mỗi lần cập nhật: script chỉ thay các tệp của tiện ích và số phiên bản, giữ nguyên team ký và ID ứng dụng.

**Dùng trên điện thoại hoặc TV?** Xem hướng dẫn chi tiết từng bước cho iPhone, Android và TV tại [docs/mobile-and-tv-setup.md](docs/mobile-and-tv-setup.md).

## Build & Kiểm thử

```bash
# Chạy kiểm tra manifest, cú pháp, CSP và unit tests
node scripts/verify.mjs

# Build trọn bộ gói cho Chrome, Edge và Firefox vào dist/
./scripts/package.sh
```
