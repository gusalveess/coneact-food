import { useState, useRef, useEffect } from 'react'

interface Option<T extends string> {
  value: T
  label: string
  className: string
}

interface Props<T extends string> {
  value: T
  options: Option<T>[]
  onChange: (v: T) => void
  disabled?: boolean
}

export function StatusSelect<T extends string>({ value, options, onChange, disabled }: Props<T>) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = options.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    function close(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        disabled={disabled}
        className={`badge ${current?.className ?? 'badge-gray'}`}
        style={{ cursor: disabled ? 'default' : 'pointer', gap: 6, border: '1px solid transparent', transition: 'opacity 0.15s' }}
        onClick={() => !disabled && setOpen(p => !p)}
      >
        {current?.label ?? value}
        {!disabled && <span style={{ fontSize: 9, opacity: 0.6 }}>▾</span>}
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, marginTop: 6,
          background: 'var(--card)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-md)',
          zIndex: 300, minWidth: 180, overflow: 'hidden',
        }}>
          {options.map(o => (
            <button
              key={o.value}
              type="button"
              style={{
                display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                padding: '9px 14px', border: 'none', textAlign: 'left',
                background: o.value === value ? 'var(--gray-50)' : 'transparent',
                cursor: 'pointer', fontSize: 'var(--font-xs)', transition: 'background 0.12s',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--gray-100)' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = o.value === value ? 'var(--gray-50)' : 'transparent' }}
              onClick={() => { onChange(o.value); setOpen(false) }}
            >
              <span className={`badge ${o.className}`}>{o.label}</span>
              {o.value === value && <span style={{ marginLeft: 'auto', color: 'var(--success)', fontSize: 12 }}>✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
