import React, { useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Space, Table, Select, Tag, Popconfirm, Typography, ConfigProvider } from 'antd'
import {
  PlusOutlined,
  StopOutlined,
  EditOutlined,
  DeleteOutlined,
  UserOutlined,
  GlobalOutlined,
  InfoCircleOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  DownloadOutlined,
  UploadOutlined,
  FileExcelOutlined,
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { useLog } from '../hooks/useLog'
import { useRegister } from '../hooks/useRegister'
import { Product } from '../stores/registerStore'
import { createDefaultProduct } from '../../electron/types/product'
import EditProductModal from '../components/EditProductModal'

const { Title, Text, Link } = Typography

const Register: React.FC = () => {
  const { logs, progress, clearLogs } = useLog()
  const {
    products,
    selectedKeys,
    settings,
    permission,
    setSelectedKeys,
    checkPermission,
    uploadExcelData,
    clearProducts,
    loadProducts,
    registerProducts,
    cancelRegistration,
    updateSelectedAccountId,
    syncAccountPresets,
    removeProducts,
    updateProduct,
    addProducts,
    downloadExcelData,
    uploadExcelModifyData,
    downloadSampleExcel,
  } = useRegister()

  const { ipcRenderer } = (window as any).require('electron')
  const terminalRef = useRef<HTMLDivElement>(null)
  const [currentPublicIp, setCurrentPublicIp] = useState<string>('')

  // 수정 모달 상태
  const [isEditModalVisible, setIsEditModalVisible] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)

  useEffect(() => {
    ; (async () => {
      await loadProducts()
      const synced = await syncAccountPresets()
      const targetAccount = synced.accounts.find((account: any) => account.id === synced.selectedAccountId)
      await checkPermission(targetAccount?.loginId)
      const ipResult = await ipcRenderer.invoke('get-current-public-ip')
      setCurrentPublicIp(ipResult?.success ? ipResult.ip : '')
    })()
  }, [checkPermission, syncAccountPresets, loadProducts])

  // 로그 업데이트 시 스크롤을 맨 아래로 이동
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight
    }
  }, [logs])

  const handleDirectRegister = () => {
    const newProduct = createDefaultProduct()
    setEditingProduct(newProduct)
    setIsEditModalVisible(true)
  }

  const handleSaveProduct = async (id: string, updatedData: Partial<Product>) => {
    const exists = products.find(p => p.id === id)
    if (exists) {
      await updateProduct(id, updatedData)
    } else {
      // 신규 등록 시에는 전체 객체를 합쳐서 전달
      const p = editingProduct ? { ...editingProduct, ...updatedData } : null
      if (p) {
        await addProducts([p as Product])
      }
    }
    setIsEditModalVisible(false)
    setEditingProduct(null)
  }

  const columns: ColumnsType<Product> = [
    {
      title: <span style={{ fontSize: '18px' }}>상품 정보</span>,
      key: 'productInfo',
      render: (_, record) => {
        const thumbnail = record.image1 || record.listThumbnail
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '10px 0' }}>
            <div
              style={{
                width: 80,
                height: 80,
                borderRadius: 12,
                overflow: 'hidden',
                border: '2px solid #f0f2f5',
                backgroundColor: '#fff',
                flexShrink: 0,
                boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
              }}
            >
              {thumbnail ? (
                <img
                  src={thumbnail.startsWith('http') ? thumbnail : `local-resource://${thumbnail}`}
                  alt=""
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#bfbfbf',
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  이미지 없음
                </div>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 800,
                  fontSize: '18px',
                  color: '#262626',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  marginBottom: 6,
                }}
                title={record.name}
              >
                {record.name}
              </div>
              <div style={{ fontSize: '15px', color: '#8c8c8c' }}>
                {record.modelName || '모델명 없음'} | {record.spec || '규격 없음'}
              </div>
            </div>
          </div>
        )
      },
    },
    {
      title: <span style={{ fontSize: '18px' }}>카테고리</span>,
      key: 'category',
      width: 250,
      render: (_, record) => {
        const cats = [record.category1, record.category2, record.category3].filter(Boolean)
        return (
          <div style={{ fontSize: '16px', color: '#595959', fontWeight: 500 }}>
            {cats.length > 0 ? (
              cats.map((c, i) => (
                <span key={i}>
                  {c}
                  {i < cats.length - 1 && <span style={{ margin: '0 6px', color: '#d9d9d9' }}>&gt;</span>}
                </span>
              ))
            ) : (
              <span style={{ color: '#d9d9d9' }}>미설정</span>
            )}
          </div>
        )
      },
    },
    {
      title: <span style={{ fontSize: '18px' }}>가격</span>,
      key: 'price',
      width: 160,
      align: 'right',
      render: (_, record) => {
        const price = record.price || 0
        return <div style={{ fontWeight: 800, color: '#4284d6', fontSize: '20px' }}>{price.toLocaleString()}원</div>
      },
    },
    {
      title: <span style={{ fontSize: '18px' }}>결과</span>,
      dataIndex: 'result',
      key: 'result',
      width: 140,
      align: 'center',
      render: (value?: string) => {
        if (!value)
          return (
            <Tag
              color="default"
              icon={<SyncOutlined spin={false} />}
              style={{ borderRadius: 20, padding: '6px 16px', fontSize: 15, border: 'none' }}
            >
              대기
            </Tag>
          )
        if (value === '성공')
          return (
            <Tag
              color="success"
              icon={<CheckCircleOutlined />}
              style={{ borderRadius: 20, padding: '6px 16px', fontSize: 15, fontWeight: 800, border: 'none' }}
            >
              성공
            </Tag>
          )
        return (
          <Tag
            color="error"
            icon={<InfoCircleOutlined />}
            style={{ borderRadius: 20, padding: '6px 16px', fontSize: 15, fontWeight: 800, border: 'none' }}
            title={value}
          >
            실패
          </Tag>
        )
      },
    },
    {
      title: <span style={{ fontSize: '18px' }}>관리</span>,
      key: 'action',
      width: 180,
      align: 'center',
      render: (_, record) => (
        <Space size={12}>
          <Button
            size="large"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingProduct(record)
              setIsEditModalVisible(true)
            }}
            style={{ fontSize: 16, fontWeight: 700, borderRadius: 10 }}
          >
            수정
          </Button>
          <Popconfirm
            title="상품 삭제"
            description="이 상품을 목록에서 삭제하시겠습니까?"
            onConfirm={() => removeProducts([record.id])}
            okText="삭제"
            cancelText="취소"
            okButtonProps={{ danger: true, size: 'large' }}
            cancelButtonProps={{ size: 'large' }}
          >
            <Button
              size="large"
              danger
              icon={<DeleteOutlined />}
              style={{ fontSize: 16, fontWeight: 700, borderRadius: 10 }}
            >
              삭제
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]
  const selectedAccount = settings.accounts.find(account => account.id === settings.selectedAccountId)
  const selectedCount = selectedKeys.length
  const totalCount = products.length

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#4284d6',
          borderRadius: 12,
        },
      }}
    >
      <div style={{ maxWidth: 1400, margin: '0 auto' }}>
        {permission.hasPermission === false && (
          <Alert
            message={<span style={{ fontSize: '18px', fontWeight: 800 }}>계정 인증 실패</span>}
            description={
              <div style={{ fontSize: '16px', marginTop: 8 }}>
                현재 계정으로는 상품 등록이 불가능합니다. 관리자에게 문의하세요.
                {permission.accountInfo?.periodEnd && (
                  <div style={{ marginTop: '12px', fontWeight: 700, color: '#ff4d4f' }}>
                    계정 만료일: {new Date(permission.accountInfo.periodEnd).toLocaleDateString('ko-KR')}
                  </div>
                )}
              </div>
            }
            type="error"
            showIcon
            style={{ marginBottom: '32px', borderRadius: 16, padding: '20px' }}
          />
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 32 }}>
          <div>
            <Title level={1} style={{ fontSize: 36, fontWeight: 900, margin: 0, color: '#262626' }}>
              상품 등록 관리
            </Title>
            <Text style={{ fontSize: 18, color: '#8c8c8c', marginTop: 8, display: 'block' }}>
              가지고 계신 상품을 학교장터에 쉽고 빠르게 등록하세요.
            </Text>
          </div>
          <Space size={24}>
            <div
              style={{
                textAlign: 'right',
                background: '#f5f5f5',
                padding: '16px 24px',
                borderRadius: 16,
                border: '1px solid #e8e8e8',
              }}
            >
              <div
                style={{
                  fontSize: 16,
                  color: '#595959',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 10,
                  marginBottom: 8,
                }}
              >
                <GlobalOutlined style={{ color: '#4284d6' }} /> 현재 IP:
                <span style={{ color: '#262626', fontWeight: 800 }}>{currentPublicIp || '-'}</span>
              </div>
              <div
                style={{
                  fontSize: 16,
                  color: '#595959',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 10,
                }}
              >
                <UserOutlined style={{ color: '#4284d6' }} /> 최근 등록 IP:
                <span style={{ color: '#262626', fontWeight: 800 }}>{selectedAccount?.lastRegisteredIp || '-'}</span>
              </div>
            </div>
          </Space>
        </div>

        <Card
          bordered={false}
          style={{
            boxShadow: '0 8px 24px rgba(66, 132, 214, 0.08)',
            borderRadius: 20,
            marginBottom: 32,
            opacity: permission.hasPermission === false ? 0.6 : 1,
            padding: '16px',
          }}
        >
          {/* 상단 액션 행: 계정 선택 및 최종 등록 버튼 */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 40,
              gap: 24,
              flexWrap: 'wrap',
            }}
          >
            <Space size={20} align="center">
              <div
                style={{
                  background: '#fff',
                  padding: '12px 20px',
                  borderRadius: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  border: '2px solid #4284d6',
                  minWidth: 350,
                }}
              >
                <UserOutlined style={{ color: '#4284d6', fontSize: 22 }} />
                <Select
                  variant="borderless"
                  style={{ width: '100%', fontWeight: 800, fontSize: '18px' }}
                  placeholder="작업할 사업자(계정) 선택"
                  value={settings.selectedAccountId}
                  options={settings.accounts.map((account, index) => ({
                    label: account.name?.trim() || account.loginId || `계정 ${index + 1}`,
                    value: account.id,
                  }))}
                  onChange={updateSelectedAccountId}
                  disabled={settings.loading}
                />
              </div>
              <Tag
                style={{
                  borderRadius: 12,
                  padding: '12px 24px',
                  fontSize: 18,
                  fontWeight: 800,
                  margin: 0,
                  border: 'none',
                  backgroundColor: selectedCount > 0 ? '#4284d6' : '#f0f2f5',
                  color: selectedCount > 0 ? '#fff' : '#8c8c8c',
                  boxShadow: selectedCount > 0 ? '0 4px 10px rgba(66, 132, 214, 0.3)' : 'none',
                }}
              >
                선택 {selectedCount.toLocaleString()}개 / 전체 {totalCount.toLocaleString()}개
              </Tag>
            </Space>

            <div style={{ display: 'flex', gap: 16 }}>
              <Button
                size="large"
                type="primary"
                icon={<CheckCircleOutlined style={{ fontSize: 28 }} />}
                onClick={registerProducts}
                loading={settings.loading}
                disabled={
                  selectedKeys.length === 0 || permission.hasPermission === false || !settings.selectedAccountId
                }
                style={{
                  borderRadius: 16,
                  fontWeight: 900,
                  padding: '0 60px',
                  height: 80,
                  fontSize: 26,
                  background: '#4284d6',
                  borderColor: '#4284d6',
                  boxShadow: '0 10px 25px rgba(66, 132, 214, 0.4)',
                }}
              >
                학교장터 등록 시작
              </Button>
              <Button
                size="large"
                type="primary"
                danger
                icon={<StopOutlined style={{ fontSize: 24 }} />}
                onClick={cancelRegistration}
                disabled={!settings.loading}
                style={{ borderRadius: 16, fontWeight: 800, height: 80, fontSize: 20, minWidth: 140 }}
              >
                중단하기
              </Button>
            </div>
          </div>

          {/* 중간 도구함: 엑셀 편의 도구 (선택 사항) */}
          <div
            style={{
              background: '#f8fbff',
              padding: '32px',
              borderRadius: 24,
              border: '2px dashed #4284d6',
              marginBottom: 40,
            }}
          >
            <div
              style={{
                fontSize: 20,
                color: '#262626',
                fontWeight: 900,
                marginBottom: 24,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <FileExcelOutlined style={{ color: '#1d6f42', fontSize: 24 }} /> 대량 등록/수정용 엑셀 보조 도구
            </div>

            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Button
                  size="large"
                  icon={<UploadOutlined style={{ fontSize: 20 }} />}
                  onClick={async () => {
                    const filePath = await ipcRenderer.invoke('select-excel')
                    if (filePath) {
                      await uploadExcelData(filePath)
                    }
                  }}
                  loading={settings.loading}
                  style={{
                    borderRadius: 14,
                    fontWeight: 800,
                    height: 64,
                    fontSize: 18,
                    minWidth: 240,
                    backgroundColor: '#fff',
                    borderColor: '#4284d6',
                    color: '#4284d6',
                  }}
                >
                  엑셀 파일로 상품 올리기
                </Button>
                <span style={{ fontSize: 15, color: '#8c8c8c', textAlign: 'center', fontWeight: 600 }}>
                  목록에 일괄 추가
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Button
                  size="large"
                  icon={<EditOutlined style={{ fontSize: 20 }} />}
                  onClick={async () => {
                    const filePath = await ipcRenderer.invoke('select-excel')
                    if (filePath) {
                      await uploadExcelModifyData(filePath)
                    }
                  }}
                  loading={settings.loading}
                  style={{
                    borderRadius: 14,
                    fontWeight: 800,
                    height: 64,
                    fontSize: 18,
                    minWidth: 240,
                    backgroundColor: '#fff',
                  }}
                >
                  엑셀로 정보 수정하기
                </Button>
                <span style={{ fontSize: 15, color: '#8c8c8c', textAlign: 'center', fontWeight: 600 }}>
                  엑셀 내용으로 상품 업데이트
                </span>
              </div>

              <div style={{ width: 2, height: 64, background: '#e8e8e8', margin: '0 10px' }} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Button
                  size="large"
                  icon={<DownloadOutlined style={{ fontSize: 20 }} />}
                  onClick={downloadExcelData}
                  loading={settings.loading}
                  disabled={totalCount === 0}
                  style={{
                    borderRadius: 14,
                    fontWeight: 800,
                    height: 64,
                    fontSize: 18,
                    minWidth: 280,
                    backgroundColor: selectedCount > 0 ? '#f0f7ff' : '#fff',
                    borderColor: selectedCount > 0 ? '#4284d6' : '#d9d9d9',
                    color: selectedCount > 0 ? '#4284d6' : '#595959',
                  }}
                >
                  {selectedCount > 0 ? `선택한 ${selectedKeys.length}개 엑셀 저장` : '전체 품목 엑셀 저장'}
                </Button>
                <span style={{ fontSize: 15, color: '#8c8c8c', textAlign: 'center', fontWeight: 600 }}>
                  현재 내용을 파일로 보관
                </span>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 20,
              padding: '0 8px',
            }}
          >
            <Button
              size="large"
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleDirectRegister}
              style={{
                fontWeight: 800,
                fontSize: 18,
                height: 54,
                padding: '0 32px',
                borderRadius: 12,
                backgroundColor: '#4284d6',
                boxShadow: '0 4px 12px rgba(66, 132, 214, 0.15)',
              }}
            >
              새 상품 직접 등록
            </Button>
            <Popconfirm
              title={<span style={{ fontSize: '18px', fontWeight: 800 }}>선택 상품 삭제</span>}
              description={
                <span style={{ fontSize: '16px' }}>
                  선택된 {selectedCount}개의 상품을 목록에서 정말 삭제하시겠습니까?
                </span>
              }
              onConfirm={() => removeProducts(selectedKeys)}
              okText="예, 삭제합니다"
              cancelText="아니오"
              okButtonProps={{ danger: true, size: 'large', style: { borderRadius: 8, fontWeight: 700 } }}
              cancelButtonProps={{ size: 'large', style: { borderRadius: 8 } }}
              disabled={selectedCount === 0 || settings.loading}
            >
              <Button
                size="large"
                danger
                type="text"
                icon={<DeleteOutlined />}
                disabled={selectedCount === 0 || settings.loading}
                style={{
                  fontWeight: 800,
                  fontSize: 18,
                  height: 54,
                  padding: '0 24px',
                  color: selectedCount > 0 ? '#ff4d4f' : '#bfbfbf',
                }}
              >
                선택 항목({selectedCount || 0}) 전체 삭제
              </Button>
            </Popconfirm>
          </div>

          <Table
            columns={columns}
            dataSource={products}
            rowKey="id"
            rowSelection={{
              type: 'checkbox',
              selectedRowKeys: selectedKeys,
              onChange: keys => setSelectedKeys(keys as string[]),
              getCheckboxProps: () => ({
                disabled: permission.hasPermission === false || settings.loading,
              }),
            }}
            loading={settings.loading}
            pagination={{
              defaultPageSize: 50,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100, 200, 500],
              position: ['bottomCenter'],
              style: { marginTop: 40 },
            }}
            className="premium-table"
          />
        </Card>

        <EditProductModal
          visible={isEditModalVisible}
          product={editingProduct}
          onSave={handleSaveProduct}
          onCancel={() => {
            setIsEditModalVisible(false)
            setEditingProduct(null)
          }}
        />

        <Card
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '10px 0' }}>
              <div
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  backgroundColor: settings.loading ? '#52c41a' : '#bfbfbf',
                  animation: settings.loading ? 'pulse 2s infinite' : 'none',
                  boxShadow: settings.loading ? '0 0 10px rgba(82, 196, 26, 0.5)' : 'none',
                }}
              />
              <span style={{ fontSize: 24, fontWeight: 900, color: '#262626' }}>실시간 작업 진행 현황</span>
            </div>
          }
          bordered={false}
          extra={
            <Button onClick={clearLogs} size="large" type="link" style={{ fontWeight: 800, fontSize: 16 }}>
              진행 기록 지우기
            </Button>
          }
          style={{
            boxShadow: '0 8px 24px rgba(0,0,0,0.05)',
            borderRadius: 24,
            marginTop: 40,
            marginBottom: 60,
            overflow: 'hidden',
          }}
        >
          <div
            ref={terminalRef}
            style={{
              backgroundColor: '#141414',
              color: '#fff',
              height: '350px',
              overflowY: 'auto',
              padding: '24px',
              fontFamily:
                'Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
              borderRadius: '16px',
              fontSize: 17,
              lineHeight: 2.0,
              boxShadow: 'inset 0 4px 12px rgba(0,0,0,0.3)',
            }}
          >
            {logs.length === 0 ? (
              <div
                style={{ color: '#595959', fontStyle: 'italic', textAlign: 'center', marginTop: '130px', fontSize: 20 }}
              >
                작업 등록 대기 중입니다. 상단 버튼을 눌러 작업을 시작해 주세요.
              </div>
            ) : (
              logs.map((log, index) => (
                <div
                  key={index}
                  style={{
                    padding: '6px 0',
                    borderBottom: '1px solid rgba(255,255,255,0.03)',
                    display: 'flex',
                    gap: 12,
                  }}
                >
                  <span style={{ color: '#4284d6', flexShrink: 0, fontWeight: 700 }}>
                    [{new Date().toLocaleTimeString()}]
                  </span>
                  <span
                    style={{
                      color: log.level === 'error' ? '#ff4d4f' : log.level === 'warning' ? '#faad14' : '#fff',
                      wordBreak: 'break-all',
                      fontWeight: log.level === 'error' ? 800 : 500,
                    }}
                  >
                    {log.log}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <style>{`
        @keyframes pulse {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(82, 196, 26, 0.7); }
          70% { transform: scale(1.1); box-shadow: 0 0 0 12px rgba(82, 196, 26, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(82, 196, 26, 0); }
        }
        .premium-table .ant-table {
          background: transparent;
        }
        .premium-table .ant-table-thead > tr > th {
          background: #f8fafc;
          font-weight: 900;
          font-size: 18px;
          color: #262626;
          border-bottom: 3px solid #eef2f6;
          padding: 24px 16px;
        }
        .premium-table .ant-table-tbody > tr > td {
          font-size: 17px;
          padding: 24px 16px;
          border-bottom: 1px solid #f0f0f0;
        }
        .premium-table .ant-table-tbody > tr:hover > td {
          background: #f9fbff !important;
        }
        .premium-table .ant-table-row-selected > td {
          background: #f0f7ff !important;
        }
        .ant-table-selection-column {
          width: 80px;
        }
        .ant-checkbox-inner {
          width: 24px;
          height: 24px;
          border-radius: 6px;
        }
        .ant-checkbox-checked .ant-checkbox-inner::after {
          width: 8px;
          height: 14px;
          transform: rotate(45deg) scale(1) translate(-50%, -50%);
          left: 22%;
          top: 45%;
        }
        .ant-pagination-item, .ant-pagination-prev, .ant-pagination-next {
          height: 48px !important;
          min-width: 48px !important;
          line-height: 46px !important;
          border-radius: 12px !important;
          font-size: 18px !important;
        }
        .ant-select-selector {
          height: auto !important;
        }
      `}</style>
    </ConfigProvider>
  )
}

export default Register
