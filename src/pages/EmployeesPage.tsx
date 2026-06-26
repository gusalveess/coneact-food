import { useEffect, useState } from 'react'
import type { Employee, SalaryPayment } from '../types'
import type { ShowToast } from '../hooks/useToast'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import PaymentsIcon from '@mui/icons-material/Payments'
import AttachFileIcon from '@mui/icons-material/AttachFile'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import HistoryIcon from '@mui/icons-material/History'
import { PhoneInput, formatPhone } from '../components/PhoneInput'
import { CurrencyInput } from '../components/CurrencyInput'
import { ConfirmModal } from '../components/ConfirmModal'
import { useUnsavedClose } from '../hooks/useUnsavedClose'
import { todayISO, currentMonthKey } from '../utils/date'

interface Props { showToast: ShowToast }

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

function blank(): Employee {
  return {
    id: crypto.randomUUID(),
    name: '',
    role: '',
    whatsapp: '',
    payment_type: 'monthly',
    monthly_salary: 0,
    payment_day_1: 5,
    payment_day_2: null,
    hired_at: todayISO(),
    is_active: 1,
    photo_path: null,
    created_at: '',
  }
}

const MONTH_NAMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

// Últimos 12 meses como { value: 'YYYY-MM', label: 'Mês/Ano' } para o seletor do histórico.
function buildMonthFilterOptions(): { value: string; label: string }[] {
  const now = new Date()
  const opts: { value: string; label: string }[] = []
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    opts.push({
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: `${MONTH_NAMES[d.getMonth()]}/${d.getFullYear()}`,
    })
  }
  return opts
}

function buildPeriodOptions(paymentType: 'monthly' | 'biweekly'): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = []
  const now = new Date()
  const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const label = `${MONTHS[d.getMonth()]}/${d.getFullYear()}`
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    if (paymentType === 'monthly') {
      options.push({ value: key, label })
    } else {
      options.push({ value: `${key}-1`, label: `${label} — 1ª Parcela` })
      options.push({ value: `${key}-2`, label: `${label} — 2ª Parcela` })
    }
  }
  return options
}

