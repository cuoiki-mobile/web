// Server giả theo be/02-api.md, lưu trong trình duyệt
import { ApiError } from './api'
import { FULL_TEST, READING_TEST, countByPart, type Exam, type User } from './types'
type DB = { exams: Exam[]; users: User[] }
const seed: DB = { exams: [], users: [{ id: 'u2', email: 'hocvien@protoeic.local', displayName: 'Học viên thử', status: 'active' }, { id: 'u3', email: 'hocvien2@protoeic.local', displayName: 'Học viên thử 2', status: 'active' }] }

export async function mock(method: string, path: string, body?: any): Promise<unknown> {
  const db: DB = JSON.parse(localStorage.getItem('mockdb') ?? 'null') ?? structuredClone(seed)
  const url = new URL(path, 'http://x'), [, root, a, b, c] = url.pathname.split('/')
  const done = (out: unknown = {}) => { localStorage.setItem('mockdb', JSON.stringify(db)); return out }
  const page = (items: unknown[]) => { const p = +(url.searchParams.get('page') ?? 1); return { items: items.slice((p - 1) * 20, p * 20), total: items.length, page: p, limit: 20 } }

  if (url.pathname === '/auth/login') {
    const student = db.users.find(u => u.email === body.email)
    if (student && body.password === '123456') {
      if (student.status === 'disabled') throw new ApiError('ACCOUNT_DISABLED')
      return { accessToken: 'student', refreshToken: 'student' } // học viên đăng nhập được nhưng không có quyền quản trị
    }
    if (body.password !== '123456' || body.email !== 'admin@protoeic.local') throw new ApiError('INVALID_CREDENTIALS')
    return { accessToken: 'mock', refreshToken: 'mock' }
  }
  if (root === 'auth') return {}
  if (root === 'admin' && JSON.parse(sessionStorage.getItem('tokens') ?? 'null')?.accessToken === 'student') throw new ApiError('FORBIDDEN')
  if (a === 'media') return { url: URL.createObjectURL((body as FormData).get('file') as File) }
  if (a === 'users') {
    if (method === 'PATCH') { db.users.find(u => u.id === b)!.status = body.status; return done() }
    const q = url.searchParams.get('q') ?? ''
    return page(db.users.filter(u => u.email.includes(q)))
  }
  if (a === 'groups') { Object.assign(db.exams.flatMap(e => e.groups).find(g => g.id === b)!, body); return done() }
  if (a === 'questions') {
    for (const e of db.exams) {
      const q = e.questions.find(q => q.id === b); if (!q) continue
      if (method === 'DELETE') { e.questions = e.questions.filter(x => x !== q); e.status = 'draft' } else Object.assign(q, body)
    }
    return done()
  }
  if (a === 'exams' && !b && method === 'POST') {
    const id = crypto.randomUUID()
    db.exams.unshift({ id, title: body.title, year: body.year, status: 'draft', groups: [], questions: [] })
    return done({ id })
  }
  if (a === 'exams' && c === 'groups' && method === 'POST') {
    const e = db.exams.find(e => e.id === b); if (!e) throw new ApiError('NOT_FOUND')
    const g = { id: crypto.randomUUID(), partNo: body.partNo }; e.groups.push(g); return done({ id: g.id })
  }
  if (a === 'exams' && c === 'questions' && method === 'POST') {
    const e = db.exams.find(e => e.id === b); if (!e) throw new ApiError('NOT_FOUND')
    const q = { ...body, id: crypto.randomUUID() }; e.questions.push(q); e.questions.sort((x, y) => x.order - y.order)
    e.status = 'draft'; return done({ id: q.id })
  }
  if (b === 'import') {
    const gid = new Map<string, string>((body.groups ?? []).map((g: any) => [g.id, crypto.randomUUID()]))
    db.exams.unshift({ id: crypto.randomUUID(), title: body.title, year: body.year, status: 'draft',
      groups: (body.groups ?? []).map((g: any) => ({ ...g, id: gid.get(g.id) })),
      questions: body.questions.map((q: any) => ({ ...q, id: crypto.randomUUID(), groupId: gid.get(q.groupId) })) })
    return done()
  }
  if (!b) return page(db.exams.map(({ questions, groups, ...e }) => ({ ...e, questionCount: questions.length })))
  const e = db.exams.find(e => e.id === b); if (!e) throw new ApiError('NOT_FOUND')
  if (url.pathname.endsWith('/publish')) {
    // Đề đủ 200 câu đúng số câu từng Part, hoặc đề Đọc 100 câu (Part 5–7)
    const ok = (want: Record<number, number>) => e.questions.every(q => q.partNo in want) && Object.entries(want).every(([p, n]) => e.questions.filter(q => q.partNo === +p).length === n)
    if (!ok(FULL_TEST) && !ok(READING_TEST)) throw new ApiError('EXAM_INCOMPLETE',
      `cần 200 câu (Part 1–7: 6-25-39-30-30-16-54) hoặc phần Đọc 100 câu (Part 5–7: 30-16-54); hiện có ${e.questions.length} câu, Part 1–7: ${countByPart(e.questions).join('-')}`)
    e.status = 'published'; return done()
  }
  if (method === 'PATCH') { Object.assign(e, body); return done() }
  if (method === 'DELETE') { db.exams = db.exams.filter(x => x !== e); return done() }
  return e
}
