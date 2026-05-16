import { useEffect, useState, useMemo } from 'react'
import type { Client, ExtraServiceType, ExtraOrder, ExtraOrderPayment, OrderStatus } from '../types'
import type { ShowToast } from '../hooks/useToast'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import PaymentsIcon from '@mui/icons-material/Payments'
import { CurrencyInput } from '../components/CurrencyInput'
import { StatusSelect } from '../components/StatusSelect'
import { ConfirmModal } from '../components/ConfirmModal'
import { useUnsavedClose } from '../hooks/useUnsavedClose'

interface Props { showToast: ShowToast }

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

const STATUS_COLORS: Record<OrderStatus, string> = {
  'A fazer': 'badge-gray',
  'Em execução': 'badge-primary',
  'Homologação': 'badge-warning',
  'Em produção': 'badge-accent',
  'Entrega': 'badge-primary',
  'Concluído': 'badge-success',
  'Cancelado': 'badge-danger',
}

const ALL_STATUSES: OrderStatus[] = ['A fazer', 'Em execução', 'Homologação', 'Em produção', 'Entrega', 'Concluído', 'Cancelado']
const STATUS_OPTIONS = ALL_STATUSES.map(s => ({ value: s, label: s, className: STATUS_COLORS[s] }))

function blankOrder(clients: Client[], types: ExtraServiceType[]): ExtraOrder {
  return {
    id: crypto.randomUUID(),
    client_id: clients[0]?.id ?? '',
    service_type_id: types[0]?.id ?? '',
    quantity: 1,
    unit_price: types[0]?.unit_price ?? 0,
    total_value: types[0]?.unit_price ?? 0,
    paid_amount: 0,
    status: 'A fazer',
    notes: null,
    created_at: '',
    updated_at: '',
  }
}

function blankType(): ExtraServiceType {
  return { id: crypto.randomUUID(), name: '', unit_price: 0, is_active: 1, created_at: '' }
}

