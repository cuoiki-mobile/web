# Web quản trị ProTOEIC

    npm install
    npm run dev

Dữ liệu giả (mặc định): admin@protoeic.local / 123456. Dữ liệu giả lưu trong localStorage của trình duyệt (xóa khóa `mockdb` để làm lại từ đầu).
Tài khoản học viên thử: hocvien@protoeic.local / 123456 (đăng nhập web bị từ chối vì không có quyền quản trị; sau khi khóa sẽ báo tài khoản bị khóa).
Server thật: tạo file `.env` có dòng `VITE_API_URL=http://localhost:3000/api/v1`.

## Cần chốt với BE (02-api.md chưa ghi)
- Body login: {email, password}; trả về accessToken, refreshToken
- JSON nhập đề: title, year, groups[] {id, partNo, passage, imageUrl, audioUrl, transcript}, questions[] {groupId, order, partNo, content, options[], correctAnswer, explanation, difficulty}
- GET /admin/exams trả dạng phân trang, mỗi đề có status (draft/published), questionCount
- POST /admin/media: field `file`, trả {url}
- PATCH /admin/users/:id/status: {status: active|disabled}
- Server cần bật CORS cho địa chỉ web
- API chưa có đường gỡ xuất bản
- Endpoint mới web đang gọi, cần BE bổ sung:
  - POST /admin/exams {title, year} -> {id} (tạo đề, trạng thái draft)
  - POST /admin/exams/:id/groups {partNo} -> {id}
  - POST /admin/exams/:id/questions {partNo, order, content, options[], correctAnswer, explanation, difficulty, groupId?} -> {id}
- Xuất bản: BE phải từ chối (EXAM_INCOMPLETE, kèm details là chuỗi mô tả) nếu đề không đủ 200 câu đúng số câu từng Part (6-25-39-30-30-16-54) và cũng không phải đề Đọc 100 câu (Part 5–7: 30-16-54)