export function EmployeesPage({ showToast }: Props) {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [payments, setPayments] = useState<SalaryPayment[]>([])
  const [loading, setLoading] = useState(true)

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Employee>(blank())
  const [saving, setSaving] = useState(false)

  const [payModal, setPayModal] = useState<Employee | null>(null)
  const [payDate, setPayDate] = useState(todayISO())
  const [payPeriod, setPayPeriod] = useState('')
  const [payReceipt, setPayReceipt] = useState<string | null>(null)

  const [historyEmp, setHistoryEmp] = useState<Employee | null>(null)
  const [historyMonth, setHistoryMonth] = useState<string>(currentMonthKey())

  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('active')
  const [confirmDeleteEmp, setConfirmDeleteEmp] = useState<Employee | null>(null)
  const [confirmDeletePayment, setConfirmDeletePayment] = useState<SalaryPayment | null>(null)

  const empClose = useUnsavedClose(showModal, editing, () => setShowModal(false))
  const payClose = useUnsavedClose(!!payModal, { date: payDate, period: payPeriod, receipt: payReceipt }, () => setPayModal(null))

  async function load() {
    const [e, p] = await Promise.all([window.api.employees.all(), window.api.salaryPayments.all()])
    setEmployees(e)
    setPayments(p)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = employees.filter(e => {
    if (filterActive === 'active') return e.is_active
    if (filterActive === 'inactive') return !e.is_active
    return true
  })

  function openNew() { setEditing(blank()); setShowModal(true) }
  function openEdit(e: Employee) { setEditing({ ...e }); setShowModal(true) }

  async function handleSave(ev: React.FormEvent) {
    ev.preventDefault()
    setSaving(true)
    const isNew = !editing.created_at
    try {
      await window.api.employees.save(editing)
      setEmployees(prev => isNew
        ? [...prev, { ...editing, created_at: new Date().toISOString() }]
        : prev.map(e => e.id === editing.id ? editing : e)
      )
      showToast('success', isNew ? 'Funcionário cadastrado' : 'Funcionário atualizado')
      setShowModal(false)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(emp: Employee) {
    await window.api.employees.delete(emp.id)
    setEmployees(prev => prev.filter(e => e.id !== emp.id))
    showToast('success', 'Funcionário excluído')
    setConfirmDeleteEmp(null)
  }

  async function pickPhoto() {
    const path = await window.api.employees.pickPhoto()
    if (path) setEditing(p => ({ ...p, photo_path: path }))
  }

  function openPayModal(emp: Employee) {
    const opts = buildPeriodOptions(emp.payment_type)
    setPayDate(todayISO())
    setPayPeriod(opts[0]?.value ?? '')
    setPayReceipt(null)
    setPayModal(emp)
  }

  function payAmount(emp: Employee): number {
    return emp.payment_type === 'monthly' ? emp.monthly_salary : emp.monthly_salary / 2
  }

  async function handlePickReceipt() {
    const path = await window.api.salaryPayments.pickReceipt()
    if (path) setPayReceipt(path)
  }

  async function handleRegisterPayment(ev: React.FormEvent) {
    ev.preventDefault()
    if (!payModal) return
    setSaving(true)
    try {
      const amount = payAmount(payModal)
      const { id } = await window.api.salaryPayments.register({
        employee_id: payModal.id,
        amount,
        payment_date: payDate,
        reference_period: payPeriod,
        receipt_path: payReceipt,
      })
      // Atualização otimista
      setPayments(prev => [...prev, {
        id, employee_id: payModal.id, amount, payment_date: payDate,
        reference_period: payPeriod, movement_id: null,
        receipt_path: payReceipt, created_at: new Date().toISOString(),
      }])
      showToast('success', 'Pagamento registrado', `Saída de ${fmt(amount)} lançada no caixa.`)
      setPayModal(null)
    } finally {
      setSaving(false)
    }
  }

  function openHistory(emp: Employee) {
    setHistoryMonth(currentMonthKey())
    setHistoryEmp(emp)
  }

  function handleDeletePayment(p: SalaryPayment) {
    setConfirmDeletePayment(p)
  }

  async function confirmDeletePaymentAction() {
    if (!confirmDeletePayment) return
    await window.api.salaryPayments.delete(confirmDeletePayment.id)
    setPayments(prev => prev.filter(p => p.id !== confirmDeletePayment.id))
    showToast('success', 'Pagamento excluído')
    setConfirmDeletePayment(null)
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Funcionários</h2>
          <p>{employees.filter(e => e.is_active).length} funcionários ativos</p>
        </div>
        <button className="btn-primary" onClick={openNew}><AddIcon fontSize="small" /> Novo Funcionário</button>
      </div>

      <div className="filter-bar">
        {([['active','Ativos'],['inactive','Inativos'],['all','Todos']] as const).map(([v,l]) => (
          <button key={v} onClick={() => setFilterActive(v)} className={filterActive === v ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>{l}</button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">👤</div>
          <h3>Nenhum funcionário encontrado</h3>
          <p>Cadastre os funcionários da agência.</p>
          <button className="btn-primary" onClick={openNew}><AddIcon fontSize="small" /> Novo Funcionário</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {filtered.map(emp => {
            const empPayments = payments.filter(p => p.employee_id === emp.id)
            const now = new Date()
            const currentMonth = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`
            const thisMonthPayments = empPayments.filter(p => p.reference_period.startsWith(currentMonth))
            return (
              <div key={emp.id} className="card-elevated">
                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', marginBottom: 12 }}>
                  <div style={{
                    width: 52, height: 52, borderRadius: '50%', background: 'var(--primary-light)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden',
                  }}>
                    {emp.photo_path
                      ? <img src={`localfile://${emp.photo_path}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                      : <span style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary)' }}>{emp.name.charAt(0)}</span>
                    }
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)' }}>{emp.name}</p>
                      <span className={`badge ${emp.is_active ? 'badge-success' : 'badge-gray'}`}>{emp.is_active ? 'Ativo' : 'Inativo'}</span>
                    </div>
                    {emp.role && <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{emp.role}</p>}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', fontSize: 'var(--font-xs)', color: 'var(--text-secondary)', marginBottom: 14 }}>
                  <span>💰 {fmt(emp.monthly_salary)}/mês</span>
                  <span>📅 {emp.payment_type === 'monthly' ? `Mensal (dia ${emp.payment_day_1})` : `Quinzenal (dias ${emp.payment_day_1}/${emp.payment_day_2})`}</span>
                  {emp.whatsapp && <span>📱 {formatPhone(emp.whatsapp)}</span>}
                  <span>📆 Desde {new Date(emp.hired_at + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                </div>

                <div style={{ marginBottom: 12, borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  {thisMonthPayments.length > 0 ? (
                    <span style={{ fontSize: 'var(--font-xs)', color: 'var(--success)', fontWeight: 700 }}>✓ Pago este mês</span>
                  ) : (
                    <span style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>Sem pagamento este mês</span>
                  )}
                  <button className="btn-icon" onClick={() => openHistory(emp)} title="Ver histórico de pagamentos" style={{ color: 'var(--primary)' }}>
                    <HistoryIcon style={{ fontSize: 18 }} />
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  {emp.is_active && (
                    <button className="btn-success btn-sm" onClick={() => openPayModal(emp)}>
                      <PaymentsIcon fontSize="small" /> Registrar Pagamento
                    </button>
                  )}
                  <button className="btn-icon" onClick={() => openEdit(emp)}><EditIcon fontSize="small" /></button>
                  <button className="btn-icon" onClick={() => setConfirmDeleteEmp(emp)} style={{ color: 'var(--danger)' }}><DeleteIcon fontSize="small" /></button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {confirmDeleteEmp && (
        <ConfirmModal
          title="Excluir Funcionário"
          message={`Excluir "${confirmDeleteEmp.name}"? O histórico de pagamentos será mantido.`}
          confirmLabel="Excluir"
          onConfirm={() => handleDelete(confirmDeleteEmp)}
          onCancel={() => setConfirmDeleteEmp(null)}
        />
      )}

      {confirmDeletePayment && (
        <ConfirmModal
          title="Excluir Pagamento"
          message={`Excluir pagamento "${confirmDeletePayment.reference_period}" de ${fmt(confirmDeletePayment.amount)}? O lançamento do caixa também será removido.`}
          confirmLabel="Excluir"
          onConfirm={confirmDeletePaymentAction}
          onCancel={() => setConfirmDeletePayment(null)}
        />
      )}

      {(empClose.confirmingClose || payClose.confirmingClose) && (
        <ConfirmModal
          title="Descartar alterações?"
          message="Você fez alterações que não foram salvas. Tem certeza que deseja fechar?"
          confirmLabel="Descartar"
          onConfirm={empClose.confirmingClose ? empClose.doClose : payClose.doClose}
          onCancel={empClose.confirmingClose ? empClose.cancelClose : payClose.cancelClose}
        />
      )}

      {/* Salary History Modal */}
      {historyEmp && (() => {
        const histPayments = payments
          .filter(p => p.employee_id === historyEmp.id && (historyMonth === 'all' || p.reference_period.startsWith(historyMonth)))
          .sort((a, b) => b.payment_date.localeCompare(a.payment_date))
        const histTotal = histPayments.reduce((s, p) => s + p.amount, 0)
        return (
          <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setHistoryEmp(null) }} style={{ zIndex: 200 }}>
            <div className="modal-card" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
              <div className="modal-header" style={{ padding: '0 0 16px 0', marginBottom: 16 }}>
                <div>
                  <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 24, letterSpacing: 1 }}>Histórico de Pagamentos</h3>
                  <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{historyEmp.name}</p>
                </div>
                <button className="btn-icon" onClick={() => setHistoryEmp(null)}>×</button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <span className="filter-label">Mês:</span>
                <select className="select" style={{ width: 'auto' }} value={historyMonth} onChange={e => setHistoryMonth(e.target.value)}>
                  {buildMonthFilterOptions().map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  <option value="all">Todos</option>
                </select>
              </div>

              {histPayments.length === 0 ? (
                <div className="empty-state" style={{ padding: '32px 0' }}>
                  <div className="glyph">💸</div>
                  <p>Nenhum pagamento neste período.</p>
                </div>
              ) : (
                <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                    <colgroup>
                      <col style={{ width: 120 }} />
                      <col style={{ width: 130 }} />
                      <col />
                      <col style={{ width: 90 }} />
                    </colgroup>
                    <thead>
                      <tr style={{ background: 'var(--gray-50)', borderBottom: '1px solid var(--border)' }}>
                        {['Período', 'Data', 'Valor', ''].map(h => (
                          <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 'var(--font-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {histPayments.map((p, i) => (
                        <tr key={p.id} style={{ borderBottom: i < histPayments.length - 1 ? '1px solid var(--border)' : 'none' }}>
                          <td style={{ padding: '10px 14px', fontSize: 'var(--font-sm)', fontWeight: 600 }}>{p.reference_period}</td>
                          <td style={{ padding: '10px 14px', fontSize: 'var(--font-sm)', color: 'var(--text-muted)' }}>
                            {new Date(p.payment_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 'var(--font-sm)', fontWeight: 700, color: 'var(--danger)' }}>{fmt(p.amount)}</td>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                              {p.receipt_path && (
                                <button className="btn-icon" title="Ver comprovante" onClick={() => window.api.salaryPayments.openReceipt(p.receipt_path!)}>
                                  <OpenInNewIcon style={{ fontSize: 16 }} />
                                </button>
                              )}
                              <button className="btn-icon" style={{ color: 'var(--danger)' }} title="Excluir" onClick={() => handleDeletePayment(p)}>
                                <DeleteIcon style={{ fontSize: 16 }} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderTop: '1px solid var(--border)', background: 'var(--gray-50)' }}>
                    <span style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>
                      {histPayments.length} {histPayments.length === 1 ? 'pagamento' : 'pagamentos'}
                    </span>
                    <span style={{ fontSize: 'var(--font-sm)', fontWeight: 700 }}>Total: {fmt(histTotal)}</span>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                <button className="btn-primary" onClick={() => setHistoryEmp(null)}>Fechar</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Employee Modal */}
      {showModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) empClose.attemptClose() }}>
          <div className="modal" style={{ maxWidth: 520, width: '100%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editing.created_at ? 'Editar Funcionário' : 'Novo Funcionário'}</h3>
              <button className="btn-icon" onClick={empClose.attemptClose}>×</button>
            </div>
            <form onSubmit={handleSave}>
              <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 0 }}>
                {/* Photo */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
                  <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                    {editing.photo_path
                      ? <img src={`localfile://${editing.photo_path}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                      : <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--primary)' }}>{editing.name.charAt(0) || '?'}</span>
                    }
                  </div>
                  <button type="button" className="btn-secondary btn-sm" onClick={pickPhoto}>
                    <PhotoCameraIcon fontSize="small" /> {editing.photo_path ? 'Trocar foto' : 'Adicionar foto'}
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="field" style={{ gridColumn: 'span 2' }}>
                    <label className="field-label">Nome *</label>
                    <input className="input" value={editing.name} onChange={e => setEditing(p => ({ ...p, name: e.target.value }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Cargo</label>
                    <input className="input" value={editing.role ?? ''} onChange={e => setEditing(p => ({ ...p, role: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label className="field-label">WhatsApp</label>
                    <PhoneInput value={editing.whatsapp ?? ''} onChange={v => setEditing(p => ({ ...p, whatsapp: v }))} />
                  </div>
                  <div className="field" style={{ gridColumn: 'span 2' }}>
                    <label className="field-label">Tipo de Pagamento</label>
                    <div className="type-toggle" style={{ gridTemplateColumns: '1fr 1fr' }}>
                      <button type="button" className={`type-toggle-btn ${editing.payment_type === 'monthly' ? 'active-entrada' : ''}`} onClick={() => setEditing(p => ({ ...p, payment_type: 'monthly', payment_day_2: null }))}>Mensal</button>
                      <button type="button" className={`type-toggle-btn ${editing.payment_type === 'biweekly' ? 'active-saida' : ''}`} onClick={() => setEditing(p => ({ ...p, payment_type: 'biweekly', payment_day_2: 20 }))}>Quinzenal</button>
                    </div>
                  </div>
                  <div className="field">
                    <label className="field-label">Salário Mensal *</label>
                    <CurrencyInput value={editing.monthly_salary} onChange={v => setEditing(p => ({ ...p, monthly_salary: v }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">{editing.payment_type === 'monthly' ? 'Dia de Pagamento' : 'Dia 1ª Parcela'} *</label>
                    <input className="input" type="number" min="1" max="31" value={editing.payment_day_1} onChange={e => setEditing(p => ({ ...p, payment_day_1: parseInt(e.target.value) || 1 }))} required />
                  </div>
                  {editing.payment_type === 'biweekly' && (
                    <div className="field">
                      <label className="field-label">Dia 2ª Parcela *</label>
                      <input className="input" type="number" min="1" max="31" value={editing.payment_day_2 ?? 20} onChange={e => setEditing(p => ({ ...p, payment_day_2: parseInt(e.target.value) || 20 }))} required />
                    </div>
                  )}
                  <div className="field">
                    <label className="field-label">Data de Admissão *</label>
                    <input className="input" type="date" value={editing.hired_at} onChange={e => setEditing(p => ({ ...p, hired_at: e.target.value }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Status</label>
                    <select className="select" value={editing.is_active} onChange={e => setEditing(p => ({ ...p, is_active: Number(e.target.value) }))}>
                      <option value={1}>Ativo</option>
                      <option value={0}>Inativo</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={empClose.attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Modal */}
      {payModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) payClose.attemptClose() }}>
          <div className="modal-card" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 22, letterSpacing: 1, marginBottom: 6 }}>Registrar Pagamento</h3>
            <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 20 }}>
              {payModal.name} — {payModal.payment_type === 'monthly' ? 'Mensal' : 'Quinzenal'}
            </p>
            <form onSubmit={handleRegisterPayment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label className="field-label">Período de Referência</label>
                <select className="select" value={payPeriod} onChange={e => setPayPeriod(e.target.value)} required>
                  {buildPeriodOptions(payModal.payment_type).map(o => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label">Valor</label>
                <CurrencyInput value={payAmount(payModal)} onChange={() => {}} readOnly />
              </div>
              <div className="field">
                <label className="field-label">Data do Pagamento</label>
                <input className="input" type="date" value={payDate} onChange={e => setPayDate(e.target.value)} required />
              </div>
              <div className="field">
                <label className="field-label">Comprovante <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(Opcional — JPG, PNG ou PDF)</span></label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button type="button" className="btn-secondary btn-sm" onClick={handlePickReceipt}>
                    <AttachFileIcon fontSize="small" /> {payReceipt ? 'Trocar arquivo' : 'Anexar comprovante'}
                  </button>
                  {payReceipt && (
                    <span style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {payReceipt.split(/[\\/]/).pop()}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                <button type="button" className="btn-cancel" onClick={payClose.attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Registrar Pagamento'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
