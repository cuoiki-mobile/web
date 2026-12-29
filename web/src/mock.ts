// Server giả theo doc/api/web.md, lưu trong trình duyệt. Đề tạo ở đây KHÔNG lên app.
import { ApiError } from './api'
import { FULL_TEST, checkQuestion, countPart, missingParts, needsGroup, partsOf, type Exam, type Group, type Question, type User } from './types'
type Saved = Omit<Exam, 'errors' | 'warnings' | 'totalQuestions'> & { code?: string }
type DB = { exams: Saved[]; users: User[] }
const user = (id: string, email: string, displayName: string, role: User['role'] = 'user'): User => ({ id, email, displayName, role, status: 'active' })
const seed: DB = { exams: [], users: [user('u1', 'admin@protoeic.local', 'Quản trị', 'admin'), user('u2', 'hocvien@protoeic.local', 'Học viên thử'), user('u3', 'hocvien2@protoeic.local', 'Học viên thử 2')] }
const KEY = 'mockdb2' // khóa `mockdb` cũ có cấu trúc khác

const invalid = (...messages: string[]) => new ApiError('VALIDATION_ERROR', { fields: messages.map(message => ({ path: 'body', message })) })
const emptyGroup = { passage: null, transcript: null, imageUrl: null, imageBytes: 0, audioUrl: null, audioBytes: 0 }

function structureErrors(e: Saved): string[] {
  if (e.type !== 'full') return e.questions.length === 100 ? [] : [`Đề cần 100 câu, đang có ${e.questions.length}`]
  return partsOf('full').filter(p => countPart(e.questions, p) !== FULL_TEST[p]).map(p => `Part ${p} cần ${FULL_TEST[p]} câu, đang có ${countPart(e.questions, p)}`)
}
const info = ({ groups, questions, ...e }: Saved) => ({ ...e, totalQuestions: questions.length })
const detail = (e: Saved): Exam => ({
  ...info(e), groups: e.groups, questions: [...e.questions].sort((a, b) => a.orderNo - b.orderNo), errors: structureErrors(e),
  warnings: e.questions.flatMap(q => {
    const missing = missingParts(q, e.groups.find(g => g.id === q.groupId)).filter(m => m !== 'giải thích')
    return missing.length ? [`Câu ${q.orderNo} (Part ${q.partNo}) thiếu ${missing.join(', ')}`] : []
  }),
})
function check(e: Saved, q: Question) {
  const errors = checkQuestion(q)
  if (!partsOf(e.type).includes(q.partNo)) errors.push(`Part ${q.partNo} không thuộc loại đề này`)
  if (needsGroup(q.partNo) ? e.groups.find(g => g.id === q.groupId)?.partNo !== q.partNo : q.groupId) errors.push('nhóm câu không hợp lệ')
  if (e.questions.some(o => o.id !== q.id && o.orderNo === q.orderNo)) errors.push('trùng số thứ tự')
  return errors.map(m => `Câu ${q.orderNo}: ${m}`)
}

