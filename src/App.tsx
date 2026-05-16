import { useState, useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { ToastHost } from './components/ToastHost'
import { GlobalLoadingBar } from './components/GlobalLoadingBar'
import { useToast } from './hooks/useToast'
import { LoginPage } from './pages/LoginPage'
import { HomePage } from './pages/HomePage'
import { CashPage } from './pages/CashPage'
import { FinancialPage } from './pages/FinancialPage'
import { ClientsPage } from './pages/ClientsPage'
import { MonthliesPage } from './pages/MonthliesPage'
import { ExtraServicesPage } from './pages/ExtraServicesPage'
import { EmployeesPage } from './pages/EmployeesPage'
import { UsersPage } from './pages/UsersPage'
import { WhatsAppPage } from './pages/WhatsAppPage'
import type { LoggedUser, Page } from './types'

function TitleBar() {
  return (
    <div className="app-titlebar">
      <img
        src="/logo-branco.png"
        className="app-titlebar-logo"
        alt=""
        onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
      />
      <span className="app-titlebar-title">CONEACT FOOD</span>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState<LoggedUser | null>(null)
  const [page, setPage] = useState<Page>('home')
  const { toasts, show: showToast, dismiss } = useToast()
  const [updateReady, setUpdateReady] = useState(false)

  useEffect(() => {
    const id = window.api.updates.onDownloaded(() => setUpdateReady(true))
    return () => window.api.updates.off(id)
  }, [])

  function handleLogin(loggedUser: LoggedUser) {
    setUser(loggedUser)
    setPage('home')
  }

  function handleLogout() {
    setUser(null)
    setPage('home')
  }

  if (!user) {
    return (
      <div className="app-root">
        <GlobalLoadingBar />
        <TitleBar />
        <LoginPage onLogin={handleLogin} />
        <ToastHost toasts={toasts} onDismiss={dismiss} />
      </div>
    )
  }

  return (
    <div className="app-root">
      <GlobalLoadingBar />
      <TitleBar />

      {updateReady && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16,
          padding: '9px 20px', background: 'var(--success)', color: '#fff',
          fontSize: 'var(--font-sm)', fontWeight: 600, flexShrink: 0,
        }}>
          <span>Nova versão disponível e pronta para instalar.</span>
          <button
            onClick={() => window.api.updates.install()}
            style={{
              padding: '5px 16px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.5)',
              background: 'rgba(255,255,255,0.15)', color: '#fff', cursor: 'pointer',
              fontFamily: 'var(--font)', fontSize: 'var(--font-sm)', fontWeight: 700,
            }}
          >Reiniciar agora</button>
          <button
            onClick={() => setUpdateReady(false)}
            style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.7)', cursor: 'pointer', fontSize: 18 }}
          >×</button>
        </div>
      )}

      <div className="app-shell">
        <Sidebar current={page} onChange={setPage} onLogout={handleLogout} user={user} />
        <main className="main-content">
          {page === 'home' && <HomePage showToast={showToast} user={user} onNavigate={p => setPage(p as Page)} />}
          {page === 'cash' && <CashPage showToast={showToast} />}
          {page === 'financial' && <FinancialPage showToast={showToast} />}
          {page === 'clients' && <ClientsPage showToast={showToast} />}
          {page === 'monthlies' && <MonthliesPage showToast={showToast} />}
          {page === 'extra_services' && <ExtraServicesPage showToast={showToast} />}
          {page === 'employees' && <EmployeesPage showToast={showToast} />}
          {page === 'whatsapp' && <WhatsAppPage showToast={showToast} />}
          {page === 'users' && <UsersPage showToast={showToast} currentUser={user} onUserUpdate={u => setUser(u)} />}
        </main>
      </div>

      <ToastHost toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}
