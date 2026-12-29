import { mock } from './mock'
import type { Exam, ExamInfo, Group, Media, NewExam, Page, Question, User } from './types'

// Đặt VITE_API_URL (ví dụ http://localhost:3000/api/v1) để dùng server thật. Để trống thì dùng dữ liệu giả.
const BASE: string | undefined = (import.meta as any).env.VITE_API_URL?.replace(/\/+$/, '')
export const isMock = !BASE
const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng', ACCOUNT_LOCKED: 'Đăng nhập sai nhiều lần. Thử lại sau ít phút.',
  VALIDATION_ERROR: 'Dữ liệu không hợp lệ', SESSION_EXPIRED: 'Phiên đã hết hạn, hãy đăng nhập lại',
  EXAM_INCOMPLETE: 'Đề chưa đủ câu nên chưa xuất bản được', FORBIDDEN: 'Tài khoản này không có quyền quản trị',
  ACCOUNT_DISABLED: 'Tài khoản đã bị khóa', NOT_FOUND: 'Không tìm thấy dữ liệu', RATE_LIMITED: 'Gửi quá nhiều yêu cầu, hãy chờ một lát',
  NETWORK: 'Không kết nối được server',
}
type Details = { errors?: string[]; fields?: { path: string; message: string }[] }
/** `issues` là danh sách lý do cụ thể server gửi kèm, ví dụ từng câu sai khi nhập đề. */
export class ApiError extends Error {
  issues: string[]
  constructor(public code: string, details?: Details, serverMessage?: string) {
    const issues = details?.errors ?? details?.fields?.map(f => f.message) ?? []
    const more = issues.length > 3 ? ` và ${issues.length - 3} lỗi khác` : ''
    super((MESSAGES[code] ?? serverMessage ?? `Có lỗi xảy ra (${code})`) + (issues.length ? `: ${issues.slice(0, 3).join('; ')}${more}` : ''))
    this.issues = issues
  }
}
type Tokens = { accessToken: string; refreshToken: string }
const tokens = (): Tokens | null => JSON.parse(sessionStorage.getItem('tokens') ?? 'null')
const keep = (t: Tokens) => sessionStorage.setItem('tokens', JSON.stringify({ accessToken: t.accessToken, refreshToken: t.refreshToken }))
const forget = () => { sessionStorage.removeItem('tokens'); sessionStorage.removeItem('myId') }
export const myId = () => sessionStorage.getItem('myId')
let refreshing: Promise<void> | null = null

async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  if (!BASE) return mock(method, path, body) as T
  const form = body instanceof FormData, t = tokens()
  const res = await fetch(BASE + path, {
    method, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    headers: { ...(!form && { 'Content-Type': 'application/json' }), ...(t && { Authorization: `Bearer ${t.accessToken}` }) },
  }).catch(() => { throw new ApiError('NETWORK') })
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
  if (code === 'SESSION_EXPIRED') { forget(); location.reload() }
  throw new ApiError(code, data?.error?.details, data?.error?.message)
}

const logout = async () => {
  await request('POST', '/auth/logout', { refreshToken: tokens()?.refreshToken }).catch(() => {})
  forget()
}

export const api = {
  async login(email: string, password: string) {
    const session = await request<Tokens & { user: User }>('POST', '/auth/login', { email, password })
    keep(session)
    // Học viên vẫn đăng nhập được, nên phải tự kiểm tra quyền
    if (session.user.role !== 'admin') { await logout(); throw new ApiError('FORBIDDEN') }
    sessionStorage.setItem('myId', session.user.id)
  },
  logout,
  exams: (page: number) => request<Page<ExamInfo>>('GET', `/admin/exams?page=${page}&limit=20`),
  exam: (id: string) => request<Exam>('GET', `/admin/exams/${id}`),
  createExam: (x: NewExam) => request<Exam>('POST', '/admin/exams', x),
  importExam: (file: unknown) => request<{ created: boolean; contentChanged: boolean; exam: Exam }>('POST', '/admin/exams/import', file),
  updateExam: (id: string, p: Partial<NewExam>) => request<Exam>('PATCH', `/admin/exams/${id}`, p),
  publish: (id: string) => request<Exam>('POST', `/admin/exams/${id}/publish`),
  removeExam: (id: string) => request('DELETE', `/admin/exams/${id}`),
  addGroup: (examId: string, { id: _, ...g }: Group) => request<Group>('POST', `/admin/exams/${examId}/groups`, g),
  updateGroup: ({ id, partNo: _, ...g }: Group) => request<Group>('PATCH', `/admin/groups/${id}`, g),
  addQuestion: (examId: string, { id: _, ...q }: Question) => request<Question>('POST', `/admin/exams/${examId}/questions`, q),
  updateQuestion: ({ id, orderNo, groupId, content, options, correctOption, explanation, difficulty }: Question) =>
    request<Question>('PATCH', `/admin/questions/${id}`, { orderNo, groupId, content, options, correctOption, explanation, difficulty }),
  removeQuestion: (id: string) => request('DELETE', `/admin/questions/${id}`),
  upload(file: File) { const f = new FormData(); f.append('file', file); return request<Media>('POST', '/admin/media', f) },
  users: (q: string, page: number) => request<Page<User>>('GET', `/admin/users?q=${encodeURIComponent(q)}&page=${page}&limit=20`),
  setStatus: (id: string, status: User['status']) => request<User>('PATCH', `/admin/users/${id}/status`, { status }),
}
