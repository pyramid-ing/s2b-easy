import React, { useEffect, useMemo, useState } from 'react'
import {
  Button,
  Card,
  Divider,
  Form,
  Input,
  message,
  Space,
  Switch,
  Select,
  Radio,
  Tag,
  Tooltip,
  Typography,
  ConfigProvider,
} from 'antd'
import {
  FolderOutlined,
  PlusOutlined,
  DeleteOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  QuestionCircleOutlined,
  SyncOutlined,
  SettingOutlined,
} from '@ant-design/icons'

const { Title, Text } = Typography
const { ipcRenderer } = window.require('electron')

const VALID_DELIVERY_AREAS = [
  '강원',
  '경기',
  '경남',
  '경북',
  '광주',
  '대구',
  '대전',
  '부산',
  '서울',
  '울산',
  '인천',
  '전남',
  '전북',
  '제주',
  '충남',
  '충북',
  '세종',
] as const

type DeliveryAreaPresetMode = 'nationwide' | 'custom'

interface AccountFormItem {
  id: string
  name?: string
  loginId: string
  loginPw: string
  lastRegisteredIp?: string
  deliveryAreaPresetMode: DeliveryAreaPresetMode
  deliveryAreas: string[]
}

interface SettingsForm {
  fileDir: string
  accounts: AccountFormItem[]
  activeAccountId?: string
  registrationDelayMin: number
  registrationDelayMax: number
  imageOptimize: boolean
  headless: boolean
}

type ValidityStatus = 'unknown' | 'checking' | 'valid' | 'invalid'

interface AccountValidityItem {
  status: ValidityStatus
  loginId: string
  periodEnd?: string | null
}

