import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query'
import { Alert, App as AntApp, Button, Card, ConfigProvider, Form, Input, InputNumber, Layout, message, Modal, Popconfirm, Space, Table, Tabs, Tag, Upload } from 'antd'
import { api } from './api'
import { checkImport, type Exam } from './types'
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
    let x: Exam
    try { x = JSON.parse(await file.text()) } catch { return setErrors(['File không phải JSON hợp lệ']) }
    const err = checkImport(x); setErrors(err)
    if (!err.length) act.mutate(() => api.importExam(x))
  }
  if (openId) return <Editor id={openId} back={() => setOpenId(undefined)} />
  return <Space direction="vertical" style={{ width: '100%' }}>
    <Space>
      <Button type="primary" onClick={() => setCreating(true)}>Tạo đề mới</Button>
      <Upload accept=".json" showUploadList={false} beforeUpload={f => { importFile(f); return false }}><Button loading={act.isPending}>Nhập đề từ file JSON</Button></Upload>
    </Space>
    <Modal title="Tạo đề thi mới" open={creating} okText="Tạo" cancelText="Hủy" onCancel={() => setCreating(false)} forceRender
      onOk={() => form.validateFields().then((v: { title: string; year: number }) => { setCreating(false); form.resetFields(); act.mutate(async () => { setOpenId((await api.createExam(v.title.trim(), v.year)).id) }) })}>
      <Form form={form} layout="vertical" initialValues={{ year: new Date().getFullYear() }}>
        <Form.Item name="title" label="Tên đề" rules={[{ required: true, whitespace: true, message: 'Nhập tên đề' }]}><Input /></Form.Item>
        <Form.Item name="year" label="Năm" rules={[{ required: true, message: 'Nhập năm' }]}><InputNumber min={2000} max={2100} style={{ width: '100%' }} /></Form.Item>
      </Form>
    </Modal>
    {!!errors.length && <Alert type="error" closable onClose={() => setErrors([])} message={`Chưa nhập được: ${errors.length} lỗi`}
      description={<div style={{ maxHeight: 200, overflow: 'auto' }}>{errors.map(e => <div key={e}>{e}</div>)}</div>} />}
    {list.error && <Alert type="error" message={list.error.message} />}
    <Table rowKey="id" loading={list.isLoading} dataSource={list.data?.items} scroll={{ x: true }} locale={{ emptyText: 'Chưa có đề. Bấm “Tạo đề mới” hoặc nhập file JSON để bắt đầu.' }}
      pagination={{ current: page, total: list.data?.total, pageSize: 20, onChange: setPage }} columns={[
        { title: 'Tên đề', dataIndex: 'title' }, { title: 'Năm', dataIndex: 'year' }, { title: 'Số câu', dataIndex: 'questionCount' },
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
  const act = useMutation({ mutationFn: (v: { id: string; status: 'active' | 'disabled' }) => api.setStatus(v.id, v.status) })
  return <Space direction="vertical" style={{ width: '100%' }}>
    <Input.Search placeholder="Tìm theo email hoặc tên" onSearch={v => { setQ(v); setPage(1) }} style={{ maxWidth: 360 }} />
    <Table rowKey="id" loading={list.isLoading} dataSource={list.data?.items} scroll={{ x: true }} pagination={{ current: page, total: list.data?.total, pageSize: 20, onChange: setPage }} columns={[
      { title: 'Email', dataIndex: 'email' }, { title: 'Tên', dataIndex: 'displayName' },
      { title: '', render: (_, u) => { const off = u.status === 'disabled'; return <Popconfirm title={off ? 'Mở khóa?' : 'Khóa tài khoản?'} onConfirm={() => act.mutate({ id: u.id, status: off ? 'active' : 'disabled' })}>
        <Button danger={!off}>{off ? 'Mở khóa' : 'Khóa'}</Button></Popconfirm> } }]} />
  </Space>
}

function Root() {
  const [signedIn, setSignedIn] = useState(!!sessionStorage.getItem('tokens'))
  if (!signedIn) return <Login done={() => setSignedIn(true)} />
  return <Layout style={{ minHeight: '100vh' }}>
    <Layout.Header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#b91c1c', color: '#fff' }}>
      <b>Quản trị ProTOEIC</b><Button onClick={async () => { await api.logout(); client.clear(); setSignedIn(false) }}>Đăng xuất</Button></Layout.Header>
    <Layout.Content style={{ padding: 24 }}><Tabs items={[{ key: 'e', label: 'Đề thi', children: <Exams /> }, { key: 'u', label: 'Người dùng', children: <Users /> }]} /></Layout.Content>
  </Layout>
}

createRoot(document.getElementById('root')!).render(
  <ConfigProvider theme={{ token: { colorPrimary: '#dc2626' } }}><AntApp>
    <QueryClientProvider client={client}><Root /></QueryClientProvider></AntApp></ConfigProvider>)