export async function mock(method: string, path: string, body?: any): Promise<unknown> {
  const db: DB = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? structuredClone(seed)
  const url = new URL(path, 'http://x'), [, root, a, b, c] = url.pathname.split('/')
  const done = (out: unknown = { ok: true }) => { localStorage.setItem(KEY, JSON.stringify(db)); return out }
  const page = (items: unknown[]) => { const p = +(url.searchParams.get('page') ?? 1); return { items: items.slice((p - 1) * 20, p * 20), total: items.length, page: p, limit: 20 } }
  const missing = () => new ApiError('NOT_FOUND')

  if (url.pathname === '/auth/login') {
    const u = db.users.find(u => u.email === body.email)
    if (!u || body.password !== '123456') throw new ApiError('INVALID_CREDENTIALS')
    if (u.status === 'locked') throw new ApiError('ACCOUNT_DISABLED')
    return { accessToken: 'mock', refreshToken: 'mock', user: u }
  }
  if (root === 'auth') return { ok: true }
  if (a === 'media') { const f = (body as FormData).get('file') as File; return { url: URL.createObjectURL(f), bytes: f.size, type: f.type.startsWith('image') ? 'image' : 'audio' } }
  if (a === 'users') {
    if (method !== 'PATCH') { const q = url.searchParams.get('q') ?? ''; return page(db.users.filter(u => u.email.includes(q) || u.displayName.includes(q))) }
    const u = db.users.find(u => u.id === b); if (!u) throw missing()
    u.status = body.status; return done(u)
  }
  if (a === 'groups') {
    const g = db.exams.flatMap(e => e.groups).find(g => g.id === b); if (!g) throw missing()
    return done(Object.assign(g, body))
  }
  if (a === 'questions') {
    const e = db.exams.find(e => e.questions.some(q => q.id === b)); if (!e) throw missing()
    const q = e.questions.find(q => q.id === b)!
    if (method === 'DELETE') { e.questions = e.questions.filter(x => x !== q); if (structureErrors(e).length) e.status = 'draft'; return done() }
    const errors = check(e, { ...q, ...body }); if (errors.length) throw invalid(...errors)
    return done(Object.assign(q, body))
  }
  if (b === 'import') {
    if (!body?.code || !body.title || !body.year || !body.type || !body.source || !Array.isArray(body.questions)) throw invalid('File cần có code, title, year, type, source và questions')
    const old = db.exams.find(e => e.code === body.code)
    const ids = new Map<string, string>((body.groups ?? []).map((g: any) => [g.key, crypto.randomUUID()]))
    const e: Saved = {
      id: old?.id ?? crypto.randomUUID(), code: body.code, title: body.title, setName: body.setName ?? null, year: body.year, type: body.type, source: body.source, status: old?.status ?? 'draft',
      groups: (body.groups ?? []).map(({ key, ...g }: any): Group => ({ ...emptyGroup, ...g, id: ids.get(key)! })),
      questions: body.questions.map(({ group, answer, options, ...q }: any): Question => ({
        content: '', explanation: '', difficulty: 'medium', ...q, id: crypto.randomUUID(), groupId: ids.get(group) ?? null, correctOption: answer,
        options: Object.entries(options ?? {}).sort().map(([label, text]) => ({ label, text })) as Question['options'],
      })),
    }
    const errors = [...new Set(e.questions.flatMap(q => check(e, q)))]; if (errors.length) throw invalid(...errors)
    if (structureErrors(e).length) e.status = 'draft'
    db.exams = [e, ...db.exams.filter(x => x !== old)]
    return done({ created: !old, contentChanged: true, exam: detail(e) })
  }
  if (!b && method === 'POST') {
    const e: Saved = { setName: null, ...body, id: crypto.randomUUID(), status: 'draft', groups: [], questions: [] }
    db.exams.unshift(e); return done(detail(e))
  }
  if (!b) return page(db.exams.map(info))
  const e = db.exams.find(e => e.id === b); if (!e) throw missing()
  if (c === 'groups') { const g: Group = { ...emptyGroup, ...body, id: crypto.randomUUID() }; e.groups.push(g); return done(g) }
  if (c === 'questions') {
    if (e.status === 'published') throw invalid('Đề đang xuất bản đã đủ câu, hãy xóa câu cũ trước khi thêm')
    const q: Question = { ...body, id: crypto.randomUUID() }, errors = check(e, q); if (errors.length) throw invalid(...errors)
    e.questions.push(q); return done(q)
  }
  if (c === 'publish') {
    const errors = structureErrors(e); if (errors.length) throw new ApiError('EXAM_INCOMPLETE', { errors })
    e.status = 'published'; return done(detail(e))
  }
  if (method === 'PATCH') { Object.assign(e, body); return done(detail(e)) }
  if (method === 'DELETE') { db.exams = db.exams.filter(x => x !== e); return done() }
  return detail(e)
}
