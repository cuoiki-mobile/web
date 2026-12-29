// Hình dạng dữ liệu theo doc/api/web.md của backend
export type Label = 'A' | 'B' | 'C' | 'D'
export type ExamType = 'full' | 'reading' | 'listening'
export type Difficulty = 'easy' | 'medium' | 'hard'
export type Group = {
  id: string; partNo: number; passage: string | null; transcript: string | null
  imageUrl: string | null; imageBytes: number; audioUrl: string | null; audioBytes: number
}
export type Question = {
  id: string; groupId: string | null; partNo: number; orderNo: number; content: string
  options: { label: Label; text: string }[]; correctOption: Label; explanation: string; difficulty: Difficulty
}
export type ExamInfo = {
  id: string; title: string; setName: string | null; year: number; type: ExamType; source: string
  totalQuestions: number; status: 'draft' | 'published'
}
/** `errors`: lý do chưa xuất bản được. `warnings`: chỗ thiếu audio, ảnh, đoạn văn, không chặn xuất bản. */
export type Exam = ExamInfo & { groups: Group[]; questions: Question[]; errors: string[]; warnings: string[] }
export type NewExam = Pick<ExamInfo, 'title' | 'year' | 'type' | 'source'> & { setName?: string }
export type User = { id: string; email: string; displayName: string; role: 'user' | 'admin'; status: 'active' | 'locked' }
export type Page<T> = { items: T[]; total: number; page: number; limit: number }
export type Media = { url: string; bytes: number; type: 'image' | 'audio' }

export const EXAM_TYPES: Record<ExamType, string> = { full: 'Đầy đủ (200 câu)', reading: 'Đọc (100 câu)', listening: 'Nghe (100 câu)' }
export const FULL_TEST: Record<number, number> = { 1: 6, 2: 25, 3: 39, 4: 30, 5: 30, 6: 16, 7: 54 }
export const partsOf = (type: ExamType) => ({ full: [1, 2, 3, 4, 5, 6, 7], listening: [1, 2, 3, 4], reading: [5, 6, 7] })[type]
export const countPart = (qs: { partNo: number }[], part: number) => qs.filter(q => q.partNo === part).length

export const letters = (part: number): Label[] => (part === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'])
/** Part 5 đứng riêng, các Part khác bắt buộc thuộc một nhóm câu. */
export const needsGroup = (part: number) => part !== 5

/** Cùng quy tắc với `questionErrors` của backend, để báo lỗi trước khi gửi. */
export function checkQuestion(q: Question): string[] {
  const e: string[] = [], L = letters(q.partNo)
  if (q.options.map(o => o.label).join() !== L.join()) e.push(`cần đúng ${L.length} phương án ${L.join(', ')}`)
  else if (q.partNo > 2 && q.options.some(o => !o.text.trim())) e.push('có phương án để trống')
  if (!L.includes(q.correctOption)) e.push('thiếu hoặc sai đáp án')
  if (![1, 2, 6].includes(q.partNo) && !q.content.trim()) e.push('thiếu nội dung câu hỏi')
  return e
}

/** Chỗ người soạn có thể quên. Không chặn lưu. */
export function missingParts(q: Question, g?: Group | null): string[] {
  const e: string[] = []
  if (!q.explanation.trim()) e.push('giải thích')
  if (q.partNo <= 4 && !g?.audioUrl) e.push('audio')
  if (q.partNo === 1 && !g?.imageUrl) e.push('ảnh')
  if (q.partNo >= 6 && !g?.passage && !g?.imageUrl) e.push('đoạn văn')
  return e
}
