import { useEffect, useState } from 'react'
import type { UserRecord, UserPermissions, LoggedUser } from '../types'
import type { ShowToast } from '../hooks/useToast'
import AddIcon from '@mui/icons-material/Add'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import LockResetIcon from '@mui/icons-material/LockReset'
import BackupIcon from '@mui/icons-material/Backup'
import SystemUpdateIcon from '@mui/icons-material/SystemUpdate'
import { PhoneInput, formatPhone } from '../components/PhoneInput'
import { ConfirmModal } from '../components/ConfirmModal'
import { PasswordInput } from '../components/PasswordInput'
import { useUnsavedClose } from '../hooks/useUnsavedClose'

interface Props {
  showToast: ShowToast
  currentUser: LoggedUser
  onUserUpdate: (u: LoggedUser) => void
}

const MODULES: { key: keyof UserPermissions; label: string }[] = [
  { key: 'dashboard',      label: 'Dashboard' },
  { key: 'cash',           label: 'Caixa' },
  { key: 'financial',      label: 'Financeiro' },
  { key: 'clients',        label: 'Clientes' },
  { key: 'monthlies',      label: 'Mensalidades' },
  { key: 'extra_services', label: 'Serviços Extras' },
  { key: 'employees',      label: 'Funcionários' },
  { key: 'whatsapp',       label: 'WhatsApp' },
  { key: 'users',          label: 'Usuários/Config.' },
]

function blankUser(): Partial<UserRecord> & { id: string; temp_password: string } {
  return { id: crypto.randomUUID(), name: '', username: '', whatsapp: '', is_active: 1, is_superadmin: 0, temp_password: 'Coneact@2025' }
}

