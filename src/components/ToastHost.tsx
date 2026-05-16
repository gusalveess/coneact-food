import type { Toast } from '../hooks/useToast'

const icons: Record<string, string> = {
  success: '✓',
  error: '✕',
  info: 'i',
  warning: '!',
}

interface Props {
  toasts: Toast[]
  onDismiss: (id: string) => void
}

export function ToastHost({ toasts, onDismiss }: Props) {
  return (
    <div className="toast-host">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.type}`}>
          <div className="toast-icon">{icons[t.type]}</div>
          <div className="toast-body">
            <strong>{t.title}</strong>
            {t.message && <p>{t.message}</p>}
          </div>
          <button
            onClick={() => onDismiss(t.id)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', fontSize: 18, lineHeight: 1, padding: '0 0 0 8px' }}
          >×</button>
        </div>
      ))}
    </div>
  )
}
