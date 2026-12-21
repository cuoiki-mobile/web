# Web quản trị ProTOEIC

    npm install
    npm run dev

Dữ liệu giả (mặc định): admin@protoeic.local / 123456.
Server thật: tạo file `.env` có dòng `VITE_API_URL=http://localhost:3000/api/v1`.

## Cần chốt với BE (02-api.md chưa ghi)
- Body login: {email, password}; trả về accessToken, refreshToken
- JSON nhập đề: title, year, groups[] {id, partNo, passage, imageUrl, audioUrl, transcript}, questions[] {groupId, order, partNo, content, options[], correctAnswer, explanation, difficulty}
- GET /admin/exams trả dạng phân trang, mỗi đề có status (draft/published), questionCount
- POST /admin/media: field `file`, trả {url}
- PATCH /admin/users/:id/status: {status: active|disabled}
- Server cần bật CORS cho địa chỉ web
- API chưa có đường gỡ xuất bản
