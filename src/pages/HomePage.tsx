import { useEffect, useMemo, useState } from 'react'
import type { Client, ClientMonthlyCharge, Employee, SalaryPayment, Movement, LoggedUser, Page } from '../types'
import type { ShowToast } from '../hooks/useToast'
import TrendingUpIcon from '@mui/icons-material/TrendingUp'
import PeopleIcon from '@mui/icons-material/People'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet'
import { ResponsiveContainer, AreaChart, Area, Tooltip as RechartsTooltip, XAxis } from 'recharts'

interface Props {
  showToast: ShowToast
  user: LoggedUser
  onNavigate: (page: Page) => void
}

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

export function HomePage({ onNavigate }: Props) {
  const [clients, setClients] = useState<Client[]>([])
  const [charges, setCharges] = useState<ClientMonthlyCharge[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [salaryPayments, setSalaryPayments] = useState<SalaryPayment[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      window.api.clients.all(),
      window.api.charges.all(),
      window.api.employees.all(),
      window.api.salaryPayments.all(),
      window.api.movements.all(),
    ]).then(([c, ch, e, sp, mv]) => {
      setClients(c)
      setCharges(ch)
      setEmployees(e)
      setSalaryPayments(sp)
      setMovements(mv)
    }).finally(() => setLoading(false))
  }, [])

  // Histórico dos últimos 6 meses
  const last6 = useMemo(() => {
    const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
    const now = new Date()
    const buckets: { label: string; key: string; entrada: number; saida: number }[] = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      buckets.push({ label: MONTHS_SHORT[d.getMonth()], key, entrada: 0, saida: 0 })
    }
    for (const m of movements) {
      const k = m.date.slice(0, 7)
      const b = buckets.find(x => x.key === k)
      if (!b) continue
      if (m.type === 'Entrada') b.entrada += m.amount
      else b.saida += m.amount
    }
    return buckets.map(b => ({ ...b, saldo: b.entrada - b.saida }))
  }, [movements])

  const today = new Date()
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  const todayStr = today.toISOString().slice(0, 10)

  const activeClients = clients.filter(c => c.status === 'Ativo')
  const totalMonthly = activeClients.reduce((s, c) => s + c.monthly_fee, 0)

  const thisMonthCharges = charges.filter(ch => ch.reference_month === currentMonth)
  const overdueCharges = charges.filter(ch =>
    !ch.paid_at && !ch.is_pro_bono && ch.due_date < todayStr
  )
  const overdueClients = ([...new Set(overdueCharges.map(c => c.client_id))]
    .map(id => clients.find(c => c.id === id))
    .filter(Boolean) as Client[])
    .map(c => ({ client: c, total: overdueCharges.filter(o => o.client_id === c.id).reduce((s, o) => s + o.amount, 0) }))
    .sort((a, b) => b.total - a.total)
    .map(x => x.client)

  const pendingThisMonth = thisMonthCharges.filter(ch => !ch.paid_at && !ch.is_pro_bono)
  const receivedThisMonth = thisMonthCharges.filter(ch => !!ch.paid_at).reduce((s, c) => s + c.amount, 0)

  // Salary alerts: employees with pending payment this month
  const salaryAlerts = employees.filter(emp => {
    if (!emp.is_active) return false
    const empPayments = salaryPayments.filter(p =>
      p.employee_id === emp.id && p.reference_period.startsWith(currentMonth)
    )
    if (emp.payment_type === 'monthly') {
      const payDay = emp.payment_day_1
      const dueDate = `${currentMonth}-${String(payDay).padStart(2, '0')}`
      return todayStr > dueDate && empPayments.length === 0
    } else {
      // biweekly: check each half
      const day1 = emp.payment_day_1
      const day2 = emp.payment_day_2!
      const due1 = `${currentMonth}-${String(day1).padStart(2, '0')}`
      const due2 = `${currentMonth}-${String(day2).padStart(2, '0')}`
      const paid1 = empPayments.some(p => p.reference_period.endsWith('-1'))
      const paid2 = empPayments.some(p => p.reference_period.endsWith('-2'))
      return (todayStr > due1 && !paid1) || (todayStr > due2 && !paid2)
    }
  })

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Dashboard</h2>
          <p>Visão geral da agência — {today.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-grid kpi-grid-4" style={{ marginBottom: 24 }}>
        <KpiCard
          icon={<PeopleIcon />}
          label="Clientes Ativos"
          value={String(activeClients.length)}
          color="var(--primary)"
          bg="var(--primary-light)"
        />
        <KpiCard
          icon={<TrendingUpIcon />}
          label="Receita Mensal Potencial"
          value={fmt(totalMonthly)}
          color="var(--success)"
          bg="var(--success-light)"
        />
        <KpiCard
          icon={<AccountBalanceWalletIcon />}
          label="Recebido este Mês"
          value={fmt(receivedThisMonth)}
          color="var(--accent)"
          bg="var(--accent-light)"
        />
        <KpiCard
          icon={<WarningAmberIcon />}
          label="Pendentes este Mês"
          value={String(pendingThisMonth.length)}
          color="var(--warning)"
          bg="var(--warning-light)"
          onClick={() => onNavigate('monthlies')}
        />
      </div>

      {/* Trend chart */}
      <div className="card-elevated" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div>
            <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700 }}>Evolução Financeira</h3>
            <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>Entradas, saídas e saldo dos últimos 6 meses</p>
          </div>
        </div>
        <div style={{ width: '100%', height: 180 }}>
          <ResponsiveContainer>
            <AreaChart data={last6} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="grEntrada" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--success)" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="var(--success)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="grSaida" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--danger)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="var(--danger)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
              <RechartsTooltip
                formatter={(v: any, name: any) => [fmt(Number(v)), name === 'entrada' ? 'Entradas' : name === 'saida' ? 'Saídas' : 'Saldo']}
                contentStyle={{ borderRadius: 8, border: '1px solid var(--border)', fontSize: 12 }}
              />
              <Area type="monotone" dataKey="entrada" stroke="var(--success)" strokeWidth={2} fill="url(#grEntrada)" />
              <Area type="monotone" dataKey="saida" stroke="var(--danger)" strokeWidth={2} fill="url(#grSaida)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* Overdue clients */}
        <div className="card-elevated">
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'var(--danger)' }}>⚠</span> Clientes com Mensalidade Atrasada
            {overdueClients.length > 0 && (
              <span className="badge badge-danger">{overdueClients.length}</span>
            )}
          </h3>
          {overdueClients.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-sm)', textAlign: 'center', padding: '20px 0' }}>Nenhum cliente em atraso 🎉</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {overdueClients.slice(0, 6).map(client => {
                const clientOverdue = overdueCharges.filter(c => c.client_id === client.id)
                return (
                  <div key={client.id} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 14px', background: 'var(--danger-light)', borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--danger)', cursor: 'pointer',
                  }} onClick={() => onNavigate('monthlies')}>
                    <div>
                      <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)' }}>{client.display_name || client.company_name}</p>
                      <p style={{ fontSize: 'var(--font-xs)', color: 'var(--danger)' }}>
                        {clientOverdue.length} {clientOverdue.length === 1 ? 'mês em atraso' : 'meses em atraso'}
                      </p>
                    </div>
                    <span style={{ fontWeight: 700, color: 'var(--danger)', fontSize: 'var(--font-sm)' }}>
                      {fmt(clientOverdue.reduce((s, c) => s + c.amount, 0))}
                    </span>
                  </div>
                )
              })}
              {overdueClients.length > 6 && (
                <button className="btn-secondary btn-sm" onClick={() => onNavigate('monthlies')} style={{ alignSelf: 'center' }}>
                  Ver todos ({overdueClients.length})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Salary alerts */}
        <div className="card-elevated">
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'var(--warning)' }}>💰</span> Alertas Salariais
            {salaryAlerts.length > 0 && (
              <span className="badge badge-warning">{salaryAlerts.length}</span>
            )}
          </h3>
          {salaryAlerts.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-sm)', textAlign: 'center', padding: '20px 0' }}>Nenhum pagamento salarial pendente 🎉</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {salaryAlerts.map(emp => (
                <div key={emp.id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '10px 14px', background: 'var(--warning-light)', borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--warning)', cursor: 'pointer',
                }} onClick={() => onNavigate('employees')}>
                  <div>
                    <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)' }}>{emp.name}</p>
                    <p style={{ fontSize: 'var(--font-xs)', color: 'var(--warning)' }}>
                      Pagamento {emp.payment_type === 'monthly' ? 'mensal' : 'quinzenal'} pendente
                    </p>
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--warning)', fontSize: 'var(--font-sm)' }}>
                    {fmt(emp.monthly_salary)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

interface KpiCardProps {
  icon: React.ReactNode
  label: string
  value: string
  color: string
  bg: string
  onClick?: () => void
}

function KpiCard({ icon, label, value, color, bg, onClick }: KpiCardProps) {
  return (
    <div className="card-elevated" style={{ cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <p className="card-label">{label}</p>
        <div style={{ width: 36, height: 36, borderRadius: '50%', background: bg, color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {icon}
        </div>
      </div>
      <p className="card-value" style={{ color }}>{value}</p>
    </div>
  )
}
