import { useEffect, useState } from 'react'
import type { Client, AuditEntry } from '../types'
import type { ShowToast } from '../hooks/useToast'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import HistoryIcon from '@mui/icons-material/History'
import { PhoneInput, formatPhone } from '../components/PhoneInput'
import { CurrencyInput } from '../components/CurrencyInput'
import { ConfirmModal } from '../components/ConfirmModal'
import { useUnsavedClose } from '../hooks/useUnsavedClose'

interface Props { showToast: ShowToast }

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

function blank(): Client {
  return {
    id: crypto.randomUUID(),
    display_name: '',
    company_name: '',
    cnpj: '',
    contact_name: '',
    whatsapp: '',
    monthly_fee: 0,
    due_day: 10,
    service_start: new Date().toISOString().slice(0, 10),
    status: 'Ativo',
    photo_path: null,
    created_at: '',
  }
}

const STATUS_COLORS: Record<string, string> = {
  'Ativo': 'badge-success',
  'Inativo': 'badge-gray',
  'Suspenso': 'badge-warning',
}

export function ClientsPage({ showToast }: Props) {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<Client>(blank())
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState<'all' | Client['status']>('all')
  const [confirmDelete, setConfirmDelete] = useState<Client | null>(null)
  const [auditFor, setAuditFor] = useState<Client | null>(null)
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([])

  const { attemptClose, confirmingClose, doClose, cancelClose } = useUnsavedClose(showModal, editing, () => setShowModal(false))

  async function openAudit(c: Client) {
    setAuditFor(c)
    const entries = await window.api.clients.auditLog(c.id)
    setAuditEntries(entries)
  }

  const FIELD_LABELS: Record<string, string> = {
    display_name: 'Nome / Apelido', company_name: 'Razão Social', cnpj: 'CNPJ',
    contact_name: 'Contato', whatsapp: 'WhatsApp', monthly_fee: 'Mensalidade',
    due_day: 'Dia de vencimento', service_start: 'Início', status: 'Status',
  }

  async function load() {
    const data = await window.api.clients.all()
    setClients(data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const clientLabel = (c: Client) => c.display_name || c.company_name

  const filtered = clients.filter(c => {
    if (filterStatus !== 'all' && c.status !== filterStatus) return false
    if (search) {
      const q = search.toLowerCase()
      if (!clientLabel(c).toLowerCase().includes(q) &&
          !c.company_name.toLowerCase().includes(q) &&
          !c.contact_name.toLowerCase().includes(q)) return false
    }
    return true
  })

  function openNew() { setEditing(blank()); setShowModal(true) }
  function openEdit(c: Client) { setEditing({ ...c }); setShowModal(true) }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!editing.display_name?.trim() || !editing.contact_name.trim() || !editing.whatsapp.trim()) return
    setSaving(true)
    const isNew = !editing.created_at
    try {
      await window.api.clients.save(editing)
      // Atualização otimista: substitui/insere o cliente sem refetch
      setClients(prev => isNew
        ? [...prev, { ...editing, created_at: new Date().toISOString() }]
        : prev.map(c => c.id === editing.id ? editing : c)
      )
      showToast('success', isNew ? 'Cliente cadastrado' : 'Cliente atualizado')
      setShowModal(false)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(c: Client) {
    await window.api.clients.delete(c.id)
    setClients(prev => prev.filter(x => x.id !== c.id))
    showToast('success', 'Cliente excluído')
    setConfirmDelete(null)
  }

  async function pickPhoto() {
    const path = await window.api.clients.pickPhoto()
    if (path) setEditing(p => ({ ...p, photo_path: path }))
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Clientes</h2>
          <p>{clients.filter(c => c.status === 'Ativo').length} clientes ativos</p>
        </div>
        <button className="btn-primary" onClick={openNew}><AddIcon fontSize="small" /> Novo Cliente</button>
      </div>

      {/* Filters */}
      <div className="filter-bar">
        <input className="input" style={{ maxWidth: 280 }} placeholder="Buscar por nome ou empresa..." value={search} onChange={e => setSearch(e.target.value)} />
        <div style={{ display: 'flex', gap: 6 }}>
          {(['all', 'Ativo', 'Inativo', 'Suspenso'] as const).map(s => (
            <button key={s} onClick={() => setFilterStatus(s)}
              className={filterStatus === s ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
              {s === 'all' ? 'Todos' : s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="glyph">👥</div>
          <h3>Nenhum cliente encontrado</h3>
          <p>Cadastre o primeiro cliente da agência.</p>
          <button className="btn-primary" onClick={openNew}><AddIcon fontSize="small" /> Novo Cliente</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
          {filtered.map(client => (
            <div key={client.id} className="card-elevated" style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
              <div style={{
                width: 56, height: 56, borderRadius: 'var(--radius-md)', background: 'var(--primary-light)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                overflow: 'hidden',
              }}>
                {client.photo_path
                  ? <img src={`localfile://${client.photo_path}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                  : <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--primary)' }}>{clientLabel(client).charAt(0)}</span>
                }
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                  <div>
                    <p style={{ fontWeight: 700, fontSize: 'var(--font-sm)' }}>{clientLabel(client)}</p>
                    <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>{client.company_name !== clientLabel(client) ? client.company_name : client.contact_name}</p>
                  </div>
                  <span className={`badge ${STATUS_COLORS[client.status]}`}>{client.status}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 12px', fontSize: 'var(--font-xs)', color: 'var(--text-secondary)', marginBottom: 12 }}>
                  <span>📱 {formatPhone(client.whatsapp)}</span>
                  <span>💰 {fmt(client.monthly_fee)}/mês</span>
                  <span>📅 Vence dia {client.due_day}</span>
                  {client.cnpj && <span>🏢 {client.cnpj}</span>}
                </div>
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  <button className="btn-icon btn-sm" onClick={() => openAudit(client)} title="Histórico"><HistoryIcon fontSize="small" /></button>
                  <button className="btn-icon btn-sm" onClick={() => openEdit(client)} title="Editar"><EditIcon fontSize="small" /></button>
                  <button className="btn-icon btn-sm" onClick={() => setConfirmDelete(client)} style={{ color: 'var(--danger)' }} title="Excluir"><DeleteIcon fontSize="small" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDelete && (
        <ConfirmModal
          title="Excluir Cliente"
          message={`Excluir "${clientLabel(confirmDelete)}"? Todas as mensalidades vinculadas serão removidas.`}
          confirmLabel="Excluir"
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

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
          <div className="modal" style={{ maxWidth: 560, width: '100%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editing.created_at ? 'Editar Cliente' : 'Novo Cliente'}</h3>
              <button className="btn-icon" onClick={attemptClose}>×</button>
            </div>
            <form onSubmit={handleSave}>
              <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 0 }}>
                {/* Photo */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
                  <div style={{
                    width: 72, height: 72, borderRadius: 'var(--radius-md)', background: 'var(--primary-light)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0,
                  }}>
                    {editing.photo_path
                      ? <img src={`localfile://${editing.photo_path}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                      : <span style={{ fontSize: 28, fontWeight: 700, color: 'var(--primary)' }}>{(editing.display_name || editing.company_name).charAt(0) || '?'}</span>
                    }
                  </div>
                  <button type="button" className="btn-secondary btn-sm" onClick={pickPhoto}>
                    <PhotoCameraIcon fontSize="small" /> {editing.photo_path ? 'Trocar foto' : 'Adicionar foto'}
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="field" style={{ gridColumn: 'span 2' }}>
                    <label className="field-label">Nome / Apelido *</label>
                    <input className="input" value={editing.display_name ?? ''} onChange={e => setEditing(p => ({ ...p, display_name: e.target.value }))} placeholder="Ex: Restaurante do João" required />
                  </div>
                  <div className="field" style={{ gridColumn: 'span 2' }}>
                    <label className="field-label">Razão Social <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>(Opcional)</span></label>
                    <input className="input" value={editing.company_name} onChange={e => setEditing(p => ({ ...p, company_name: e.target.value }))} placeholder="Ex: Restaurante do João Ltda." />
                  </div>
                  <div className="field">
                    <label className="field-label">CNPJ</label>
                    <input className="input" value={editing.cnpj ?? ''} onChange={e => setEditing(p => ({ ...p, cnpj: e.target.value }))} placeholder="00.000.000/0000-00" />
                  </div>
                  <div className="field">
                    <label className="field-label">Nome do Contato *</label>
                    <input className="input" value={editing.contact_name} onChange={e => setEditing(p => ({ ...p, contact_name: e.target.value }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">WhatsApp *</label>
                    <PhoneInput value={editing.whatsapp} onChange={v => setEditing(p => ({ ...p, whatsapp: v }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Mensalidade *</label>
                    <CurrencyInput value={editing.monthly_fee} onChange={v => setEditing(p => ({ ...p, monthly_fee: v }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Dia de Vencimento *</label>
                    <input className="input" type="number" min="1" max="31" value={editing.due_day} onChange={e => setEditing(p => ({ ...p, due_day: parseInt(e.target.value) || 1 }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Início do Serviço *</label>
                    <input className="input" type="date" value={editing.service_start} onChange={e => setEditing(p => ({ ...p, service_start: e.target.value }))} required />
                  </div>
                  <div className="field">
                    <label className="field-label">Status</label>
                    <select className="select" value={editing.status} onChange={e => setEditing(p => ({ ...p, status: e.target.value as Client['status'] }))}>
                      <option>Ativo</option>
                      <option>Inativo</option>
                      <option>Suspenso</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Audit history modal */}
      {auditFor && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setAuditFor(null) }}>
          <div className="modal" style={{ maxWidth: 560, width: '100%', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Histórico — {clientLabel(auditFor)}</h3>
              <button className="btn-icon" onClick={() => setAuditFor(null)}>×</button>
            </div>
            <div style={{ padding: 24, overflow: 'auto', flex: 1 }}>
              {auditEntries.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-sm)', textAlign: 'center', padding: '20px 0' }}>Nenhuma alteração registrada.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {auditEntries.map(entry => {
                    const changes = entry.changes ? JSON.parse(entry.changes) : {}
                    const when = new Date(entry.created_at + 'Z').toLocaleString('pt-BR')
                    return (
                      <div key={entry.id} style={{ borderLeft: '3px solid var(--primary)', padding: '8px 12px', background: 'var(--gray-50)', borderRadius: 'var(--radius-md)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                          <span className={`badge ${entry.action === 'create' ? 'badge-success' : 'badge-primary'}`}>
                            {entry.action === 'create' ? 'Cadastro' : 'Alteração'}
                          </span>
                          <span style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>{when}</span>
                        </div>
                        {entry.action === 'update' ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {Object.entries(changes).map(([field, val]: [string, any]) => (
                              <div key={field} style={{ fontSize: 'var(--font-xs)' }}>
                                <strong>{FIELD_LABELS[field] ?? field}:</strong>{' '}
                                <span style={{ color: 'var(--text-muted)', textDecoration: 'line-through' }}>{val.from ?? '—'}</span>
                                {' → '}
                                <span style={{ color: 'var(--success)', fontWeight: 600 }}>{val.to ?? '—'}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>Cliente cadastrado</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
