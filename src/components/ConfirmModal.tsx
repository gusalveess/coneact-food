interface Props {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  zIndex?: number
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({ title, message, confirmLabel = 'Confirmar', danger = true, onConfirm, onCancel, zIndex = 300 }: Props) {
  return (
    <div className="modal-backdrop" onClick={e => { if (e.target === e.currentTarget) onCancel() }} style={{ zIndex }}>
      <div className="modal-card" style={{ maxWidth: 400 }} onClick={e => e.stopPropagation()}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%', margin: '0 auto 16px',
            background: danger ? 'var(--danger-light)' : 'var(--warning-light)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24,
          }}>
            {danger ? '🗑' : '⚠️'}
          </div>
          <h3 style={{ fontFamily: 'var(--font-bebas)', fontSize: 22, letterSpacing: 1, marginBottom: 8 }}>{title}</h3>
          <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{message}</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-cancel" style={{ flex: 1 }} onClick={onCancel}>Cancelar</button>
          <button
            className={danger ? 'btn-danger' : 'btn-primary'}
            style={{ flex: 1 }}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