export function UsersPage({ showToast, currentUser }: Props) {
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingUser, setEditingUser] = useState<ReturnType<typeof blankUser> | null>(null)
  const [editingPerms, setEditingPerms] = useState<UserPermissions>({})
  const [saving, setSaving] = useState(false)
  const [permTab, setPermTab] = useState<'info' | 'perms'>('info')

  // Reset password modal
  const [resetModal, setResetModal] = useState<UserRecord | null>(null)
  const [resetPwd, setResetPwd] = useState('Coneact@2025')
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserRecord | null>(null)

  const userClose = useUnsavedClose(showModal, { user: editingUser, perms: editingPerms }, () => setShowModal(false))
  const resetClose = useUnsavedClose(!!resetModal, resetPwd, () => setResetModal(null))

  // App settings
  const [lastBackup, setLastBackup] = useState<string | null>(null)
  const [version, setVersion] = useState('')
  const [checkingUpdate, setCheckingUpdate] = useState(false)

  async function load() {
    const [u, lb, v] = await Promise.all([
      window.api.users.all(),
      window.api.app.lastAutoBackup(),
      window.api.updates.version(),
    ])
    setUsers(u)
    setLastBackup(lb)
    setVersion(v)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function openEdit(u: UserRecord) {
    const perms = await window.api.users.permissions.get(u.id)
    setEditingUser({ ...u, temp_password: '' } as ReturnType<typeof blankUser>)
    setEditingPerms(perms)
    setPermTab('info')
    setShowModal(true)
  }

  function openNew() {
    setEditingUser(blankUser())
    setEditingPerms({})
    setPermTab('info')
    setShowModal(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!editingUser) return
    setSaving(true)
    const isNew = !(editingUser as UserRecord).created_at
    try {
      await window.api.users.save(editingUser as UserRecord & { temp_password: string })
      if (isNew) {
        await window.api.users.permissions.save(editingUser.id, editingPerms)
      } else if (editingUser.is_superadmin === 0) {
        await window.api.users.permissions.save(editingUser.id, editingPerms)
      }
      // Otimista: insere/atualiza no estado local
      const saved = { ...editingUser, created_at: (editingUser as UserRecord).created_at ?? new Date().toISOString() } as UserRecord
      setUsers(prev => isNew ? [...prev, saved] : prev.map(u => u.id === saved.id ? saved : u))
      showToast('success', 'Usuário salvo')
      setShowModal(false)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(u: UserRecord) {
    if (u.id === currentUser.id) { showToast('error', 'Não é possível excluir o próprio usuário'); return }
    await window.api.users.delete(u.id)
    setUsers(prev => prev.filter(x => x.id !== u.id))
    showToast('success', 'Usuário excluído')
    setConfirmDeleteUser(null)
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault()
    if (!resetModal || !resetPwd.trim()) return
    await window.api.users.resetPassword(resetModal.id, resetPwd.trim())
    showToast('success', 'Senha redefinida', 'O usuário precisará trocá-la no próximo acesso.')
    setResetModal(null)
  }

  async function handleBackup() {
    const result = await window.api.app.backup()
    if (result.success) {
      showToast('success', 'Backup salvo', 'Mantemos os 3 mais recentes na pasta de backups.')
      const lb = await window.api.app.lastAutoBackup()
      setLastBackup(lb)
    } else {
      showToast('error', 'Erro no backup', result.error)
    }
  }

  function handleOpenBackupsFolder() {
    window.api.app.openBackupsFolder()
  }

  async function handleCheckUpdate() {
    setCheckingUpdate(true)
    await window.api.updates.check()
    setTimeout(() => { setCheckingUpdate(false); showToast('info', 'Verificação concluída', 'Se houver atualização, você será notificado.') }, 3000)
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Usuários & Config.</h2>
          <p>Gerenciamento de acesso e configurações do sistema</p>
        </div>
        {currentUser.is_superadmin && (
          <button className="btn-primary" onClick={openNew}><AddIcon fontSize="small" /> Novo Usuário</button>
        )}
      </div>

      {/* Users list */}
      <div className="card-elevated" style={{ marginBottom: 16, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700 }}>Usuários do Sistema</h3>
        </div>
        {users.length === 0 ? (
          <div className="empty-state"><div className="glyph">👤</div><h3>Nenhum usuário</h3></div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--gray-50)', borderBottom: '1px solid var(--border)' }}>
                {['Nome', 'Usuário', 'WhatsApp', 'Perfil', 'Status', ''].map(h => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 'var(--font-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u, i) => (
                <tr key={u.id} style={{ borderBottom: i < users.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 600, fontSize: 'var(--font-sm)' }}>
                    {u.name}
                    {u.id === currentUser.id && <span className="badge badge-primary" style={{ marginLeft: 8 }}>Você</span>}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 'var(--font-sm)', color: 'var(--text-muted)' }}>{u.username}</td>
                  <td style={{ padding: '12px 16px', fontSize: 'var(--font-sm)', color: 'var(--text-muted)' }}>{u.whatsapp ? formatPhone(u.whatsapp) : '—'}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span className={`badge ${u.is_superadmin ? 'badge-accent' : 'badge-gray'}`}>
                      {u.is_superadmin ? 'Super Admin' : 'Usuário'}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span className={`badge ${u.is_active ? 'badge-success' : 'badge-gray'}`}>
                      {u.is_active ? 'Ativo' : 'Inativo'}
                    </span>
                    {Boolean(u.is_temp_password) && <span className="badge badge-warning" style={{ marginLeft: 6 }}>Senha temp.</span>}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {currentUser.is_superadmin && (
                      <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                        <button className="btn-icon" onClick={() => openEdit(u)} title="Editar"><EditIcon fontSize="small" /></button>
                        <button className="btn-icon" onClick={() => { setResetPwd('Coneact@2025'); setResetModal(u) }} title="Redefinir senha"><LockResetIcon fontSize="small" /></button>
                        {u.id !== currentUser.id && (
                          <button className="btn-icon" onClick={() => setConfirmDeleteUser(u)} style={{ color: 'var(--danger)' }} title="Excluir"><DeleteIcon fontSize="small" /></button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* App settings */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card-elevated">
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 16 }}>Backup de Dados</h3>
          <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 12 }}>
            Último backup: <strong>{lastBackup ?? 'Nenhum'}</strong>
          </p>
          <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginBottom: 16 }}>
            Backup automático diário. Mantemos no máximo 3 arquivos.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-secondary" onClick={handleBackup}>
              <BackupIcon fontSize="small" /> Fazer Backup Agora
            </button>
            <button className="btn-secondary btn-sm" onClick={handleOpenBackupsFolder}>
              Abrir pasta
            </button>
          </div>
        </div>

        <div className="card-elevated">
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 16 }}>Atualização do Sistema</h3>
          <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 12 }}>
            Versão atual: <strong>v{version}</strong>
          </p>
          <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginBottom: 16 }}>
            O sistema verifica atualizações automaticamente ao iniciar. Você também pode verificar manualmente.
          </p>
          <button className="btn-secondary" onClick={handleCheckUpdate} disabled={checkingUpdate}>
            <SystemUpdateIcon fontSize="small" /> {checkingUpdate ? 'Verificando...' : 'Verificar Atualização'}
          </button>
        </div>
      </div>

      {confirmDeleteUser && (
        <ConfirmModal
          title="Excluir Usuário"
          message={`Excluir o usuário "${confirmDeleteUser.name}"? Esta ação não pode ser desfeita.`}
          confirmLabel="Excluir"
          onConfirm={() => handleDelete(confirmDeleteUser)}
          onCancel={() => setConfirmDeleteUser(null)}
        />
      )}

      {(userClose.confirmingClose || resetClose.confirmingClose) && (
        <ConfirmModal
          title="Descartar alterações?"
          message="Você fez alterações que não foram salvas. Tem certeza que deseja fechar?"
          confirmLabel="Descartar"
          onConfirm={userClose.confirmingClose ? userClose.doClose : resetClose.doClose}
          onCancel={userClose.confirmingClose ? userClose.cancelClose : resetClose.cancelClose}
        />
      )}

      {/* User Modal */}
      {showModal && editingUser && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) userClose.attemptClose() }}>
          <div className="modal" style={{ maxWidth: 560, width: '100%' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{(editingUser as UserRecord).created_at ? 'Editar Usuário' : 'Novo Usuário'}</h3>
              <button className="btn-icon" onClick={userClose.attemptClose}>×</button>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--border)', padding: '0 24px' }}>
              {([['info','Informações'],['perms','Permissões']] as const).map(([tab, label]) => (
                <button key={tab} onClick={() => setPermTab(tab)}
                  style={{
                    padding: '12px 20px', border: 'none', background: 'none', cursor: 'pointer',
                    fontFamily: 'var(--font)', fontSize: 'var(--font-sm)', fontWeight: 600,
                    color: permTab === tab ? 'var(--primary)' : 'var(--text-muted)',
                    borderBottom: permTab === tab ? '2px solid var(--primary)' : '2px solid transparent',
                    marginBottom: -1,
                  }}>{label}</button>
              ))}
            </div>

            <form onSubmit={handleSave}>
              {permTab === 'info' ? (
                <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 0 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="field" style={{ gridColumn: 'span 2' }}>
                      <label className="field-label">Nome completo *</label>
                      <input className="input" value={editingUser.name ?? ''} onChange={e => setEditingUser(p => ({ ...p!, name: e.target.value }))} required />
                    </div>
                    <div className="field">
                      <label className="field-label">Usuário (login) *</label>
                      <input className="input" value={editingUser.username ?? ''} onChange={e => setEditingUser(p => ({ ...p!, username: e.target.value }))} required />
                    </div>
                    <div className="field">
                      <label className="field-label">WhatsApp (para recuperação)</label>
                      <PhoneInput value={editingUser.whatsapp ?? ''} onChange={v => setEditingUser(p => ({ ...p!, whatsapp: v }))} />
                    </div>
                    {!(editingUser as UserRecord).created_at && (
                      <div className="field" style={{ gridColumn: 'span 2' }}>
                        <label className="field-label">Senha Temporária</label>
                        <PasswordInput value={editingUser.temp_password ?? ''} onChange={v => setEditingUser(p => ({ ...p!, temp_password: v }))} placeholder="O usuário deverá trocar no primeiro acesso" />
                      </div>
                    )}
                    <div className="field">
                      <label className="field-label">Perfil</label>
                      <select className="select" value={editingUser.is_superadmin ?? 0} onChange={e => setEditingUser(p => ({ ...p!, is_superadmin: Number(e.target.value) }))}>
                        <option value={0}>Usuário</option>
                        <option value={1}>Super Admin</option>
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label">Status</label>
                      <select className="select" value={editingUser.is_active ?? 1} onChange={e => setEditingUser(p => ({ ...p!, is_active: Number(e.target.value) }))}>
                        <option value={1}>Ativo</option>
                        <option value={0}>Inativo</option>
                      </select>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ padding: 24 }}>
                  {editingUser.is_superadmin ? (
                    <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--font-sm)', padding: '20px 0' }}>Super Admin tem acesso irrestrito a todos os módulos.</p>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      {MODULES.map(mod => (
                        <label key={mod.key} className="checkbox-label">
                          <input type="checkbox" checked={!!editingPerms[mod.key]} onChange={e => setEditingPerms(p => ({ ...p, [mod.key]: e.target.checked }))} />
                          {mod.label}
                        </label>
                      ))}
                      <button type="button" className="btn-secondary btn-sm" style={{ gridColumn: 'span 2' }}
                        onClick={() => setEditingPerms(Object.fromEntries(MODULES.map(m => [m.key, true])) as UserPermissions)}>
                        Selecionar todos
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={userClose.attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset password modal */}
      {resetModal && (
        <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) resetClose.attemptClose() }}>
          <div className="modal-card" style={{ maxWidth: 380 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 22, letterSpacing: 1, marginBottom: 8 }}>Redefinir Senha</h3>
            <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 20 }}>
              O usuário <strong>{resetModal.name}</strong> precisará trocar a senha no próximo acesso.
            </p>
            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label className="field-label">Nova senha temporária</label>
                <PasswordInput value={resetPwd} onChange={setResetPwd} required autoFocus />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="btn-cancel" onClick={resetClose.attemptClose}>Cancelar</button>
                <button type="submit" className="btn-primary">Redefinir</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
