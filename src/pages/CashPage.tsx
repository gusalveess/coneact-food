import { useEffect, useState, useMemo } from 'react'
import type { Movement, MovementBadge } from '../types'
import type { ShowToast } from '../hooks/useToast'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import { CurrencyInput } from '../components/CurrencyInput'
import { ConfirmModal } from '../components/ConfirmModal'
import { useUnsavedClose } from '../hooks/useUnsavedClose'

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

function blank(): Partial<Movement> {
  return { description: '', amount: 0, type: 'Entrada', date: new Date().toISOString().slice(0, 10), badge: 'Manual' }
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
      const d = new Date(m.date)
      if (d.getMonth() + 1 !== filterMonth || d.getFullYear() !== filterYear) return false
    }
    if (filterType !== 'all' && m.type !== filterType) return false
    if (filterBadge !== 'all' && m.badge !== filterBadge) return false
    return true
  }), [movements, filterMonth, filterYear, filterType, filterBadge, useDateRange, dateFrom, dateTo])

  const totalIn = filtered.filter(m => m.type === 'Entrada').reduce((s, m) => s + m.amount, 0)
  const totalOut = filtered.filter(m => m.type === 'Saida').reduce((s, m) => s + m.amount, 0)
  const balance = totalIn - totalOut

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

  const years = Array.from(new Set(movements.map(m => new Date(m.date).getFullYear()))).sort((a, b) => b - a)
  if (!years.includes(filterYear)) years.unshift(filterYear)

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Caixa</h2>
          <p>Entradas e saídas financeiras da agência</p>
        </div>
        <button className="btn-primary" onClick={openNew}><AddIcon fontSize="small" /> Novo Lançamento</button>
      </div>

      {/* Summary */}
      <div className="kpi-grid kpi-grid-3" style={{ marginBottom: 16 }}>
        <div className="card-elevated">
          <p className="card-label">Entradas</p>
          <p className="card-value" style={{ color: 'var(--success)' }}>{fmt(totalIn)}</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Saídas</p>
          <p className="card-value" style={{ color: 'var(--danger)' }}>{fmt(totalOut)}</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Saldo</p>
          <p className="card-value" style={{ color: balance >= 0 ? 'var(--success)' : 'var(--danger)' }}>{fmt(balance)}</p>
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
