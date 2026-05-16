import HomeIcon from '@mui/icons-material/Home'
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet'
import BarChartIcon from '@mui/icons-material/BarChart'
import PeopleIcon from '@mui/icons-material/People'
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth'
import DesignServicesIcon from '@mui/icons-material/DesignServices'
import GroupsIcon from '@mui/icons-material/Groups'
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts'
import WhatsAppIcon from '@mui/icons-material/WhatsApp'
import LogoutIcon from '@mui/icons-material/Logout'
import type { LoggedUser, Page } from '../types'

const allNavItems: { id: Page; label: string; icon: React.ReactNode; module: keyof LoggedUser['permissions'] | 'home' }[] = [
  { id: 'home', label: 'Dashboard', icon: <HomeIcon fontSize="small" />, module: 'home' },
  { id: 'cash', label: 'Caixa', icon: <AccountBalanceWalletIcon fontSize="small" />, module: 'cash' },
  { id: 'financial', label: 'Financeiro', icon: <BarChartIcon fontSize="small" />, module: 'financial' },
  { id: 'clients', label: 'Clientes', icon: <PeopleIcon fontSize="small" />, module: 'clients' },
  { id: 'monthlies', label: 'Mensalidades', icon: <CalendarMonthIcon fontSize="small" />, module: 'monthlies' },
  { id: 'extra_services', label: 'Serviços Extras', icon: <DesignServicesIcon fontSize="small" />, module: 'extra_services' },
  { id: 'employees', label: 'Funcionários', icon: <GroupsIcon fontSize="small" />, module: 'employees' },
  { id: 'whatsapp', label: 'WhatsApp', icon: <WhatsAppIcon fontSize="small" />, module: 'whatsapp' },
  { id: 'users', label: 'Usuários', icon: <ManageAccountsIcon fontSize="small" />, module: 'users' },
]

interface Props {
  current: Page
  onChange: (page: Page) => void
  onLogout: () => void
  user: LoggedUser
}

export function Sidebar({ current, onChange, onLogout, user }: Props) {
  const visibleItems = allNavItems.filter(item => {
    if (item.module === 'home') return true
    if (user.is_superadmin) return true
    return user.permissions[item.module as keyof LoggedUser['permissions']] === true
  })

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">
          <img src="/logo-branco.png" alt="Logo" style={{ width: 90, height: 90, objectFit: 'contain' }} onError={e => { (e.target as HTMLImageElement).style.display = 'none' }} />
        </div>
        <div className="sidebar-logo-text">
          <h1>CONEACT FOOD</h1>
          <span>AGÊNCIA · v1.0</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {visibleItems.map(item => (
          <button
            key={item.id}
            className={`nav-btn ${current === item.id ? 'active' : ''}`}
            onClick={() => onChange(item.id)}
          >
            <span className="icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="user-card">
          <div className="user-avatar">{user.name.charAt(0).toUpperCase()}</div>
          <div className="user-info">
            <p>{user.name}</p>
            <span>{user.is_superadmin ? 'Super Admin' : 'Usuário'}</span>
          </div>
        </div>
        <button
          onClick={onLogout}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            padding: '10px 16px', border: '1px solid var(--sidebar-border)', borderRadius: 'var(--radius-md)',
            background: 'transparent', color: 'var(--sidebar-text)', fontFamily: 'var(--font)',
            fontSize: 'var(--font-sm)', fontWeight: 600, cursor: 'pointer', transition: 'background 0.15s',
          }}
          onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--sidebar-hover)' }}
          onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
        >
          <LogoutIcon fontSize="small" />
          Sair
        </button>
      </div>
    </aside>
  )
}
