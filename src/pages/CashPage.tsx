import { useEffect, useState, useMemo } from 'react'
import type { Movement, MovementBadge, ClientMonthlyCharge, SalaryPayment, Employee } from '../types'
import type { ShowToast } from '../hooks/useToast'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf'
import { CurrencyInput } from '../components/CurrencyInput'
import { ConfirmModal } from '../components/ConfirmModal'
import { useUnsavedClose } from '../hooks/useUnsavedClose'
import { todayISO } from '../utils/date'

interface Props { showToast: ShowToast }

const BADGE_COLORS: Record<string, string> = {
  'Mensalidade': 'badge-success',
  'Pedido Extra': 'badge-accent',
  'Pagamento Salarial': 'badge-danger',
  'Manual': 'badge-gray',
}

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

function esc(s: string): string {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
}

function fmtDateBR(iso: string): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR')
}

interface ClosingData {
  ym: string
  monthLabel: string
  saldoGeral: number
  monthMovs: Movement[]
  charges: ClientMonthlyCharge[]
  salaryPayments: SalaryPayment[]
  employees: Employee[]
}

// Monta o HTML do relatório de fechamento do mês (renderizado em PDF pelo main).
function buildClosingHtml(d: ClosingData): string {
  const entradas = d.monthMovs.filter(m => m.type === 'Entrada').reduce((s, m) => s + m.amount, 0)
  const saidas = d.monthMovs.filter(m => m.type === 'Saida').reduce((s, m) => s + m.amount, 0)
  const resultado = entradas - saidas

  const monthCharges = d.charges.filter(c => c.reference_month === d.ym)
  const recebidas = monthCharges.filter(c => c.paid_at)
  const pendentes = monthCharges.filter(c => !c.paid_at && !c.is_pro_bono)
  const recebidasTotal = recebidas.reduce((s, c) => s + c.amount, 0)
  const pendentesTotal = pendentes.reduce((s, c) => s + c.amount, 0)

  const empName = (id: string) => d.employees.find(e => e.id === id)?.name ?? '—'
  const salarios = d.salaryPayments
    .filter(p => p.reference_period.startsWith(d.ym))
    .sort((a, b) => b.payment_date.localeCompare(a.payment_date))
  const salariosTotal = salarios.reduce((s, p) => s + p.amount, 0)

  const movs = [...d.monthMovs].sort((a, b) => b.date.localeCompare(a.date))

  const summaryBox = (label: string, value: number, color: string) =>
    `<div class="box"><div class="box-label">${label}</div><div class="box-value" style="color:${color}">${fmt(value)}</div></div>`

  const gerado = new Date().toLocaleString('pt-BR')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1A1A1A; margin: 0; padding: 28px 32px; font-size: 12px; }
    h1 { font-size: 22px; margin: 0; letter-spacing: .5px; }
    h2 { font-size: 14px; margin: 26px 0 10px; padding-bottom: 6px; border-bottom: 2px solid #1A1A1A; }
    .sub { color: #777; font-size: 11px; margin-top: 4px; }
    .summary { display: flex; gap: 12px; margin-top: 18px; }
    .box { flex: 1; border: 1px solid #DDD5C8; border-radius: 8px; padding: 12px 14px; }
    .box-label { font-size: 10px; text-transform: uppercase; letter-spacing: .5px; color: #888; font-weight: 700; }
    .box-value { font-size: 16px; font-weight: 700; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; color: #888; padding: 6px 8px; border-bottom: 1px solid #DDD5C8; }
    td { padding: 6px 8px; border-bottom: 1px solid #EEE7DD; }
    .right { text-align: right; }
    .green { color: #2D7A4F; font-weight: 700; }
    .red { color: #B83232; font-weight: 700; }
    .muted { color: #888; }
    .tot { font-weight: 700; }
    tr { page-break-inside: avoid; }
  </style></head><body>
    <h1>Fechamento do Mês — ${esc(d.monthLabel)}</h1>
    <div class="sub">Coneact Food · gerado em ${esc(gerado)}</div>

    <h2>Resumo Financeiro</h2>
    <div class="summary">
      ${summaryBox('Saldo Geral (em caixa)', d.saldoGeral, d.saldoGeral >= 0 ? '#2D7A4F' : '#B83232')}
      ${summaryBox('Entradas do mês', entradas, '#2D7A4F')}
      ${summaryBox('Saídas do mês', saidas, '#B83232')}
      ${summaryBox('Resultado do mês', resultado, resultado >= 0 ? '#2D7A4F' : '#B83232')}
    </div>

    <h2>Mensalidades</h2>
    <table>
      <thead><tr><th>Situação</th><th class="right">Quantidade</th><th class="right">Valor</th></tr></thead>
      <tbody>
        <tr><td>Recebidas</td><td class="right">${recebidas.length}</td><td class="right green">${fmt(recebidasTotal)}</td></tr>
        <tr><td>Pendentes</td><td class="right">${pendentes.length}</td><td class="right red">${fmt(pendentesTotal)}</td></tr>
      </tbody>
    </table>

    <h2>Pagamentos Salariais</h2>
    ${salarios.length === 0 ? '<p class="muted">Nenhum pagamento salarial neste mês.</p>' : `<table>
      <thead><tr><th>Funcionário</th><th>Período</th><th>Data</th><th class="right">Valor</th></tr></thead>
      <tbody>
        ${salarios.map(p => `<tr><td>${esc(empName(p.employee_id))}</td><td>${esc(p.reference_period)}</td><td>${fmtDateBR(p.payment_date)}</td><td class="right red">${fmt(p.amount)}</td></tr>`).join('')}
        <tr><td colspan="3" class="right tot">Total</td><td class="right tot red">${fmt(salariosTotal)}</td></tr>
      </tbody>
    </table>`}

    <h2>Lançamentos do Mês (${movs.length})</h2>
    ${movs.length === 0 ? '<p class="muted">Nenhum lançamento neste mês.</p>' : `<table>
      <thead><tr><th>Data</th><th>Descrição</th><th>Origem</th><th class="right">Valor</th></tr></thead>
      <tbody>
        ${movs.map(m => `<tr><td>${fmtDateBR(m.date)}</td><td>${esc(m.description)}</td><td class="muted">${esc(m.badge ?? '')}</td><td class="right ${m.type === 'Entrada' ? 'green' : 'red'}">${m.type === 'Entrada' ? '+' : '–'} ${fmt(m.amount)}</td></tr>`).join('')}
      </tbody>
    </table>`}
  </body></html>`
}

function blank(): Partial<Movement> {
  return { description: '', amount: 0, type: 'Entrada', date: todayISO(), badge: 'Manual' }
}

export function CashPage({ showToast }: Props) {
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Partial<Movement>>(blank())
  const [saving, setSaving] = useState(false)

  const now = new Date()
  const [filterMonth, setFilterMonth] = useState(now.getMonth() + 1)
  const [filterYear, setFilterYear] = useState(now.getFullYear())
  const [filterType, setFilterType] = useState<'all' | 'Entrada' | 'Saida'>('all')
  const [filterBadge, setFilterBadge] = useState<'all' | MovementBadge>('all')
  const [confirmDelete, setConfirmDelete] = useState<Movement | null>(null)
  const [useDateRange, setUseDateRange] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [generatingPdf, setGeneratingPdf] = useState(false)
  const PAGE_SIZE = 50

  const { attemptClose, confirmingClose, doClose, cancelClose } = useUnsavedClose(showModal, editing, () => setShowModal(false))

  async function load() {
    const data = await window.api.movements.all()
    setMovements(data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => movements.filter(m => {
    if (useDateRange) {
      if (dateFrom && m.date < dateFrom) return false
      if (dateTo && m.date > dateTo) return false
    } else {
      // Comparação por string "YYYY-MM" — evita o bug de fuso (new Date de
      // "YYYY-MM-DD" vira meia-noite UTC e joga o dia 1 para o mês anterior).
      if (m.date.slice(0, 7) !== `${filterYear}-${String(filterMonth).padStart(2, '0')}`) return false
    }
    if (filterType !== 'all' && m.type !== filterType) return false
    if (filterBadge !== 'all' && m.badge !== filterBadge) return false
    return true
  }), [movements, filterMonth, filterYear, filterType, filterBadge, useDateRange, dateFrom, dateTo])

  const totalIn = filtered.filter(m => m.type === 'Entrada').reduce((s, m) => s + m.amount, 0)
  const totalOut = filtered.filter(m => m.type === 'Saida').reduce((s, m) => s + m.amount, 0)

  // Saldo GERAL — todos os tempos, independente do filtro (quanto há em caixa de verdade)
  const allTimeBalance = useMemo(() => {
    let bal = 0
    for (const m of movements) bal += m.type === 'Entrada' ? m.amount : -m.amount
    return bal
  }, [movements])

  // Reset page when filters change
  useEffect(() => { setPage(1) }, [filterMonth, filterYear, filterType, filterBadge, useDateRange, dateFrom, dateTo])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function openNew() { setEditing(blank()); setShowModal(true) }
  function openEdit(m: Movement) {
    if (m.source_type && m.source_type !== 'Manual') {
      showToast('warning', 'Não editável', 'Este lançamento foi gerado automaticamente.')
      return
    }
    setEditing({ ...m })
    setShowModal(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!editing.description?.trim() || !editing.amount || !editing.date) return
    setSaving(true)
    try {
      if (editing.id) {
        await window.api.movements.update(editing as Movement)
        setMovements(prev => prev.map(m => m.id === editing.id ? { ...m, ...editing } as Movement : m))
        showToast('success', 'Lançamento atualizado')
      } else {
        const payload = { ...editing, source_type: null, source_id: null, badge: 'Manual' as const } as Omit<Movement, 'id' | 'created_at'>
        const { id } = await window.api.movements.add(payload)
        const created: Movement = { ...payload, id, created_at: new Date().toISOString() } as Movement
        setMovements(prev => [created, ...prev])
        showToast('success', 'Lançamento registrado')
      }
      setShowModal(false)
    } finally {
      setSaving(false)
    }
  }

  function handleDelete(m: Movement) {
    if (m.source_type && m.source_type !== 'Manual') {
      showToast('warning', 'Não removível', 'Exclua o registro de origem para remover este lançamento.')
      return
    }
    setConfirmDelete(m)
  }

  async function confirmDeleteAction() {
    if (!confirmDelete) return
    await window.api.movements.delete(confirmDelete.id)
    setMovements(prev => prev.filter(m => m.id !== confirmDelete.id))
    showToast('success', 'Lançamento excluído')
    setConfirmDelete(null)
  }

  async function handleGenerateClosing() {
    // Mês de referência: o filtro selecionado (ou o mês atual no modo intervalo)
    const ym = useDateRange
      ? todayISO().slice(0, 7)
      : `${filterYear}-${String(filterMonth).padStart(2, '0')}`
    const [yy, mm] = ym.split('-')
    const monthLabel = `${MONTHS[Number(mm) - 1]}/${yy}`
    setGeneratingPdf(true)
    try {
      const [charges, salaryPayments, employees] = await Promise.all([
        window.api.charges.all(),
        window.api.salaryPayments.all(),
        window.api.employees.all(),
      ])
      const html = buildClosingHtml({
        ym, monthLabel, saldoGeral: allTimeBalance,
        monthMovs: movements.filter(m => m.date.slice(0, 7) === ym),
        charges, salaryPayments, employees,
      })
      const res = await window.api.pdf.generateClosing({ html, defaultFileName: `Fechamento-${ym}.pdf` })
      if (res.success) showToast('success', 'Fechamento gerado', 'PDF salvo e aberto.')
      else if (!res.canceled) showToast('error', 'Falha ao gerar PDF', res.error ?? 'Erro desconhecido')
    } catch (err) {
      showToast('error', 'Falha ao gerar PDF', String(err))
    } finally {
      setGeneratingPdf(false)
    }
  }

  const years = Array.from(new Set(movements.map(m => Number(m.date.slice(0, 4))))).sort((a, b) => b - a)
  if (!years.includes(filterYear)) years.unshift(filterYear)

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Caixa</h2>
          <p>Entradas e saídas financeiras da agência</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-secondary" onClick={handleGenerateClosing} disabled={generatingPdf}>
            <PictureAsPdfIcon fontSize="small" /> {generatingPdf ? 'Gerando...' : 'Fechar Mês (PDF)'}
          </button>
          <button className="btn-primary" onClick={openNew}><AddIcon fontSize="small" /> Novo Lançamento</button>
        </div>
      </div>

      {/* Summary */}
      <div className="kpi-grid kpi-grid-3" style={{ marginBottom: 16 }}>
        <div className="card-elevated">
          <p className="card-label">Saldo Geral</p>
          <p className="card-value" style={{ color: allTimeBalance >= 0 ? 'var(--success)' : 'var(--danger)' }}>{fmt(allTimeBalance)}</p>
          <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>em caixa · todos os tempos</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Entradas</p>
          <p className="card-value" style={{ color: 'var(--success)' }}>{fmt(totalIn)}</p>
          <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>do período</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Saídas</p>
          <p className="card-value" style={{ color: 'var(--danger)' }}>{fmt(totalOut)}</p>
          <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>do período</p>
        </div>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <button
          onClick={() => setUseDateRange(false)}
          className={!useDateRange ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
        >Mês</button>
        <button
          onClick={() => setUseDateRange(true)}
          className={useDateRange ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
        >Intervalo</button>

        {!useDateRange ? (
          <>
            <select className="select" style={{ width: 'auto' }} value={filterMonth} onChange={e => setFilterMonth(Number(e.target.value))}>
              {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
            <select className="select" style={{ width: 'auto' }} value={filterYear} onChange={e => setFilterYear(Number(e.target.value))}>
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </>
        ) : (
          <>
            <input type="date" className="input" style={{ width: 'auto' }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} placeholder="De" />
            <span style={{ color: 'var(--text-muted)' }}>até</span>
            <input type="date" className="input" style={{ width: 'auto' }} value={dateTo} onChange={e => setDateTo(e.target.value)} />
          </>
        )}

        <span className="filter-label" style={{ marginLeft: 8 }}>Tipo:</span>
        {(['all', 'Entrada', 'Saida'] as const).map(t => (
          <button key={t} onClick={() => setFilterType(t)}
            className={filterType === t ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
            {t === 'all' ? 'Todos' : t === 'Entrada' ? 'Entradas' : 'Saídas'}
          </button>
        ))}
        <span className="filter-label" style={{ marginLeft: 8 }}>Origem:</span>
        {(['all', 'Mensalidade', 'Pedido Extra', 'Pagamento Salarial', 'Manual'] as const).map(b => (
          <button key={b} onClick={() => setFilterBadge(b)}
            className={filterBadge === b ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
            {b === 'all' ? 'Todas' : b}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="card-elevated" style={{ padding: 0, overflow: 'hidden' }}>
        {filtered.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">💳</div>
            <h3>Sem lançamentos</h3>
            <p>Nenhum lançamento encontrado para o período selecionado.</p>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 110 }} />
              <col />
              <col style={{ width: 150 }} />
              <col style={{ width: 140 }} />
              <col style={{ width: 90 }} />
            </colgroup>
            <thead>
              <tr style={{ background: 'var(--gray-50)', borderBottom: '1px solid var(--border)' }}>
                {['Data', 'Descrição', 'Origem', 'Valor', ''].map(h => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: 'var(--font-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paged.map((m, i) => (
                <tr key={m.id} style={{ borderBottom: i < paged.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <td style={{ padding: '12px 16px', fontSize: 'var(--font-sm)', color: 'var(--text-muted)' }}>
                    {new Date(m.date + 'T00:00:00').toLocaleDateString('pt-BR')}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 'var(--font-sm)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={m.description}>
                    {m.description}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {m.badge && <span className={`badge ${BADGE_COLORS[m.badge] ?? 'badge-gray'}`}>{m.badge}</span>}
                  </td>
                  <td style={{ padding: '12px 16px', fontWeight: 700, fontSize: 'var(--font-sm)', color: m.type === 'Entrada' ? 'var(--success)' : 'var(--danger)' }}>
                    {m.type === 'Entrada' ? '+' : '–'} {fmt(m.amount)}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                      <button className="btn-icon" onClick={() => openEdit(m)} title="Editar"><EditIcon fontSize="small" /></button>
                      <button className="btn-icon" onClick={() => handleDelete(m)} title="Excluir" style={{ color: 'var(--danger)' }}><DeleteIcon fontSize="small" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {filtered.length > PAGE_SIZE && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} de {filtered.length}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn-secondary btn-sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Anterior</button>
              <span style={{ fontSize: 'var(--font-sm)', alignSelf: 'center', padding: '0 8px' }}>{page} / {totalPages}</span>
              <button className="btn-secondary btn-sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Próxima</button>
            </div>
          </div>
        )}
      </div>

      {confirmingClose && (
        <ConfirmModal
          title="Descartar alterações?"
          message="Você fez alterações que não foram salvas. Tem certeza que deseja fechar?"
          confirmLabel="Descartar"
          onConfirm={doClose}
          onCancel={cancelClose}
        />
      )}

      {/* Modal */}
      {showModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) attemptClose() }}>
          <div className="modal-card" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header" style={{ padding: '0 0 20px 0', border: 'none', marginBottom: 20 }}>
              <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 24, letterSpacing: 1 }}>
                {editing.id ? 'Editar Lançamento' : 'Novo Lançamento'}
              </h3>
              <button className="btn-icon" onClick={attemptClose}>×</button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="type-toggle">
                <button type="button" className={`type-toggle-btn ${editing.type === 'Entrada' ? 'active-entrada' : ''}`}
                  onClick={() => setEditing(p => ({ ...p, type: 'Entrada' }))}>↑ Entrada</button>
                <button type="button" className={`type-toggle-btn ${editing.type === 'Saida' ? 'active-saida' : ''}`}
                  onClick={() => setEditing(p => ({ ...p, type: 'Saida' }))}>↓ Saída</button>
              </div>
              <div className="field">
                <label className="field-label">Descrição <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({(editing.description ?? '').length}/250)</span></label>
                <input className="input" value={editing.description ?? ''} onChange={e => setEditing(p => ({ ...p, description: e.target.value.slice(0, 250) }))} placeholder="Descreva o lançamento" maxLength={250} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="field">
                  <label className="field-label">Valor</label>
                  <CurrencyInput value={editing.amount ?? 0} onChange={v => setEditing(p => ({ ...p, amount: v }))} required />
                </div>
                <div className="field">
                  <label className="field-label">Data</label>
                  <input className="input" type="date" value={editing.date ?? ''} onChange={e => setEditing(p => ({ ...p, date: e.target.value }))} required />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="button" className="btn-cancel" onClick={attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDelete && (
        <ConfirmModal
          title="Excluir Lançamento"
          message={`Excluir "${confirmDelete.description.length > 80 ? confirmDelete.description.slice(0, 80) + '...' : confirmDelete.description}"?`}
          confirmLabel="Excluir"
          onConfirm={confirmDeleteAction}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  )
}