export function ExtraServicesPage({ showToast }: Props) {
  const [clients, setClients] = useState<Client[]>([])
  const [types, setTypes] = useState<ExtraServiceType[]>([])
  const [orders, setOrders] = useState<ExtraOrder[]>([])
  const [payments, setPayments] = useState<ExtraOrderPayment[]>([])
  const [loading, setLoading] = useState(true)

  const [showOrderModal, setShowOrderModal] = useState(false)
  const [editingOrder, setEditingOrder] = useState<ExtraOrder | null>(null)
  const [saving, setSaving] = useState(false)

  const [showPayModal, setShowPayModal] = useState<ExtraOrder | null>(null)
  const [payAmount, setPayAmount] = useState(0)
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0,10))

  const [showTypesModal, setShowTypesModal] = useState(false)
  const [editingType, setEditingType] = useState<ExtraServiceType | null>(null)

  const [filterStatus, setFilterStatus] = useState<'all' | OrderStatus>('all')
  const [filterClient, setFilterClient] = useState('')
  const [search, setSearch] = useState('')

  const [confirmDelete, setConfirmDelete] = useState<{ id: string; label: string } | null>(null)

  const orderClose = useUnsavedClose(showOrderModal, editingOrder, () => setShowOrderModal(false))
  const payClose = useUnsavedClose(!!showPayModal, { amount: payAmount, date: payDate }, () => setShowPayModal(null))
  const typeClose = useUnsavedClose(!!editingType, editingType, () => setEditingType(null))

  async function load() {
    const [c, t, { orders: o, payments: p }] = await Promise.all([
      window.api.clients.all(),
      window.api.serviceTypes.all(),
      window.api.orders.all(),
    ])
    setClients(c)
    setTypes(t)
    setOrders(o)
    setPayments(p)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = useMemo(() => orders.filter(o => {
    if (filterStatus !== 'all' && o.status !== filterStatus) return false
    if (filterClient && o.client_id !== filterClient) return false
    if (search) {
      const client = clients.find(c => c.id === o.client_id)
      const type = types.find(t => t.id === o.service_type_id)
      const q = search.toLowerCase()
      const cName = (client ? (client.display_name || client.company_name) : '').toLowerCase()
      if (!cName.includes(q) && !client?.company_name.toLowerCase().includes(q) && !type?.name.toLowerCase().includes(q)) return false
    }
    return true
  }), [orders, filterStatus, filterClient, search, clients, types])

  // Stats per service type for the catalog
  const typeStats = useMemo(() => {
    return types.map(t => {
      const typeOrders = orders.filter(o => o.service_type_id === t.id)
      const active = typeOrders.filter(o => !['Concluído', 'Cancelado'].includes(o.status))
      const totalRevenue = typeOrders.reduce((s, o) => s + o.paid_amount, 0)
      return { type: t, active: active.length, total: typeOrders.length, revenue: totalRevenue }
    })
  }, [types, orders])

  function openNewOrder() {
    setEditingOrder(blankOrder(clients, types))
    setShowOrderModal(true)
  }

  function openEditOrder(o: ExtraOrder) {
    setEditingOrder({ ...o })
    setShowOrderModal(true)
  }

  async function handleSaveOrder(e: React.FormEvent) {
    e.preventDefault()
    if (!editingOrder) return
    setSaving(true)
    const isNew = !editingOrder.created_at
    try {
      await window.api.orders.save(editingOrder)
      setOrders(prev => isNew
        ? [...prev, { ...editingOrder, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }]
        : prev.map(o => o.id === editingOrder.id ? editingOrder : o)
      )
      showToast('success', isNew ? 'Pedido criado' : 'Pedido atualizado')
      setShowOrderModal(false)
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteOrder(id: string) {
    await window.api.orders.delete(id)
    setOrders(prev => prev.filter(o => o.id !== id))
    setPayments(prev => prev.filter(p => p.order_id !== id))
    showToast('success', 'Pedido excluído')
    setConfirmDelete(null)
  }

  async function handleStatusChange(id: string, status: OrderStatus) {
    await window.api.orders.updateStatus(id, status)
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status } : o))
  }

  async function handleAddPayment(e: React.FormEvent) {
    e.preventDefault()
    if (!showPayModal || payAmount <= 0) return
    setSaving(true)
    try {
      const orderId = showPayModal.id
      const { paymentId, newPaid, newStatus, updatedAt } = await window.api.orders.addPayment(orderId, payAmount, payDate)
      // Otimista: insere payment, atualiza order
      setPayments(prev => [...prev, { id: paymentId, order_id: orderId, amount: payAmount, paid_at: payDate, created_at: new Date().toISOString() }])
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, paid_amount: newPaid, status: newStatus, updated_at: updatedAt } : o))
      showToast('success', 'Pagamento registrado')
      setShowPayModal(null)
      setPayAmount(0)
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveType(e: React.FormEvent) {
    e.preventDefault()
    if (!editingType) return
    const isNew = !editingType.created_at
    await window.api.serviceTypes.save(editingType)
    setTypes(prev => isNew
      ? [...prev, { ...editingType, created_at: new Date().toISOString() }]
      : prev.map(t => t.id === editingType.id ? editingType : t)
    )
    showToast('success', 'Tipo salvo')
    setEditingType(null)
  }

  async function handleDeleteType(id: string) {
    await window.api.serviceTypes.delete(id)
    setTypes(prev => prev.filter(t => t.id !== id))
    setConfirmDelete(null)
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Serviços Extras</h2>
          <p>{orders.filter(o => !['Concluído','Cancelado'].includes(o.status)).length} pedidos em andamento</p>
        </div>
        <button className="btn-primary" onClick={openNewOrder}><AddIcon fontSize="small" /> Novo Pedido</button>
      </div>

      {/* Service Catalog */}
      <div className="card-elevated" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700 }}>Catálogo de Serviços</h3>
            <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>Serviços oferecidos pela agência</p>
          </div>
          <button className="btn-secondary btn-sm" onClick={() => setShowTypesModal(true)}>
            <EditIcon fontSize="small" /> Gerenciar
          </button>
        </div>
        {types.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--text-muted)', fontSize: 'var(--font-sm)' }}>
            Nenhum serviço cadastrado.{' '}
            <button className="btn-secondary btn-sm" style={{ display: 'inline-flex' }} onClick={() => setShowTypesModal(true)}>
              Adicionar serviço
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
            {typeStats.map(({ type, active, total, revenue }) => (
              <button
                key={type.id}
                type="button"
                onClick={() => setFilterClient(filterClient === '' && filterStatus === 'all' ? '' : '')}
                style={{
                  background: filterStatus === 'all' ? 'var(--gray-50)' : 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                  padding: '14px 16px',
                  textAlign: 'left',
                  cursor: 'default',
                  transition: 'border-color 0.15s',
                }}
              >
                <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)', marginBottom: 4, color: 'var(--text-primary)' }}>{type.name}</p>
                <p style={{ fontSize: 'var(--font-xs)', color: 'var(--accent)', fontWeight: 600, marginBottom: 8 }}>{fmt(type.unit_price)}<span style={{ color: 'var(--text-muted)', fontWeight: 400 }}> / un.</span></p>
                <div style={{ display: 'flex', gap: 8, fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>
                  {active > 0 && <span className="badge badge-primary">{active} ativo{active !== 1 ? 's' : ''}</span>}
                  {total > 0 && <span style={{ color: 'var(--success)', fontWeight: 600 }}>{fmt(revenue)}</span>}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <input className="input" style={{ maxWidth: 220 }} placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="select" style={{ width: 'auto' }} value={filterClient} onChange={e => setFilterClient(e.target.value)}>
          <option value="">Todos os clientes</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.display_name || c.company_name}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <button onClick={() => setFilterStatus('all')} className={filterStatus === 'all' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>Todos</button>
          {ALL_STATUSES.map(s => (
            <button key={s} onClick={() => setFilterStatus(s)} className={filterStatus === s ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>{s}</button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">🎨</div>
          <h3>Nenhum pedido encontrado</h3>
          <p>Crie o primeiro pedido de serviço extra.</p>
          <button className="btn-primary" onClick={openNewOrder}><AddIcon fontSize="small" /> Novo Pedido</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
          {filtered.map(order => {
            const client = clients.find(c => c.id === order.client_id)
            const type = types.find(t => t.id === order.service_type_id)
            const orderPayments = payments.filter(p => p.order_id === order.id)
            const progress = order.total_value > 0 ? Math.min(100, (order.paid_amount / order.total_value) * 100) : 0
            const isDone = ['Concluído', 'Cancelado'].includes(order.status)

            return (
              <div key={order.id} className="card-elevated">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                  <div style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
                    <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)' }}>{client ? (client.display_name || client.company_name) : '—'}</p>
                    <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{type?.name ?? '—'} × {order.quantity}</p>
                  </div>
                  <StatusSelect
                    value={order.status}
                    options={STATUS_OPTIONS}
                    onChange={status => handleStatusChange(order.id, status)}
                    disabled={isDone}
                  />
                </div>

                {/* Progress bar */}
                <div style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginBottom: 6 }}>
                    <span>Pagamento: {fmt(order.paid_amount)} / {fmt(order.total_value)}</span>
                    <span>{progress.toFixed(0)}%</span>
                  </div>
                  <div className="progress-bar">
                    <div className="progress-bar-fill" style={{ width: `${progress}%`, background: progress >= 100 ? 'var(--success)' : 'var(--accent)' }} />
                  </div>
                </div>

                {order.notes && <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-secondary)', marginBottom: 12, fontStyle: 'italic' }}>{order.notes}</p>}

                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  {order.paid_amount < order.total_value && !isDone && (
                    <button className="btn-success btn-sm" onClick={() => {
                      setPayAmount(order.total_value - order.paid_amount)
                      setPayDate(new Date().toISOString().slice(0,10))
                      setShowPayModal(order)
                    }}><PaymentsIcon fontSize="small" /> Pagar</button>
                  )}
                  <button className="btn-icon" onClick={() => openEditOrder(order)}><EditIcon fontSize="small" /></button>
                  <button className="btn-icon" onClick={() => setConfirmDelete({ id: order.id, label: `pedido de ${client ? (client.display_name || client.company_name) : 'cliente'}` })} style={{ color: 'var(--danger)' }}><DeleteIcon fontSize="small" /></button>
                </div>

                {orderPayments.length > 0 && (
                  <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                    <p style={{ fontSize: 'var(--font-xs)', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>PAGAMENTOS</p>
                    {orderPayments.map(p => (
                      <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--font-xs)', color: 'var(--text-secondary)', marginBottom: 4 }}>
                        <span>{new Date(p.paid_at + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                        <span style={{ fontWeight: 600, color: 'var(--success)' }}>+{fmt(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Order Modal */}
      {showOrderModal && editingOrder && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) orderClose.attemptClose() }}>
          <div className="modal" style={{ maxWidth: 500, width: '100%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingOrder.created_at ? 'Editar Pedido' : 'Novo Pedido'}</h3>
              <button className="btn-icon" onClick={orderClose.attemptClose}>×</button>
            </div>
            <form onSubmit={handleSaveOrder}>
              <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 0 }}>
                <div className="field">
                  <label className="field-label">Cliente *</label>
                  <select className="select" value={editingOrder.client_id} onChange={e => setEditingOrder(p => ({ ...p!, client_id: e.target.value }))} required>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.display_name || c.company_name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">Tipo de Serviço *</label>
                  <select className="select" value={editingOrder.service_type_id} onChange={e => {
                    const t = types.find(t => t.id === e.target.value)
                    setEditingOrder(p => ({
                      ...p!,
                      service_type_id: e.target.value,
                      unit_price: t?.unit_price ?? 0,
                      total_value: (t?.unit_price ?? 0) * p!.quantity,
                    }))
                  }} required>
                    {types.filter(t => t.is_active).map(t => <option key={t.id} value={t.id}>{t.name} — {fmt(t.unit_price)}</option>)}
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="field">
                    <label className="field-label">Quantidade</label>
                    <input
                      className="input"
                      type="text"
                      inputMode="numeric"
                      value={editingOrder.quantity === 0 ? '' : String(editingOrder.quantity)}
                      onChange={e => {
                        const raw = e.target.value.replace(/\D/g, '')
                        const q = raw === '' ? 0 : parseInt(raw)
                        setEditingOrder(p => ({ ...p!, quantity: q, total_value: p!.unit_price * (q || 1) }))
                      }}
                      onBlur={e => {
                        if (!e.target.value || Number(e.target.value) < 1) setEditingOrder(p => ({ ...p!, quantity: 1, total_value: p!.unit_price }))
                      }}
                      required
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">Valor Total</label>
                    <input className="input" readOnly value={fmt(editingOrder.total_value)} style={{ background: 'var(--gray-50)', cursor: 'not-allowed' }} />
                  </div>
                </div>
                {editingOrder.created_at && (
                  <div className="field">
                    <label className="field-label">Status</label>
                    <select className="select" value={editingOrder.status} onChange={e => setEditingOrder(p => ({ ...p!, status: e.target.value as OrderStatus }))}>
                      {ALL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label className="field-label">Observações <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(Opcional)</span></label>
                  <textarea className="input" style={{ resize: 'vertical', minHeight: 80 }}
                    value={editingOrder.notes ?? ''} onChange={e => setEditingOrder(p => ({ ...p!, notes: e.target.value || null }))} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={orderClose.attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPayModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) payClose.attemptClose() }}>
          <div className="modal-card" style={{ maxWidth: 400 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 22, letterSpacing: 1, marginBottom: 20 }}>Registrar Pagamento</h3>
            <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 16 }}>
              Pendente: <strong style={{ color: 'var(--danger)' }}>{fmt(showPayModal.total_value - showPayModal.paid_amount)}</strong>
            </p>
            <form onSubmit={handleAddPayment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label className="field-label">Valor</label>
                <CurrencyInput value={payAmount} onChange={setPayAmount} required />
              </div>
              <div className="field">
                <label className="field-label">Data</label>
                <input className="input" type="date" value={payDate} onChange={e => setPayDate(e.target.value)} required />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="btn-cancel" onClick={payClose.attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Registrar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Service Types Modal */}
      {showTypesModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setShowTypesModal(false) }}>
          <div className="modal" style={{ maxWidth: 480, width: '100%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Tipos de Serviço</h3>
              <button className="btn-icon" onClick={() => setShowTypesModal(false)}>×</button>
            </div>
            <div style={{ padding: 24 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
                {types.length === 0 && <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-sm)', textAlign: 'center' }}>Nenhum tipo cadastrado.</p>}
                {types.map(t => (
                  <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--gray-50)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 600, fontSize: 'var(--font-sm)' }}>{t.name}</p>
                      <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>{fmt(t.unit_price)} / unidade</p>
                    </div>
                    <button className="btn-icon" onClick={() => setEditingType({ ...t })}><EditIcon fontSize="small" /></button>
                    <button className="btn-icon" onClick={() => setConfirmDelete({ id: `type:${t.id}`, label: `o serviço "${t.name}"` })} style={{ color: 'var(--danger)' }}><DeleteIcon fontSize="small" /></button>
                  </div>
                ))}
              </div>

              {editingType ? (
                <form onSubmit={handleSaveType} style={{ background: 'var(--primary-light)', borderRadius: 'var(--radius-md)', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)', marginBottom: 4 }}>{editingType.created_at ? 'Editar tipo' : 'Novo tipo'}</p>
                  <input className="input" value={editingType.name} onChange={e => setEditingType(p => ({ ...p!, name: e.target.value }))} placeholder="Nome do serviço" required />
                  <CurrencyInput value={editingType.unit_price} onChange={v => setEditingType(p => ({ ...p!, unit_price: v }))} required />
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-cancel btn-sm" onClick={typeClose.attemptClose}>Cancelar</button>
                    <button type="submit" className="btn-primary btn-sm">Salvar</button>
                  </div>
                </form>
              ) : (
                <button className="btn-primary" style={{ width: '100%' }} onClick={() => setEditingType(blankType())}>
                  <AddIcon fontSize="small" /> Novo Tipo de Serviço
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <ConfirmModal
          title="Confirmar Exclusão"
          message={`Tem certeza que deseja excluir ${confirmDelete.label}? Esta ação não pode ser desfeita.`}
          confirmLabel="Excluir"
          onConfirm={() => {
            if (confirmDelete.id.startsWith('type:')) handleDeleteType(confirmDelete.id.replace('type:', ''))
            else handleDeleteOrder(confirmDelete.id)
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {(orderClose.confirmingClose || payClose.confirmingClose || typeClose.confirmingClose) && (
        <ConfirmModal
          title="Descartar alterações?"
          message="Você fez alterações que não foram salvas. Tem certeza que deseja fechar?"
          confirmLabel="Descartar"
          onConfirm={
            orderClose.confirmingClose ? orderClose.doClose :
            payClose.confirmingClose ? payClose.doClose :
            typeClose.doClose
          }
          onCancel={
            orderClose.confirmingClose ? orderClose.cancelClose :
            payClose.confirmingClose ? payClose.cancelClose :
            typeClose.cancelClose
          }
        />
      )}
    </div>
  )
}
