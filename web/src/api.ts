import { mock } from './mock'
import type { Exam, ExamInfo, Group, Page, Question, User } from './types'

// Đặt VITE_API_URL (ví dụ http://localhost:3000/api/v1) để dùng server thật. Để trống thì dùng dữ liệu giả.
const BASE: string | undefined = (import.meta as any).env.VITE_API_URL
const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng', ACCOUNT_LOCKED: 'Đăng nhập sai nhiều lần. Thử lại sau ít phút.',
  VALIDATION_ERROR: 'Dữ liệu không hợp lệ', SESSION_EXPIRED: 'Phiên đã hết hạn, hãy đăng nhập lại',
  EXAM_INCOMPLETE: 'Đề chưa đủ câu nên chưa xuất bản được', FORBIDDEN: 'Tài khoản này không có quyền quản trị',
  ACCOUNT_DISABLED: 'Tài khoản đã bị khóa', NOT_FOUND: 'Không tìm thấy dữ liệu', RATE_LIMITED: 'Gửi quá nhiều yêu cầu, hãy chờ một lát',
}
export class ApiError extends Error {
  constructor(public code: string, public details?: unknown) { super((MESSAGES[code] ?? `Có lỗi xảy ra (${code})`) + (typeof details === 'string' ? `: ${details}` : '')) }
}
type Tokens = { accessToken: string; refreshToken: string }
const tokens = (): Tokens | null => JSON.parse(sessionStorage.getItem('tokens') ?? 'null')
const keep = (t: Tokens) => sessionStorage.setItem('tokens', JSON.stringify({ accessToken: t.accessToken, refreshToken: t.refreshToken }))
let refreshing: Promise<void> | null = null

async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  if (!BASE) return mock(method, path, body) as T
  const form = body instanceof FormData, t = tokens()
  const res = await fetch(BASE + path, {
    method, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    headers: { ...(!form && { 'Content-Type': 'application/json' }), ...(t && { Authorization: `Bearer ${t.accessToken}` }) },
  })
  const data = await res.json().catch(() => null)
  if (res.ok) return data as T
  const code: string = data?.error?.code ?? `HTTP_${res.status}`
  if (code === 'TOKEN_EXPIRED' && retry) {
    // Chỉ một lượt làm mới tại một thời điểm
    refreshing ??= request<Tokens>('POST', '/auth/refresh', { refreshToken: tokens()?.refreshToken }, false)
      .then(keep).finally(() => { refreshing = null })
    await refreshing
    return request<T>(method, path, body, false)
  }
  if (code === 'SESSION_EXPIRED') { sessionStorage.removeItem('tokens'); location.reload() }
  throw new ApiError(code, data?.error?.details)
}

export const api = {
  async login(email: string, password: string) {
    keep(await request<Tokens>('POST', '/auth/login', { email, password }))
    try { await request('GET', '/admin/users?limit=1') } // tài khoản học viên sẽ nhận 403
    catch (e) { sessionStorage.removeItem('tokens'); throw e }
  },
  async logout() {
    await request('POST', '/auth/logout', { refreshToken: tokens()?.refreshToken }).catch(() => {})
    sessionStorage.removeItem('tokens')
  },
  exams: (page: number) => request<Page<ExamInfo>>('GET', `/admin/exams?page=${page}&limit=20`),
  exam: (id: string) => request<Exam>('GET', `/admin/exams/${id}`),
  createExam: (title: string, year: number) => request<{ id: string }>('POST', '/admin/exams', { title, year }),
  addGroup: (examId: string, partNo: number) => request<{ id: string }>('POST', `/admin/exams/${examId}/groups`, { partNo }),
  addQuestion: (examId: string, q: Omit<Question, 'id'>) => request<{ id: string }>('POST', `/admin/exams/${examId}/questions`, q),
  importExam: (x: Exam) => request('POST', '/admin/exams/import', x),
  updateExam: (id: string, p: Partial<ExamInfo>) => request('PATCH', `/admin/exams/${id}`, p),
  publish: (id: string) => request('POST', `/admin/exams/${id}/publish`),
  removeExam: (id: string) => request('DELETE', `/admin/exams/${id}`),
  updateGroup: ({ id, ...g }: Group) => request('PATCH', `/admin/groups/${id}`, g),
  updateQuestion: ({ id, ...q }: Question) => request('PATCH', `/admin/questions/${id}`, q),
  removeQuestion: (id: string) => request('DELETE', `/admin/questions/${id}`),
  upload(file: File) { const f = new FormData(); f.append('file', file); return request<{ url: string }>('POST', '/admin/media', f) },
  users: (q: string, page: number) => request<Page<User>>('GET', `/admin/users?q=${encodeURIComponent(q)}&page=${page}&limit=20`),
  setStatus: (id: string, status: User['status']) => request('PATCH', `/admin/users/${id}/status`, { status }),
}
