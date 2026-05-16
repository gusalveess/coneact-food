import { useEffect, useState, useMemo } from 'react'
import type { Client, ClientMonthlyCharge } from '../types'
import type { ShowToast } from '../hooks/useToast'
import AddIcon from '@mui/icons-material/Add'
import SendIcon from '@mui/icons-material/Send'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import DeleteIcon from '@mui/icons-material/Delete'
import { ConfirmModal } from '../components/ConfirmModal'
import { useUnsavedClose } from '../hooks/useUnsavedClose'

interface Props { showToast: ShowToast }

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

export function MonthliesPage({ showToast }: Props) {
  const [clients, setClients] = useState<Client[]>([])
  const [charges, setCharges] = useState<ClientMonthlyCharge[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedClient, setExpandedClient] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<ClientMonthlyCharge | null>(null)
  const [confirmProBono, setConfirmProBono] = useState<ClientMonthlyCharge | null>(null)

  // Pay modal
  const [payModal, setPayModal] = useState<{ charge: ClientMonthlyCharge; client: Client } | null>(null)
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10))
  const [paying, setPaying] = useState(false)

  // Generate modal
  const [genModal, setGenModal] = useState(false)
  const [genMonth, setGenMonth] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [genSingle, setGenSingle] = useState<Client | null>(null)
  const [generating, setGenerating] = useState(false)

  const payClose = useUnsavedClose(!!payModal, payDate, () => setPayModal(null))
  const genClose = useUnsavedClose(genModal, { genMonth, genSingle: genSingle?.id }, () => { setGenModal(false); setGenSingle(null) })

  const now = new Date()
  const [filterMonth, setFilterMonth] = useState(now.getMonth() + 1)
  const [filterYear, setFilterYear] = useState(now.getFullYear())
  const [filterStatus, setFilterStatus] = useState<'all' | 'paid' | 'pending' | 'overdue' | 'pro_bono'>('all')

  async function load() {
    const [c, ch] = await Promise.all([window.api.clients.all(), window.api.charges.all()])
    setClients(c)
    setCharges(ch)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const referenceMonth = `${filterYear}-${String(filterMonth).padStart(2, '0')}`
  const today = new Date().toISOString().slice(0, 10)

  const monthCharges = useMemo(() =>
    charges.filter(ch => ch.reference_month === referenceMonth),
    [charges, referenceMonth]
  )

  const activeClients = clients.filter(c => c.status === 'Ativo')
  const clientsWithCharges = activeClients.map(client => {
    const charge = monthCharges.find(ch => ch.client_id === client.id)
    return { client, charge }
  })

  const filtered = clientsWithCharges.filter(({ charge }) => {
    if (filterStatus === 'all') return true
    if (filterStatus === 'paid') return !!charge?.paid_at
    if (filterStatus === 'pro_bono') return !!charge?.is_pro_bono
    if (filterStatus === 'pending') return charge && !charge.paid_at && !charge.is_pro_bono && charge.due_date >= today
    if (filterStatus === 'overdue') return charge && !charge.paid_at && !charge.is_pro_bono && charge.due_date < today
    return true
  })

  const totalPaid = monthCharges.filter(c => !!c.paid_at).reduce((s, c) => s + c.amount, 0)
  const totalPending = monthCharges.filter(c => !c.paid_at && !c.is_pro_bono).reduce((s, c) => s + c.amount, 0)

  async function handleGenerateBulk() {
    setGenerating(true)
    try {
      if (genSingle) {
        const result = await window.api.charges.generate(genSingle.id, genMonth)
        if (!result.success) { showToast('error', 'Erro', result.error); return }
        showToast('success', 'Cobrança gerada', `${genSingle.display_name || genSingle.company_name} — ${genMonth}`)
      } else {
        const result = await window.api.charges.generateBulk(genMonth)
        showToast('success', 'Cobranças geradas', `${result.created} criadas, ${result.skipped} já existiam.`)
      }
      setGenModal(false)
      setGenSingle(null)
      await load()
    } finally {
      setGenerating(false)
    }
  }

  async function handlePay() {
    if (!payModal) return
    setPaying(true)
    try {
      await window.api.charges.pay(payModal.charge.id, payDate)
      setCharges(prev => prev.map(c => c.id === payModal.charge.id ? { ...c, paid_at: payDate } : c))
      showToast('success', 'Pagamento registrado')
      setPayModal(null)
    } finally {
      setPaying(false)
    }
  }

  async function handleProBono(charge: ClientMonthlyCharge) {
    if (charge.is_pro_bono) {
      await window.api.charges.unproBono(charge.id)
      setCharges(prev => prev.map(c => c.id === charge.id ? { ...c, is_pro_bono: 0 } : c))
      showToast('info', 'Pro bono removido')
    } else {
      setConfirmProBono(charge)
    }
  }

  async function confirmProBonoAction() {
    if (!confirmProBono) return
    await window.api.charges.proBono(confirmProBono.id)
    setCharges(prev => prev.map(c => c.id === confirmProBono.id ? { ...c, is_pro_bono: 1 } : c))
    showToast('success', 'Marcado como pro bono')
    setConfirmProBono(null)
  }

  async function handleSendWhatsApp(charge: ClientMonthlyCharge) {
    const result = await window.api.whatsapp.sendManual(charge.id)
    if (result.success) showToast('success', 'Mensagem enviada via WhatsApp')
    else showToast('error', 'Erro ao enviar', result.error)
  }

  async function handleDelete(charge: ClientMonthlyCharge) {
    setConfirmDelete(charge)
  }

  async function confirmDeleteAction() {
    if (!confirmDelete) return
    await window.api.charges.delete(confirmDelete.id)
    setCharges(prev => prev.filter(c => c.id !== confirmDelete.id))
    showToast('success', 'Cobrança excluída')
    setConfirmDelete(null)
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Mensalidades</h2>
          <p>{MONTHS[filterMonth - 1]} {filterYear} — {monthCharges.length} cobranças geradas</p>
        </div>
        <button className="btn-primary" onClick={() => { setGenSingle(null); setGenModal(true) }}>
          <AddIcon fontSize="small" /> Gerar Cobranças
        </button>
      </div>

      {/* Summary */}
      <div className="kpi-grid kpi-grid-3" style={{ marginBottom: 16 }}>
        <div className="card-elevated">
          <p className="card-label">Recebido</p>
          <p className="card-value" style={{ color: 'var(--success)' }}>{fmt(totalPaid)}</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Pendente</p>
          <p className="card-value" style={{ color: 'var(--warning)' }}>{fmt(totalPending)}</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Pro Bono</p>
          <p className="card-value" style={{ color: 'var(--text-muted)' }}>{monthCharges.filter(c => c.is_pro_bono).length}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <span className="filter-label">Mês:</span>
        <select className="select" style={{ width: 'auto' }} value={filterMonth} onChange={e => setFilterMonth(Number(e.target.value))}>
          {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
        </select>
        <select className="select" style={{ width: 'auto' }} value={filterYear} onChange={e => setFilterYear(Number(e.target.value))}>
          {[filterYear - 1, filterYear, filterYear + 1].map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 6, marginLeft: 8 }}>
          {([['all', 'Todos'], ['paid', 'Pagos'], ['pending', 'Pendentes'], ['overdue', 'Atrasados'], ['pro_bono', 'Pro Bono']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setFilterStatus(v)}
              className={filterStatus === v ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>{l}</button>
          ))}
        </div>
      </div>

      {/* Client list */}
      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">📅</div>
          <h3>Sem cobranças neste mês</h3>
          <p>Gere as cobranças para o mês selecionado.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map(({ client, charge }) => {
            const isExpanded = expandedClient === client.id
            const status = !charge ? 'none'
              : charge.is_pro_bono ? 'pro_bono'
                : charge.paid_at ? 'paid'
                  : charge.due_date < today ? 'overdue'
                    : 'pending'

            const statusColor = {
              none: 'var(--text-muted)', paid: 'var(--success)',
              overdue: 'var(--danger)', pending: 'var(--warning)', pro_bono: 'var(--text-muted)',
            }[status]

            const statusLabel = {
              none: 'Sem cobrança', paid: 'Pago', overdue: 'Atrasado', pending: 'Pendente', pro_bono: 'Pro Bono',
            }[status]

            return (
              <div key={client.id} className="card-elevated" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', padding: '16px 20px', gap: 16, cursor: 'pointer' }}
                  onClick={() => setExpandedClient(isExpanded ? null : client.id)}>
                  <div style={{
                    width: 42, height: 42, borderRadius: 'var(--radius-md)', background: 'var(--primary-light)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>
                    {client.photo_path
                      ? <img src={`localfile://${client.photo_path}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                      : <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{(client.display_name || client.company_name).charAt(0)}</span>
                    }
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)' }}>{client.display_name || client.company_name}</p>
                    <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>{client.contact_name}</p>
                  </div>
                  <div style={{ textAlign: 'right', marginRight: 8 }}>
                    <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)' }}>{fmt(charge?.amount ?? client.monthly_fee)}</p>
                    {charge && <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>Vence {new Date(charge.due_date + 'T00:00:00').toLocaleDateString('pt-BR')}</p>}
                  </div>
                  <span className={`badge ${status === 'paid' ? 'badge-success' : status === 'overdue' ? 'badge-danger' : status === 'pending' ? 'badge-warning' : 'badge-gray'}`}
                    style={{ color: statusColor }}>
                    {statusLabel}
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 18 }}>{isExpanded ? '▲' : '▼'}</span>
                </div>

                {isExpanded && (
                  <div style={{ borderTop: '1px solid var(--border)', padding: '16px 20px', background: 'var(--gray-50)' }}>
                    {!charge ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-muted)', flex: 1 }}>Nenhuma cobrança gerada para este mês.</p>
                        <button className="btn-primary btn-sm" onClick={async () => {
                          const r = await window.api.charges.generate(client.id, referenceMonth)
                          if (r.success) { showToast('success', 'Cobrança gerada'); await load() }
                          else showToast('error', 'Erro', r.error)
                        }}>Gerar cobrança</button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        {!charge.paid_at && !charge.is_pro_bono && (
                          <>
                            <button className="btn-success btn-sm" onClick={() => {
                              setPayDate(new Date().toISOString().slice(0, 10))
                              setPayModal({ charge, client })
                            }}>
                              <CheckCircleIcon fontSize="small" /> Registrar Pagamento
                            </button>
                            <button className="btn-secondary btn-sm" onClick={() => handleSendWhatsApp(charge)}>
                              <SendIcon fontSize="small" /> Cobrar via WhatsApp
                            </button>
                          </>
                        )}
                        <button className="btn-secondary btn-sm" onClick={() => handleProBono(charge)}>
                          {charge.is_pro_bono ? '↩ Remover Pro Bono' : '🎁 Pro Bono'}
                        </button>
                        {charge.paid_at && (
                          <p style={{ fontSize: 'var(--font-xs)', color: 'var(--success)', fontWeight: 600 }}>
                            ✓ Pago em {new Date(charge.paid_at + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </p>
                        )}
                        <button className="btn-icon" onClick={() => handleDelete(charge)} style={{ color: 'var(--danger)', marginLeft: 'auto' }}>
                          <DeleteIcon fontSize="small" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Pay Modal */}
      {payModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) payClose.attemptClose() }}>
          <div className="modal-card" style={{ maxWidth: 400 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 22, letterSpacing: 1, marginBottom: 20 }}>Registrar Pagamento</h3>
            <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 16 }}>
              <strong>{payModal.client.display_name || payModal.client.company_name}</strong> — Mensalidade {payModal.charge.reference_month}
            </p>
            <div className="field">
              <label className="field-label">Valor</label>
              <p style={{ fontSize: 'var(--font-xl)', fontWeight: 700, color: 'var(--success)' }}>
                {fmt(payModal.charge.amount)}
              </p>
            </div>
            <div className="field">
              <label className="field-label">Data do Pagamento</label>
              <input className="input" type="date" value={payDate} onChange={e => setPayDate(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn-cancel" onClick={payClose.attemptClose}>Cancelar</button>
              <button className="btn-success" onClick={handlePay} disabled={paying}>
                {paying ? 'Salvando...' : 'Confirmar Pagamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete */}
      {confirmDelete && (
        <ConfirmModal
          title="Excluir Cobrança"
          message="Excluir esta cobrança? O movimento de caixa vinculado também será removido."
          confirmLabel="Excluir"
          onConfirm={confirmDeleteAction}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {/* Confirm Pro Bono */}
      {confirmProBono && (
        <ConfirmModal
          title="Marcar como Pro Bono"
          message="O mês ficará isento e não lançará entrada no caixa. Confirmar?"
          confirmLabel="Confirmar"
          danger={false}
          onConfirm={confirmProBonoAction}
          onCancel={() => setConfirmProBono(null)}
        />
      )}

      {(payClose.confirmingClose || genClose.confirmingClose) && (
        <ConfirmModal
          title="Descartar alterações?"
          message="Você fez alterações que não foram salvas. Tem certeza que deseja fechar?"
          confirmLabel="Descartar"
          onConfirm={payClose.confirmingClose ? payClose.doClose : genClose.doClose}
          onCancel={payClose.confirmingClose ? payClose.cancelClose : genClose.cancelClose}
        />
      )}

      {/* Generate Modal */}
      {genModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) genClose.attemptClose() }}>
          <div className="modal-card" style={{ maxWidth: 400 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 22, letterSpacing: 1, marginBottom: 20 }}>Gerar Cobranças</h3>
            <div className="field">
              <label className="field-label">Mês de Referência</label>
              <input className="input" type="month" value={genMonth} onChange={e => setGenMonth(e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label">Cliente (deixe em branco para gerar para todos)</label>
              <select className="select" value={genSingle?.id ?? ''} onChange={e => {
                const c = clients.find(c => c.id === e.target.value)
                setGenSingle(c ?? null)
              }}>
                <option value="">Todos os clientes ativos</option>
                {clients.filter(c => c.status === 'Ativo').map(c => (
                  <option key={c.id} value={c.id}>{c.display_name || c.company_name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn-cancel" onClick={genClose.attemptClose}>Cancelar</button>
              <button className="btn-primary" onClick={handleGenerateBulk} disabled={generating}>
                {generating ? 'Gerando...' : 'Gerar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
