import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Col, Form, Input, InputNumber, List, Modal, Popconfirm, Radio, Row, Select, Space, Spin, Typography, Upload } from 'antd'
import { api } from './api'
import { checkQuestion, countByPart, letters, type Exam, type Group, type Question } from './types'

export function Editor({ id, back }: { id: string; back: () => void }) {
  const exam = useQuery({ queryKey: ['exam', id], queryFn: () => api.exam(id) })
  const [qid, setQid] = useState<string>(), [adding, setAdding] = useState(false)
  const act = useMutation({ mutationFn: (f: () => Promise<unknown>) => f() })
  if (!exam.data) return exam.error ? <Alert type="error" message={exam.error.message} /> : <Spin />
  const x: Exam = { ...exam.data, questions: [...exam.data.questions].sort((a, b) => a.order - b.order) }, q = x.questions.find(q => q.id === qid) ?? x.questions[0]
  const add = (v: { partNo: number; group: string }) => act.mutate(async () => {
    const groupId = v.group === 'new' ? (await api.addGroup(id, v.partNo)).id : v.group === 'none' ? undefined : v.group
    const r = await api.addQuestion(id, { partNo: v.partNo, order: Math.max(0, ...x.questions.map(i => i.order)) + 1, content: '', options: letters(v.partNo).map(() => ''), correctAnswer: 'A', explanation: '', difficulty: 'medium', ...(groupId && { groupId }) })
    setQid(r.id)
  })
  return <Space direction="vertical" style={{ width: '100%' }}>
    <Button onClick={back}>Quay lại danh sách</Button>
    <Typography.Title level={4} editable={{ onChange: title => { if (title.trim()) act.mutate(() => api.updateExam(id, { title })) } }}>{x.title}</Typography.Title>
    <Space wrap><Button type="primary" onClick={() => setAdding(true)}>Thêm câu hỏi</Button>
      <Typography.Text type="secondary">Tổng {x.questions.length} câu — Part 1–7: {countByPart(x.questions).join(' · ')} (đủ đề: 6 · 25 · 39 · 30 · 30 · 16 · 54)</Typography.Text></Space>
    <AddQuestion x={x} open={adding} close={() => setAdding(false)} onOk={add} />
    {!q ? <Alert message="Đề này chưa có câu hỏi. Bấm “Thêm câu hỏi” để bắt đầu." /> : <Row gutter={16}>
      <Col xs={24} md={4}><List size="small" bordered style={{ maxHeight: 520, overflow: 'auto' }} dataSource={x.questions}
        renderItem={i => <List.Item onClick={() => setQid(i.id)} style={{ cursor: 'pointer', background: i.id === q.id ? '#fee2e2' : undefined }}>Câu {i.order} (Part {i.partNo})</List.Item>} /></Col>
      <Col xs={24} md={20}><Form1 key={q.id} q0={q} g0={x.groups.find(g => g.id === q.groupId)} run={f => act.mutate(f)} /></Col>
    </Row>}
  </Space>
}

function AddQuestion({ x, open, close, onOk }: { x: Exam; open: boolean; close: () => void; onOk: (v: { partNo: number; group: string }) => void }) {
  const [form] = Form.useForm(), part: number = Form.useWatch('partNo', form) ?? 5
  const groups = x.groups.filter(g => g.partNo === part).map(g => {
    const o = x.questions.filter(q => q.groupId === g.id).map(q => q.order)
    return { value: g.id, label: o.length ? `Dùng nhóm có câu ${Math.min(...o)}–${Math.max(...o)}` : 'Dùng nhóm trống' }
  })
  return <Modal title="Thêm câu hỏi" open={open} okText="Thêm" cancelText="Hủy" onCancel={close} forceRender
    onOk={() => form.validateFields().then(v => { onOk(v); close() })}>
    <Form form={form} layout="vertical" initialValues={{ partNo: 5, group: 'none' }}>
      <Form.Item name="partNo" label="Part" rules={[{ required: true }]}><Select options={[1, 2, 3, 4, 5, 6, 7].map(p => ({ value: p, label: `Part ${p}` }))}
        onChange={p => form.setFieldValue('group', p === 5 ? 'none' : 'new')} /></Form.Item>
      <Form.Item name="group" label="Nhóm câu (audio, ảnh, đoạn văn dùng chung)" extra="Part 1–4 bắt buộc có nhóm vì cần audio; Part 6–7 thường dùng chung đoạn văn."><Select
        options={[{ value: 'none', label: 'Không dùng nhóm' }, { value: 'new', label: 'Tạo nhóm mới' }, ...groups]} /></Form.Item>
    </Form>
  </Modal>
}

