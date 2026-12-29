import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Col, Form, Input, InputNumber, List, message, Modal, Popconfirm, Radio, Row, Select, Space, Spin, Tag, Typography, Upload } from 'antd'
import { api } from './api'
import { checkQuestion, countPart, FULL_TEST, letters, missingParts, needsGroup, partsOf, type Exam, type Group, type Question } from './types'

type Run = (f: () => Promise<unknown>) => void
/** Câu hoặc nhóm chưa lưu lên server có id rỗng. */
type Draft = { q: Question; g: Group | null }

export function Editor({ id, back }: { id: string; back: () => void }) {
  const exam = useQuery({ queryKey: ['exam', id], queryFn: () => api.exam(id) })
  const [qid, setQid] = useState<string>(), [adding, setAdding] = useState(false), [draft, setDraft] = useState<Draft>()
  const act = useMutation({ mutationFn: (f: () => Promise<unknown>) => f() })
  if (!exam.data) return exam.error ? <Space direction="vertical"><Button onClick={back}>Quay lại danh sách</Button><Alert type="error" message={exam.error.message} /></Space> : <Spin />
  const x = exam.data, published = x.status === 'published', q = x.questions.find(q => q.id === qid) ?? x.questions[0]
  const add = (v: { partNo: number; group: string }) => {
    const g: Group | null = !needsGroup(v.partNo) ? null : x.groups.find(g => g.id === v.group)
      ?? { id: '', partNo: v.partNo, passage: null, transcript: null, imageUrl: null, imageBytes: 0, audioUrl: null, audioBytes: 0 }
    setDraft({ g, q: {
      id: '', groupId: g?.id || null, partNo: v.partNo, orderNo: Math.max(0, ...x.questions.map(i => i.orderNo)) + 1, content: '',
      options: letters(v.partNo).map(label => ({ label, text: '' })), correctOption: 'A', explanation: '', difficulty: 'medium',
    } })
  }
  return <Space direction="vertical" style={{ width: '100%' }}>
    <Button onClick={back}>Quay lại danh sách</Button>
    <Typography.Title level={4} editable={{ onChange: title => { if (title.trim() && title.trim() !== x.title) act.mutate(() => api.updateExam(id, { title: title.trim() })) } }}>{x.title}</Typography.Title>
    <Space wrap>
      <Tag color={published ? 'green' : 'default'}>{published ? 'Đã xuất bản' : 'Bản nháp, app chưa thấy'}</Tag>
      <Button type="primary" disabled={published || !!draft} onClick={() => setAdding(true)}>Thêm câu hỏi</Button>
      {!published && <Popconfirm title="Xuất bản đề này lên app?" onConfirm={() => act.mutate(() => api.publish(id))}><Button disabled={!!x.errors.length || !!draft} loading={act.isPending}>Xuất bản</Button></Popconfirm>}
      <Typography.Text type="secondary">Tổng {x.questions.length} câu. {partsOf(x.type).map(p => `Part ${p}: ${countPart(x.questions, p)}${x.type === 'full' ? `/${FULL_TEST[p]}` : ''}`).join(' · ')}</Typography.Text>
    </Space>
    {published && <Typography.Text type="secondary">Đề đang xuất bản đã đủ câu. Muốn thay câu thì sửa trực tiếp, hoặc xóa câu cũ (đề về nháp) rồi thêm câu mới.</Typography.Text>}
    {!!x.errors.length && <Alert type="info" message={`Chưa xuất bản được: ${x.errors.join('; ')}`} />}
    {!!x.warnings.length && <Alert type="warning" message={`${x.warnings.length} câu thiếu audio, ảnh hoặc đoạn văn (vẫn xuất bản được)`}
      description={<div style={{ maxHeight: 120, overflow: 'auto' }}>{x.warnings.map(w => <div key={w}>{w}</div>)}</div>} />}
    <AddQuestion x={x} open={adding} close={() => setAdding(false)} onOk={add} />
    {!q && !draft ? <Alert message="Đề này chưa có câu hỏi. Bấm “Thêm câu hỏi” để bắt đầu." /> : <Row gutter={16}>
      <Col xs={24} md={4}><List size="small" bordered style={{ maxHeight: 520, overflow: 'auto' }} dataSource={x.questions}
        renderItem={i => <List.Item onClick={() => { if (draft) message.info('Hãy lưu hoặc hủy câu đang thêm trước'); else setQid(i.id) }} style={{ cursor: 'pointer', background: !draft && i.id === q?.id ? '#fee2e2' : undefined }}>Câu {i.orderNo} (Part {i.partNo})</List.Item>} /></Col>
      <Col xs={24} md={20}>{draft
        ? <QuestionForm key="new" x={x} q0={draft.q} g0={draft.g} run={act.mutate} busy={act.isPending} cancel={() => setDraft(undefined)} saved={newId => { setDraft(undefined); setQid(newId) }} />
        : <QuestionForm key={q!.id} x={x} q0={q!} g0={x.groups.find(g => g.id === q!.groupId) ?? null} run={act.mutate} busy={act.isPending} />}</Col>
    </Row>}
  </Space>
}

