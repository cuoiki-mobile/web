import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query'
import { Alert, App as AntApp, Button, Card, ConfigProvider, Form, Input, InputNumber, Layout, message, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, Upload } from 'antd'
import { api, ApiError, isMock, myId } from './api'
import { EXAM_TYPES, type ExamType, type NewExam } from './types'
import { Editor } from './Editor'

const client: QueryClient = new QueryClient({ mutationCache: new MutationCache({
  onError: e => { message.error(e.message) }, onSuccess: () => { client.invalidateQueries() } }) })

function Login({ done }: { done: () => void }) {
  const m = useMutation({ mutationFn: (v: { email: string; password: string }) => api.login(v.email, v.password), onSuccess: done })
  return <Card title="Quản trị ProTOEIC" style={{ maxWidth: 360, margin: '12vh auto' }}>
    <Form layout="vertical" onFinish={m.mutate}>
      <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Nhập email hợp lệ' }]}><Input /></Form.Item>
      <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Nhập mật khẩu' }]}><Input.Password /></Form.Item>
      {m.error && <Alert type="error" message={m.error.message} style={{ marginBottom: 12 }} />}
      <Button type="primary" htmlType="submit" block loading={m.isPending}>Đăng nhập</Button>
    </Form>
  </Card>
}

function Exams() {
  const [page, setPage] = useState(1), [openId, setOpenId] = useState<string>(), [errors, setErrors] = useState<string[]>([]), [creating, setCreating] = useState(false)
  const [form] = Form.useForm()
  const list = useQuery({ queryKey: ['exams', page], queryFn: () => api.exams(page) })
  const act = useMutation({ mutationFn: (f: () => Promise<unknown>) => f() })
  async function importFile(file: File) {
    setErrors([])
    let x: any
    try { x = JSON.parse(await file.text()) } catch { return setErrors(['File không phải JSON hợp lệ']) }
    if (x?.questions?.[0]?.correctAnswer !== undefined) return setErrors(['File theo cấu trúc cũ (order, correctAnswer). Xem sample/de-doc-mau.json để đổi sang cấu trúc mới'])
    // Nhập trùng mã sẽ ghi đè, mà API không cho biết trước mã đã có hay chưa
    Modal.confirm({
      title: `Nhập đề “${x?.title ?? file.name}”?`, okText: 'Nhập', cancelText: 'Hủy',
      content: `Nếu mã “${x?.code ?? ''}” đã có trên server, đề cũ sẽ được cập nhật theo file: chỗ sửa tay bị ghi đè, câu không còn trong file bị xóa.`,
      onOk: () => act.mutate(async () => {
        try {
          const { created, exam } = await api.importExam(x)
          message.success(`${created ? 'Đã nhập đề mới' : 'Đã cập nhật đề cũ'}. ${exam.status === 'published' ? 'Đề đang hiện trên app.' : exam.errors.length ? `Đề là bản nháp, chưa xuất bản được: ${exam.errors.join('; ')}` : 'Đề là bản nháp, bấm Xuất bản để app thấy.'}`, 6)
        } catch (e) { if (e instanceof ApiError && e.issues.length) setErrors(e.issues); throw e }
      }),
    })
  }
  if (openId) return <Editor id={openId} back={() => setOpenId(undefined)} />
  return <Space direction="vertical" style={{ width: '100%' }}>
    <Space>
      <Button type="primary" onClick={() => setCreating(true)}>Tạo đề mới</Button>
      <Upload accept=".json" showUploadList={false} beforeUpload={f => { importFile(f); return false }}><Button loading={act.isPending}>Nhập đề từ file JSON</Button></Upload>
    </Space>
    <Modal title="Tạo đề thi mới" open={creating} okText="Tạo" cancelText="Hủy" onCancel={() => setCreating(false)} forceRender
      onOk={() => form.validateFields().then((v: NewExam) => act.mutate(async () => { const { id } = await api.createExam({ ...v, setName: v.setName?.trim() || undefined }); setCreating(false); form.resetFields(); setOpenId(id) }))} confirmLoading={act.isPending}>
      <Form form={form} layout="vertical" initialValues={{ year: new Date().getFullYear(), type: 'full' }}>
        <Form.Item name="title" label="Tên đề" rules={[{ required: true, whitespace: true, message: 'Nhập tên đề' }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="type" label="Loại đề" rules={[{ required: true }]}><Select options={Object.entries(EXAM_TYPES).map(([value, label]) => ({ value, label }))} /></Form.Item>
        <Form.Item name="year" label="Năm" rules={[{ required: true, message: 'Nhập năm' }]}><InputNumber min={2000} max={2100} precision={0} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="source" label="Nguồn đề" rules={[{ required: true, whitespace: true, message: 'Ghi nguồn đề' }]}><Input maxLength={300} placeholder="Ví dụ: Nhóm tự soạn" /></Form.Item>
        <Form.Item name="setName" label="Bộ đề (không bắt buộc)"><Input maxLength={100} /></Form.Item>
      </Form>
    </Modal>
    {!!errors.length && <Alert type="error" closable onClose={() => setErrors([])} message={`Chưa nhập được: ${errors.length} lỗi`}
      description={<div style={{ maxHeight: 200, overflow: 'auto' }}>{errors.map((e, n) => <div key={n}>{e}</div>)}</div>} />}
    {list.error && <Alert type="error" message={list.error.message} />}
    <Table rowKey="id" loading={list.isLoading} dataSource={list.data?.items} scroll={{ x: true }} locale={{ emptyText: 'Chưa có đề. Bấm “Tạo đề mới” hoặc nhập file JSON để bắt đầu.' }}
      pagination={{ current: page, total: list.data?.total, pageSize: 20, onChange: setPage }} columns={[
        { title: 'Tên đề', dataIndex: 'title' }, { title: 'Năm', dataIndex: 'year' }, { title: 'Loại', dataIndex: 'type', render: (t: ExamType) => EXAM_TYPES[t] }, { title: 'Số câu', dataIndex: 'totalQuestions' },
        { title: 'Trạng thái', render: (_, x) => <Tag color={x.status === 'published' ? 'green' : 'default'}>{x.status === 'published' ? 'Đã xuất bản' : 'Bản nháp'}</Tag> },
        { title: '', render: (_, x) => <Space>
          <Button onClick={() => setOpenId(x.id)}>Sửa và xem trước</Button>
          {x.status === 'draft' && <Popconfirm title="Xuất bản đề này?" onConfirm={() => act.mutate(() => api.publish(x.id))}><Button>Xuất bản</Button></Popconfirm>}
          <Popconfirm title="Xóa đề này?" onConfirm={() => act.mutate(() => api.removeExam(x.id))}><Button danger>Xóa</Button></Popconfirm>
        </Space> }]} />
  </Space>
}

function Users() {
  const [q, setQ] = useState(''), [page, setPage] = useState(1)
  const list = useQuery({ queryKey: ['users', q, page], queryFn: () => api.users(q, page) })
  const act = useMutation({ mutationFn: (v: { id: string; status: 'active' | 'locked' }) => api.setStatus(v.id, v.status) })
  return <Space direction="vertical" style={{ width: '100%' }}>
    <Input.Search placeholder="Tìm theo email hoặc tên" onSearch={v => { setQ(v); setPage(1) }} style={{ maxWidth: 360 }} />
    <Table rowKey="id" loading={list.isLoading} dataSource={list.data?.items} scroll={{ x: true }} pagination={{ current: page, total: list.data?.total, pageSize: 20, onChange: setPage }} columns={[
      { title: 'Email', dataIndex: 'email' }, { title: 'Tên', dataIndex: 'displayName' },
      { title: '', render: (_, u) => { const off = u.status === 'locked'; return u.id === myId() ? null : <Popconfirm title={off ? 'Mở khóa?' : 'Khóa tài khoản?'} onConfirm={() => act.mutate({ id: u.id, status: off ? 'active' : 'locked' })}>
        <Button danger={!off}>{off ? 'Mở khóa' : 'Khóa'}</Button></Popconfirm> } }]} />
  </Space>
}

function Root() {
  const [signedIn, setSignedIn] = useState(!!sessionStorage.getItem('tokens'))
  if (!signedIn) return <Login done={() => setSignedIn(true)} />
  return <Layout style={{ minHeight: '100vh' }}>
    <Layout.Header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#b91c1c', color: '#fff' }}>
      <b>Quản trị ProTOEIC</b><Button onClick={async () => { await api.logout(); client.clear(); setSignedIn(false) }}>Đăng xuất</Button></Layout.Header>
    <Layout.Content style={{ padding: 24 }}>
      {isMock && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Đang dùng dữ liệu giả lưu trong trình duyệt. Đề tạo ở đây không lên app. Đặt VITE_API_URL trong .env rồi chạy lại để dùng server thật." />}
      <Tabs items={[{ key: 'e', label: 'Đề thi', children: <Exams /> }, { key: 'u', label: 'Người dùng', children: <Users /> }]} /></Layout.Content>
  </Layout>
}

createRoot(document.getElementById('root')!).render(
  <ConfigProvider theme={{ token: { colorPrimary: '#dc2626' } }}><AntApp>
    <QueryClientProvider client={client}><Root /></QueryClientProvider></AntApp></ConfigProvider>)
