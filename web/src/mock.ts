// Server giả theo be/02-api.md, lưu trong trình duyệt
import { ApiError } from './api'
import type { Exam, User } from './types'
type DB = { exams: Exam[]; users: User[] }
const seed: DB = { exams: [], users: [{ id: 'u2', email: 'hocvien@protoeic.local', displayName: 'Học viên thử', status: 'active' }] }

export async function mock(method: string, path: string, body?: any): Promise<unknown> {
  const db: DB = JSON.parse(localStorage.getItem('mockdb') ?? 'null') ?? structuredClone(seed)
  const url = new URL(path, 'http://x'), [, root, a, b] = url.pathname.split('/')
  const done = (out: unknown = {}) => { localStorage.setItem('mockdb', JSON.stringify(db)); return out }
  const page = (items: unknown[]) => { const p = +(url.searchParams.get('page') ?? 1); return { items: items.slice((p - 1) * 20, p * 20), total: items.length, page: p, limit: 20 } }

  if (url.pathname === '/auth/login') {
    if (body.password !== '123456' || body.email !== 'admin@protoeic.local') throw new ApiError('INVALID_CREDENTIALS')
    return { accessToken: 'mock', refreshToken: 'mock' }
  }
  if (root === 'auth') return {}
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
    // Đề Đọc 100 câu hoặc đề đủ 200 câu
    if (![100, 200].includes(e.questions.length)) throw new ApiError('EXAM_INCOMPLETE')
    e.status = 'published'; return done()
  }
  if (method === 'PATCH') { Object.assign(e, body); return done() }
  if (method === 'DELETE') { db.exams = db.exams.filter(x => x !== e); return done() }
  return e
}
