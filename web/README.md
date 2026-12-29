# Web quản trị ProTOEIC

    npm install
    npm run dev

Server thật: tạo file `.env` cạnh `package.json` rồi chạy lại `npm run dev`:

    VITE_API_URL=http://localhost:3000/api/v1

Địa chỉ phải có `/api/v1`. Backend phải ghi địa chỉ web trong `CORS_ORIGINS`. Đăng nhập bằng tài khoản tạo từ `npm run create-admin` ở backend.

Không có `.env` thì web dùng **dữ liệu giả** lưu trong trình duyệt (khóa `mockdb2` của localStorage) và hiện cảnh báo vàng. Đề tạo ở chế độ này không lên app. Tài khoản: admin@protoeic.local / 123456.

## Đưa đề lên app

1. Tạo đề trên web hoặc nhập file JSON (mẫu: `sample/de-doc-mau.json`). Đề luôn là bản nháp, app chưa thấy.
2. Đủ câu thì bấm **Xuất bản**. Đề đầy đủ cần đúng số câu từng Part 6-25-39-30-30-16-54, đề Đọc hoặc Nghe cần 100 câu.

File mẫu chỉ có 5 câu nên nhập được nhưng chưa xuất bản được.

Cấu trúc API và file JSON: `doc/api/web.md` trong repo backend.
