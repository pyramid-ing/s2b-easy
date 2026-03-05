import React, { useEffect, useState } from 'react'
import { Layout, Menu, Typography, ConfigProvider } from 'antd'
import {
  AppstoreOutlined,
  SettingOutlined,
  UploadOutlined,
  CalendarOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { RecoilRoot } from 'recoil'
import Settings from './pages/Settings'
import Register from './pages/Register'
import Sourcing from './pages/Sourcing'
import Management from './pages/Management'
import Pricing from './pages/Pricing'
import License from './pages/License'
import logo from './assets/logo.png'

const { ipcRenderer, shell } = window.require('electron')

const { Header, Sider, Content } = Layout

const App: React.FC = () => {
  const [appVersion, setAppVersion] = useState<string>('')
  const [collapsed, setCollapsed] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  const menuItems = [
    {
      key: '/register',
      icon: <UploadOutlined style={{ fontSize: '22px' }} />,
      label: <span style={{ fontSize: '18px', fontWeight: '800' }}>상품등록</span>,
    },
    {
      key: '/sourcing',
      icon: <AppstoreOutlined style={{ fontSize: '22px' }} />,
      label: <span style={{ fontSize: '18px', fontWeight: '800' }}>소싱</span>,
    },
    {
      key: '/management',
      icon: <CalendarOutlined style={{ fontSize: '22px' }} />,
      label: <span style={{ fontSize: '18px', fontWeight: '800' }}>판매관리일 연장</span>,
    },
    {
      key: '/pricing',
      icon: <CalendarOutlined style={{ fontSize: '22px' }} />,
      label: <span style={{ fontSize: '18px', fontWeight: '800' }}>상품가격수정</span>,
    },
    {
      key: '/settings',
      icon: <SettingOutlined style={{ fontSize: '22px' }} />,
      label: <span style={{ fontSize: '18px', fontWeight: '800' }}>설정</span>,
    },
    {
      key: '/license',
      icon: <SafetyCertificateOutlined style={{ fontSize: '22px' }} />,
      label: <span style={{ fontSize: '18px', fontWeight: '800' }}>라이센스</span>,
    },
  ]

  useEffect(() => {
    const fetchVersion = async () => {
      const version = await ipcRenderer.invoke('get-app-version')
      setAppVersion(version)
    }

    fetchVersion()
  }, [])

  useEffect(() => {
    if (location.pathname === '/') {
      navigate('/register')
    }
  }, [location, navigate])

  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#4284d6',
          borderRadius: 12,
          fontSize: 16,
        },
        components: {
          Menu: {
            itemHeight: 64,
            iconSize: 24,
            itemBorderRadius: 10,
          },
        },
      }}
    >
      <RecoilRoot>
        <Layout style={{ minHeight: '100vh' }}>
          <Sider
            collapsible
            collapsed={collapsed}
            onCollapse={setCollapsed}
            width={280}
            style={{ backgroundColor: '#f9fafb', borderRight: '1px solid #eef0f2' }}
            theme="light"
          >
            <div
              style={{
                padding: collapsed ? '24px 8px' : '32px 16px',
                textAlign: 'center',
                backgroundColor: '#fff',
                borderBottom: '1px solid #eef0f2',
                transition: 'padding 0.2s',
              }}
            >
              <img
                src={logo}
                alt="S2B EASY Logo"
                style={{
                  width: collapsed ? '50px' : '160px',
                  height: 'auto',
                  transition: 'width 0.2s, margin-bottom 0.2s',
                  marginBottom: collapsed ? '0' : '8px',
                }}
              />
              {!collapsed && (
                <div style={{ fontSize: '15px', color: '#8c8c8c', marginTop: '4px' }}>
                  버전 <span style={{ fontWeight: 'bold' }}>{appVersion}</span>
                </div>
              )}
            </div>
            {!collapsed && (
              <div
                style={{
                  padding: '24px 16px',
                  borderBottom: '1px solid #eef0f2',
                  textAlign: 'center',
                }}
              >
                <Typography.Text style={{ color: '#8c8c8c', fontSize: '14px' }}>
                  추가구매 & 문의사항
                  <br />
                  <Typography.Link
                    href="mailto:busidev22@gmail.com"
                    style={{ color: '#4284d6', fontSize: '14px', fontWeight: 'bold' }}
                    onClick={e => {
                      e.preventDefault()
                      shell.openExternal('mailto:busidev22@gmail.com')
                    }}
                  >
                    busidev22@gmail.com
                  </Typography.Link>
                </Typography.Text>
              </div>
            )}
            <Menu
              theme="light"
              mode="inline"
              selectedKeys={[location.pathname]}
              items={menuItems}
              onClick={({ key }) => navigate(key)}
              style={{ borderRight: 0, marginTop: '16px', backgroundColor: 'transparent', padding: '0 12px' }}
            />
          </Sider>
          <Layout style={{ backgroundColor: '#f0f2f5' }}>
            <Header style={{ padding: 0, background: '#fff', borderBottom: '1px solid #eef0f2', height: '80px' }} />
            <Content
              style={{
                margin: '24px',
                background: '#fff',
                borderRadius: '16px',
                padding: '32px',
                boxShadow: '0 4px 12px rgba(66, 132, 214, 0.08)',
                minHeight: 'calc(100vh - 128px)',
              }}
            >
              <Routes>
                <Route path="/register" element={<Register />} />
                <Route path="/sourcing" element={<Sourcing />} />
                <Route path="/management" element={<Management />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/license" element={<License />} />
              </Routes>
            </Content>
          </Layout>
        </Layout>
      </RecoilRoot>
    </ConfigProvider>
  )
}

export default App