const createEmptyAccount = (): AccountFormItem => ({
  id: `account-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  name: '',
  loginId: '',
  loginPw: '',
  lastRegisteredIp: '',
  deliveryAreaPresetMode: 'nationwide',
  deliveryAreas: [],
})

const normalizeAccounts = (accounts?: Partial<AccountFormItem>[]): AccountFormItem[] => {
  const raw = Array.isArray(accounts) ? accounts : []
  return raw.map(account => {
    const mode: DeliveryAreaPresetMode =
      account.deliveryAreaPresetMode === 'custom' &&
      Array.isArray(account.deliveryAreas) &&
      account.deliveryAreas.length > 0
        ? 'custom'
        : 'nationwide'
    return {
      id: account.id || createEmptyAccount().id,
      name: typeof account.name === 'string' ? account.name : '',
      loginId: typeof account.loginId === 'string' ? account.loginId : '',
      loginPw: typeof account.loginPw === 'string' ? account.loginPw : '',
      lastRegisteredIp: typeof account.lastRegisteredIp === 'string' ? account.lastRegisteredIp : '',
      deliveryAreaPresetMode: mode,
      deliveryAreas:
        mode === 'custom'
          ? (account.deliveryAreas || []).filter((area): area is string =>
              VALID_DELIVERY_AREAS.includes(area as (typeof VALID_DELIVERY_AREAS)[number]),
            )
          : [],
    }
  })
}

const Settings: React.FC = () => {
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [accountValidity, setAccountValidity] = useState<Record<string, AccountValidityItem>>({})
  const [checkingAll, setCheckingAll] = useState(false)
  const watchedAccounts = Form.useWatch('accounts', form) as AccountFormItem[] | undefined

  const accountOptions = useMemo(
    () =>
      (watchedAccounts || [])
        .filter(account => !!account?.id)
        .map((account, index) => ({
          label: account.name?.trim() || account.loginId?.trim() || `계정 ${index + 1}`,
          value: account.id!,
        })),
    [watchedAccounts],
  )

  useEffect(() => {
    loadSettings().finally(() => setInitialLoading(false))
  }, [])

  useEffect(() => {
    const accounts = watchedAccounts || []
    setAccountValidity(prev => {
      const next: Record<string, AccountValidityItem> = {}
      accounts.forEach(account => {
        if (!account?.id) return
        const trimmedLoginId = (account.loginId || '').trim()
        const prevItem = prev[account.id]
        if (prevItem && prevItem.loginId === trimmedLoginId) {
          next[account.id] = prevItem
        } else {
          next[account.id] = { status: 'unknown', loginId: trimmedLoginId }
        }
      })
      return next
    })
  }, [watchedAccounts])

  const loadSettings = async () => {
    try {
      const settingsData = await ipcRenderer.invoke('get-settings')
      if (settingsData) {
        const legacyDelay = Number(settingsData.registrationDelay)
        const rawMin = Number(settingsData.registrationDelayMin)
        const rawMax = Number(settingsData.registrationDelayMax)
        const fallbackDelay = Number.isFinite(legacyDelay) ? legacyDelay : 0
        const registrationDelayMin = Number.isFinite(rawMin) ? rawMin : fallbackDelay
        const registrationDelayMax = Number.isFinite(rawMax) ? rawMax : fallbackDelay
        const normalizedAccounts = normalizeAccounts(settingsData.accounts)

        form.setFieldsValue({
          ...settingsData,
          accounts: normalizedAccounts,
          activeAccountId:
            normalizedAccounts.find((account: AccountFormItem) => account.id === settingsData.activeAccountId)?.id ||
            normalizedAccounts[0]?.id ||
            undefined,
          registrationDelayMin,
          registrationDelayMax,
        })
        await checkAllAccountValidity(normalizedAccounts)
      }
    } catch (error) {
      console.error('Failed to load settings:', error)
      message.error('설정을 불러오는데 실패했습니다.')
    }
  }

  const checkAccountValidity = async (account: AccountFormItem) => {
    const accountId = account.id
    const loginId = (account.loginId || '').trim()
    if (!accountId) return
    if (!loginId) {
      setAccountValidity(prev => ({ ...prev, [accountId]: { status: 'unknown', loginId: '' } }))
      return
    }

    setAccountValidity(prev => ({
      ...prev,
      [accountId]: { status: 'checking', loginId },
    }))

    try {
      const result = await ipcRenderer.invoke('check-account-validity', { accountId: loginId })
      setAccountValidity(prev => ({
        ...prev,
        [accountId]: {
          status: result?.valid ? 'valid' : 'invalid',
          loginId,
          periodEnd: result?.accountInfo?.periodEnd,
        },
      }))
    } catch (error) {
      setAccountValidity(prev => ({ ...prev, [accountId]: { status: 'invalid', loginId } }))
    }
  }

  const checkAllAccountValidity = async (accounts: AccountFormItem[]) => {
    if (!accounts?.length) return
    setCheckingAll(true)
    try {
      for (const account of accounts) {
        await checkAccountValidity(account)
      }
    } finally {
      setCheckingAll(false)
    }
  }

  const renderValidityTag = (account: AccountFormItem) => {
    const loginId = (account.loginId || '').trim()
    const item = accountValidity[account.id]
    if (!loginId || !item || item.loginId !== loginId || item.status === 'unknown') {
      return (
        <Tag icon={<QuestionCircleOutlined />} color="default">
          미확인
        </Tag>
      )
    }
    if (item.status === 'checking') {
      return (
        <Tag icon={<LoadingOutlined />} color="processing">
          확인중
        </Tag>
      )
    }
    if (item.status === 'valid') {
      return (
        <Tag icon={<CheckCircleOutlined />} color="success" style={{ fontWeight: 700 }}>
          유효 (정상)
        </Tag>
      )
    }
    return (
      <Tooltip title="서버에 등록되지 않은 계정입니다. 이름을 다시 확인하거나 관리자에게 문의해주세요.">
        <Tag icon={<CloseCircleOutlined />} color="error">
          확인 실패
        </Tag>
      </Tooltip>
    )
  }

  const handleSelectDirectory = async () => {
    try {
      let dirPath = await ipcRenderer.invoke('select-directory')
      if (dirPath) {
        dirPath = decodeURIComponent(encodeURIComponent(dirPath))
        form.setFieldValue('fileDir', dirPath)
      }
    } catch (error) {
      console.error('Failed to select directory:', error)
      message.error('디렉토리 선택에 실패했습니다.')
    }
  }

  const handleSubmit = async (values: SettingsForm) => {
    try {
      setLoading(true)

      const normalizedAccounts = normalizeAccounts(values.accounts).filter(
        account => account.loginId.trim() && account.loginPw,
      )
      const activeAccountId =
        normalizedAccounts.find(account => account.id === values.activeAccountId)?.id || normalizedAccounts[0]?.id || ''

      await ipcRenderer.invoke('save-settings', {
        ...values,
        accounts: normalizedAccounts,
        activeAccountId,
      })

      form.setFieldValue('activeAccountId', activeAccountId || undefined)
      message.success('설정이 안전하게 저장되었습니다.')
    } catch (error) {
      console.error('Failed to save settings:', error)
      message.error('설정 저장 중 오류가 발생했습니다.')
    } finally {
      setLoading(false)
    }
  }

  if (initialLoading) {
    return (
      <Card bordered={false} style={{ textAlign: 'center', padding: '100px 0' }}>
        <LoadingOutlined style={{ fontSize: 48, color: '#4284d6' }} spin />
        <div style={{ marginTop: 24, fontSize: 18, color: '#8c8c8c' }}>설정을 불러오는 중입니다...</div>
      </Card>
    )
  }

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#4284d6',
          borderRadius: 12,
        },
      }}
    >
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: '24px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 32 }}>
          <SettingOutlined style={{ fontSize: 32, color: '#4284d6' }} />
          <Title level={1} style={{ fontSize: 32, fontWeight: 900, margin: 0 }}>
            시스템 설정
          </Title>
        </div>

        <Form form={form} layout="vertical" onFinish={handleSubmit} autoComplete="off" disabled={loading}>
          <Card
            bordered={false}
            style={{ borderRadius: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.05)', marginBottom: 24 }}
            title={<span style={{ fontSize: 20, fontWeight: 800 }}>📂 기본 환경 설정</span>}
          >
            <Form.Item
              label={<span style={{ fontWeight: 700, fontSize: 16 }}>파일 저장 기본 폴더 경로</span>}
              name="fileDir"
              rules={[{ required: true, message: '파일 폴더를 선택해주세요' }]}
            >
              <Input
                size="large"
                readOnly
                placeholder="컴퓨터의 저장 위치를 선택하세요"
                addonAfter={
                  <Button
                    type="text"
                    icon={<FolderOutlined />}
                    onClick={handleSelectDirectory}
                    disabled={loading}
                    style={{ fontWeight: 700 }}
                  >
                    폴더 선택
                  </Button>
                }
                style={{ height: 50, borderRadius: 10 }}
              />
            </Form.Item>
          </Card>

          <Card
            bordered={false}
            style={{ borderRadius: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.05)', marginBottom: 24 }}
            title={
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 20, fontWeight: 800 }}>🏢 S2B 계정 관리</span>
                <Space>
                  <Button
                    icon={<SyncOutlined spin={checkingAll} />}
                    onClick={() => checkAllAccountValidity((form.getFieldValue('accounts') || []) as AccountFormItem[])}
                    disabled={loading || checkingAll}
                    style={{ fontWeight: 600 }}
                  >
                    모두 로그인 확인
                  </Button>
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => form.setFieldValue('accounts', [...(watchedAccounts || []), createEmptyAccount()])}
                    disabled={loading}
                    style={{ fontWeight: 700 }}
                  >
                    새 계정 추가
                  </Button>
                </Space>
              </div>
            }
          >
            <Form.List name="accounts">
              {(fields, { add, remove }) => (
                <>
                  {fields.length === 0 && (
                    <div style={{ padding: '40px 0', textAlign: 'center', background: '#f9f9f9', borderRadius: 12 }}>
                      <Text style={{ fontSize: 16, color: '#8c8c8c' }}>
                        등록된 계정이 없습니다. [새 계정 추가] 버튼을 눌러주세요.
                      </Text>
                    </div>
                  )}

                  {fields.map((field, index) => {
                    const account = (watchedAccounts || [])[field.name]
                    const mode = account?.deliveryAreaPresetMode || 'nationwide'

                    return (
                      <Card
                        key={field.key}
                        size="small"
                        type="inner"
                        style={{ marginBottom: 20, borderRadius: 16, border: '1px solid #f0f0f0' }}
                        title={
                          <Space size={12}>
                            <span style={{ fontSize: 18, fontWeight: 800, color: '#262626' }}>
                              {account?.name?.trim() || account?.loginId?.trim() || `사업자 ${index + 1}`}
                            </span>
                            {account ? renderValidityTag(account) : null}
                          </Space>
                        }
                        extra={
                          <Space>
                            <Button
                              type="link"
                              icon={<SyncOutlined />}
                              onClick={() => {
                                const accountValues = form.getFieldValue(['accounts', field.name]) as AccountFormItem
                                if (accountValues) checkAccountValidity(accountValues)
                              }}
                              style={{ fontWeight: 700 }}
                            >
                              인증 확인
                            </Button>
                            <Button
                              danger
                              type="text"
                              icon={<DeleteOutlined />}
                              onClick={() => remove(field.name)}
                              style={{ fontWeight: 700 }}
                            >
                              삭제
                            </Button>
                          </Space>
                        }
                      >
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                          <Form.Item
                            label={<span style={{ fontWeight: 600 }}>아이디 (학교장터)</span>}
                            name={[field.name, 'loginId']}
                            rules={[{ required: true }]}
                          >
                            <Input size="large" />
                          </Form.Item>
                          <Form.Item
                            label={<span style={{ fontWeight: 600 }}>비밀번호</span>}
                            name={[field.name, 'loginPw']}
                            rules={[{ required: true }]}
                          >
                            <Input.Password size="large" />
                          </Form.Item>
                          <Form.Item
                            label={<span style={{ fontWeight: 600 }}>계정 구분 명칭 (별명)</span>}
                            name={[field.name, 'name']}
                          >
                            <Input size="large" placeholder="예: 메인 사업자, 강남 지점" />
                          </Form.Item>
                          <Form.Item
                            label={<span style={{ fontWeight: 600 }}>배송 가능 지역 설정</span>}
                            name={[field.name, 'deliveryAreaPresetMode']}
                          >
                            <Radio.Group size="large" buttonStyle="solid">
                              <Radio.Button value="nationwide">전국 (기본)</Radio.Button>
                              <Radio.Button value="custom">특정 지역만</Radio.Button>
                            </Radio.Group>
                          </Form.Item>
                        </div>

                        {mode === 'custom' && (
                          <Form.Item
                            label={<span style={{ fontWeight: 600 }}>상세 지역 선택</span>}
                            name={[field.name, 'deliveryAreas']}
                            rules={[{ required: true }]}
                          >
                            <Select
                              mode="multiple"
                              size="large"
                              placeholder="배송 가능 지역을 선택하세요"
                              options={VALID_DELIVERY_AREAS.map(area => ({ label: area, value: area }))}
                              style={{ width: '100%' }}
                            />
                          </Form.Item>
                        )}
                      </Card>
                    )
                  })}
                </>
              )}
            </Form.List>

            <Divider />

            <Form.Item
              label={<span style={{ fontWeight: 700, fontSize: 16 }}>기본 선택 계정</span>}
              name="activeAccountId"
              tooltip="앱 실행 시 자동으로 선택될 로그인 정보입니다."
            >
              <Select
                size="large"
                placeholder="처음 사용할 계정을 선택하세요"
                options={accountOptions}
                style={{ height: 50 }}
              />
            </Form.Item>
          </Card>

          <Card
            bordered={false}
            style={{ borderRadius: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.05)', marginBottom: 32 }}
            title={<span style={{ fontSize: 20, fontWeight: 800 }}>⚡ 고급 동작 설정</span>}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }}>
              <Form.Item label={<span style={{ fontWeight: 700, fontSize: 16 }}>상품 등록 대기 간격 (초)</span>}>
                <Space align="center">
                  <Form.Item name="registrationDelayMin" initialValue={5} noStyle>
                    <Input
                      type="number"
                      size="large"
                      min={0}
                      style={{ width: 100, textAlign: 'center' }}
                      addonAfter="초"
                    />
                  </Form.Item>
                  <span style={{ fontSize: 18, color: '#8c8c8c' }}>~</span>
                  <Form.Item name="registrationDelayMax" initialValue={30} noStyle>
                    <Input
                      type="number"
                      size="large"
                      min={0}
                      style={{ width: 100, textAlign: 'center' }}
                      addonAfter="초"
                    />
                  </Form.Item>
                  <Tooltip title="너무 빠르면 학교장터 서버에서 차단될 수 있습니다. (권장: 5~30초)">
                    <QuestionCircleOutlined style={{ color: '#bfbfbf', marginLeft: 8 }} />
                  </Tooltip>
                </Space>
              </Form.Item>

              <div style={{ display: 'flex', gap: 40 }}>
                <Form.Item
                  label={<span style={{ fontWeight: 700, fontSize: 16 }}>이미지 용량 최적화</span>}
                  name="imageOptimize"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>

                <Form.Item
                  label={<span style={{ fontWeight: 700, fontSize: 16 }}>수집 창 숨기기(빠름)</span>}
                  name="headless"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </div>
            </div>
          </Card>

          <Button
            type="primary"
            htmlType="submit"
            loading={loading}
            size="large"
            style={{
              width: '100%',
              height: 70,
              borderRadius: 16,
              fontSize: 22,
              fontWeight: 900,
              boxShadow: '0 8px 20px rgba(66, 132, 214, 0.3)',
              marginBottom: 50,
            }}
          >
            모든 설정값 저장하기
          </Button>
        </Form>
      </div>
    </ConfigProvider>
  )
}

export default Settings