function AddQuestion({ x, open, close, onOk }: { x: Exam; open: boolean; close: () => void; onOk: (v: { partNo: number; group: string }) => void }) {
  const parts = partsOf(x.type), first = parts.includes(5) ? 5 : parts[0]
  const [form] = Form.useForm(), part: number = Form.useWatch('partNo', form) ?? first
  const groups = x.groups.filter(g => g.partNo === part).map(g => {
    const o = x.questions.filter(q => q.groupId === g.id).map(q => q.orderNo)
    return { value: g.id, label: o.length ? `Dùng nhóm có câu ${Math.min(...o)}–${Math.max(...o)}` : 'Dùng nhóm trống' }
  })
  return <Modal title="Thêm câu hỏi" open={open} okText="Tiếp tục" cancelText="Hủy" onCancel={close} forceRender
    onOk={() => form.validateFields().then(v => { onOk(v); close(); form.resetFields() })}>
    <Form form={form} layout="vertical" initialValues={{ partNo: first, group: 'new' }}>
      <Form.Item name="partNo" label="Part" rules={[{ required: true }]}><Select options={parts.map(p => ({ value: p, label: `Part ${p}` }))}
        onChange={() => form.setFieldValue('group', 'new')} /></Form.Item>
      {needsGroup(part) && <Form.Item name="group" label="Nhóm câu (audio, ảnh, đoạn văn dùng chung)" extra="Mọi Part trừ Part 5 đều phải thuộc một nhóm."><Select
        options={[{ value: 'new', label: 'Tạo nhóm mới' }, ...groups]} /></Form.Item>}
    </Form>
  </Modal>
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const isUrl = (v: string | null) => !v || (/^https?:\/\//.test(v) && URL.canParse(v))

function QuestionForm({ x, q0, g0, run, busy, saved, cancel }: { x: Exam; q0: Question; g0: Group | null; run: Run; busy: boolean; saved?: (id: string) => void; cancel?: () => void }) {
  const [q, setQ] = useState(q0), [g, setG] = useState(g0), [pick, setPick] = useState<string>()
  const L = letters(q.partNo), errors = checkQuestion(q), missing = missingParts(q, g)
  if (x.questions.some(o => o.id !== q.id && o.orderNo === q.orderNo)) errors.push(`đề đã có câu số ${q.orderNo}`)
  if (g && !(isUrl(g.audioUrl) && isUrl(g.imageUrl))) errors.push('link audio, ảnh phải bắt đầu bằng http:// hoặc https://')
  const patchG = (p: Partial<Group>) => setG(c => c && { ...c, ...p })
  const media = (label: string, kind: 'audio' | 'image', accept: string) => {
    // Đổi link thì dung lượng cũ không còn đúng, nên về 0; tải tệp lên thì lấy số server trả về
    const set = (url: string | null, bytes = 0) => patchG(kind === 'audio' ? { audioUrl: url, audioBytes: bytes } : { imageUrl: url, imageBytes: bytes })
    return g && <Form.Item label={label}><Space.Compact style={{ width: '100%' }}>
      <Input value={g[`${kind}Url`] ?? ''} onChange={e => set(e.target.value.trim() || null)} />
      <Upload accept={accept} showUploadList={false} beforeUpload={f => { run(async () => {
        const m = await api.upload(f)
        if (m.type !== kind) throw new Error(`Tệp này không phải ${label.toLowerCase()}`)
        set(m.url, m.bytes); message.info('Đã tải tệp lên, bấm Lưu câu để gắn vào đề')
      }); return false }}><Button loading={busy}>Tải lên</Button></Upload>
    </Space.Compact></Form.Item>
  }
  const save = () => run(async () => {
    let group = g
    if (group && !group.id) { group = await api.addGroup(x.id, group); setG(group) } // giữ id để lưu lại không tạo nhóm thứ hai
    else if (group && !same(group, x.groups.find(o => o.id === group!.id))) await api.updateGroup(group)
    const next = { ...q, groupId: group?.id ?? null }
    if (!q.id) saved?.((await api.addQuestion(x.id, next)).id)
    else if (!same(next, x.questions.find(o => o.id === q.id))) await api.updateQuestion(next)
    message.success('Đã lưu')
  })
  return <Row gutter={16}>
    <Col xs={24} lg={13}><Card title={q.id ? `Sửa câu ${q.orderNo} (Part ${q.partNo})` : `Câu mới (Part ${q.partNo})`}><Form layout="vertical">
      {g && <><Form.Item label="Đoạn văn (dùng chung cho nhóm câu)"><Input.TextArea autoSize value={g.passage ?? ''} onChange={e => patchG({ passage: e.target.value || null })} /></Form.Item>
        <Form.Item label="Transcript"><Input.TextArea autoSize value={g.transcript ?? ''} onChange={e => patchG({ transcript: e.target.value || null })} /></Form.Item></>}
      {media('Audio', 'audio', '.mp3,.m4a')}{media('Ảnh', 'image', '.jpg,.jpeg,.png,.webp')}
      <Form.Item label="Số thứ tự câu"><InputNumber min={1} max={1000} precision={0} value={q.orderNo} onChange={v => setQ({ ...q, orderNo: v ?? q.orderNo })} /></Form.Item>
      <Form.Item label="Câu hỏi"><Input.TextArea autoSize value={q.content} onChange={e => setQ({ ...q, content: e.target.value })} /></Form.Item>
      {L.map(k => <Form.Item key={k} label={`Phương án ${k}`}><Input value={q.options.find(o => o.label === k)?.text ?? ''}
        onChange={e => setQ({ ...q, options: L.map(label => ({ label, text: label === k ? e.target.value : q.options.find(o => o.label === label)?.text ?? '' })) })} /></Form.Item>)}
      <Space><Form.Item label="Đáp án đúng"><Select style={{ width: 90 }} value={q.correctOption} options={L.map(k => ({ value: k }))} onChange={correctOption => setQ({ ...q, correctOption })} /></Form.Item>
        <Form.Item label="Độ khó"><Select style={{ width: 130 }} value={q.difficulty} options={[{ value: 'easy' as const, label: 'Dễ' }, { value: 'medium' as const, label: 'Vừa' }, { value: 'hard' as const, label: 'Khó' }]} onChange={difficulty => setQ({ ...q, difficulty })} /></Form.Item></Space>
      <Form.Item label="Giải thích"><Input.TextArea autoSize value={q.explanation} onChange={e => setQ({ ...q, explanation: e.target.value })} /></Form.Item>
      {!!errors.length && <Alert type="error" message={`Chưa lưu được: ${errors.join('; ')}`} style={{ marginBottom: 12 }} />}
      {!!missing.length && <Alert type="warning" message={`Còn thiếu ${missing.join(', ')} (vẫn lưu được)`} style={{ marginBottom: 12 }} />}
      <Space><Button type="primary" disabled={!!errors.length} loading={busy} onClick={save}>Lưu câu</Button>
        {q.id ? <Popconfirm title="Xóa câu? Đề đang xuất bản sẽ về nháp và biến mất khỏi app." onConfirm={() => run(() => api.removeQuestion(q.id))}><Button danger>Xóa câu</Button></Popconfirm>
          : <Button onClick={cancel}>Hủy</Button>}</Space>
    </Form></Card></Col>
    <Col xs={24} lg={11}><Card title="Xem trước như trên app">
      <p style={{ whiteSpace: 'pre-wrap' }}>{g?.passage}</p>
      {g?.imageUrl && <img src={g.imageUrl} alt="Ảnh của câu hỏi" style={{ maxWidth: '100%' }} />}
      {g?.audioUrl && <audio controls src={g.audioUrl} style={{ width: '100%' }} />}
      <p><b>{q.content}</b></p>
      <Radio.Group value={pick} onChange={e => setPick(e.target.value)}><Space direction="vertical">{q.options.map(o => <Radio key={o.label} value={o.label}>{o.label}. {o.text}</Radio>)}</Space></Radio.Group>
      {pick && <Alert style={{ marginTop: 12 }} type={pick === q.correctOption ? 'success' : 'error'} message={pick === q.correctOption ? 'Đúng' : `Sai, đáp án là ${q.correctOption}`} description={q.explanation} />}
    </Card></Col>
  </Row>
}
