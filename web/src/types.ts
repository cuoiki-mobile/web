export type Group = { id: string; partNo: number; passage?: string; imageUrl?: string; audioUrl?: string; transcript?: string }
export type Question = { id: string; groupId?: string; partNo: number; order: number; content?: string; options: string[]; correctAnswer: string; explanation: string; difficulty?: 'easy' | 'medium' | 'hard' }
export type ExamInfo = { id: string; title: string; year: number; status: 'draft' | 'published'; questionCount?: number }
export type Exam = ExamInfo & { groups: Group[]; questions: Question[] }
export type User = { id: string; email: string; displayName?: string; status: 'active' | 'disabled' }
export type Page<T> = { items: T[]; total: number; page: number; limit: number }

export const letters = (part: number) => (part === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'])

export function checkQuestion(q: Question, g?: Group): string[] {
  const e: string[] = [], L = letters(q.partNo)
  if (!(q.partNo >= 1 && q.partNo <= 7)) e.push('partNo phải từ 1 đến 7')
  if (q.options?.length !== L.length || q.options.some(o => !o?.trim())) e.push(`cần đủ ${L.length} phương án`)
  if (!L.includes(q.correctAnswer)) e.push('thiếu hoặc sai đáp án')
  if (!q.explanation?.trim()) e.push('thiếu giải thích')
  if (q.partNo <= 4 && !g?.audioUrl) e.push('thiếu audio')
  if (q.partNo === 1 && !g?.imageUrl) e.push('thiếu ảnh')
  return e.map(m => `Câu ${q.order}: ${m}`)
}
export function checkImport(x: Exam): string[] {
  if (!x?.title || !x.year || !Array.isArray(x.questions) || !x.questions.length) return ['File cần có title, year và danh sách questions']
  const orders = x.questions.map(q => q.order)
  const dup = [...new Set(orders.filter((n, i) => orders.indexOf(n) !== i))]
  return [...dup.map(n => `Câu ${n}: trùng số thứ tự`), ...x.questions.flatMap(q => checkQuestion(q, x.groups?.find(g => g.id === q.groupId)))]
}