function Form1({ q0, g0, run }: { q0: Question; g0?: Group; run: (f: () => Promise<unknown>) => void }) {
  const [q, setQ] = useState(q0), [g, setG] = useState(g0), [pick, setPick] = useState<string>()
  const L = letters(q.partNo), errors = checkQuestion(q, g)
  const media = (label: string, key: 'audioUrl' | 'imageUrl', accept: string) => g && <Form.Item label={label}><Space.Compact style={{ width: '100%' }}>
    <Input value={g[key]} onChange={e => setG({ ...g, [key]: e.target.value })} />
    <Upload accept={accept} showUploadList={false} beforeUpload={f => { run(async () => { const { url } = await api.upload(f); setG(c => c && { ...c, [key]: url }) }); return false }}><Button>Tải lên</Button></Upload>
  </Space.Compact></Form.Item>
  const save = () => run(async () => { if (g) await api.updateGroup(g); await api.updateQuestion(q) })
  return <Row gutter={16}>
    <Col xs={24} lg={13}><Card title={`Sửa câu ${q.order}`}><Form layout="vertical">
      {g && <><Form.Item label="Đoạn văn (dùng chung cho nhóm câu)"><Input.TextArea autoSize value={g.passage} onChange={e => setG({ ...g, passage: e.target.value })} /></Form.Item>
        <Form.Item label="Transcript"><Input.TextArea autoSize value={g.transcript} onChange={e => setG({ ...g, transcript: e.target.value })} /></Form.Item></>}
      {media('Audio', 'audioUrl', 'audio/*')}{media('Ảnh', 'imageUrl', 'image/*')}
      <Form.Item label="Số thứ tự câu"><InputNumber min={1} max={200} value={q.order} onChange={v => setQ({ ...q, order: v ?? q.order })} /></Form.Item>
      <Form.Item label="Câu hỏi"><Input.TextArea autoSize value={q.content} onChange={e => setQ({ ...q, content: e.target.value })} /></Form.Item>
      {L.map((k, n) => <Form.Item key={k} label={`Phương án ${k}`}><Input value={q.options[n]} onChange={e => setQ({ ...q, options: L.map((_, m) => (m === n ? e.target.value : q.options[m] ?? '')) })} /></Form.Item>)}
      <Space><Form.Item label="Đáp án đúng"><Select style={{ width: 90 }} value={q.correctAnswer} options={L.map(k => ({ value: k }))} onChange={correctAnswer => setQ({ ...q, correctAnswer })} /></Form.Item>
        <Form.Item label="Độ khó"><Select style={{ width: 130 }} value={q.difficulty} options={[{ value: 'easy', label: 'Dễ' }, { value: 'medium', label: 'Vừa' }, { value: 'hard', label: 'Khó' }]} onChange={difficulty => setQ({ ...q, difficulty })} /></Form.Item></Space>
      <Form.Item label="Giải thích"><Input.TextArea autoSize value={q.explanation} onChange={e => setQ({ ...q, explanation: e.target.value })} /></Form.Item>
      {!!errors.length && <Alert type="error" message={errors.join('; ')} style={{ marginBottom: 12 }} />}
      <Space><Button type="primary" disabled={!!errors.length} onClick={save}>Lưu câu</Button>
        <Popconfirm title="Xóa câu? Đề đang xuất bản sẽ chuyển về nháp." onConfirm={() => run(() => api.removeQuestion(q.id))}><Button danger>Xóa câu</Button></Popconfirm></Space>
    </Form></Card></Col>
    <Col xs={24} lg={11}><Card title="Xem trước như trên app">
      <p style={{ whiteSpace: 'pre-wrap' }}>{g?.passage}</p>
      {g?.imageUrl && <img src={g.imageUrl} alt="Ảnh của câu hỏi" style={{ maxWidth: '100%' }} />}
      {g?.audioUrl && <audio controls src={g.audioUrl} style={{ width: '100%' }} />}
      <p><b>{q.content}</b></p>
      <Radio.Group value={pick} onChange={e => setPick(e.target.value)}><Space direction="vertical">{L.map((k, n) => <Radio key={k} value={k}>{k}. {q.options[n]}</Radio>)}</Space></Radio.Group>
      {pick && <Alert style={{ marginTop: 12 }} type={pick === q.correctAnswer ? 'success' : 'error'} message={pick === q.correctAnswer ? 'Đúng' : `Sai, đáp án là ${q.correctAnswer}`} description={q.explanation} />}
    </Card></Col>
  </Row>
}
