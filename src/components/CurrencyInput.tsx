interface Props {
  value: number
  onChange: (value: number) => void
  placeholder?: string
  required?: boolean
  className?: string
  readOnly?: boolean
}

function toCents(n: number): number {
  return Math.round(n * 100)
}

function toDisplay(n: number): string {
  const cents = toCents(Math.abs(n))
  const str = cents.toString().padStart(3, '0')
  const intPart = str.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const decPart = str.slice(-2)
  return `R$ ${intPart},${decPart}`
}

export function CurrencyInput({ value, onChange, placeholder = 'R$ 0,00', required, className, readOnly }: Props) {
  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (readOnly) return
    const raw = e.target.value.replace(/\D/g, '')
    const cents = parseInt(raw || '0', 10)
    onChange(cents / 100)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (readOnly) return
    if (e.key === 'Backspace') {
      e.preventDefault()
      const cents = toCents(value)
      const next = Math.floor(cents / 10)
      onChange(next / 100)
    }
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      className={className ?? 'input'}
      value={value === 0 ? '' : toDisplay(value)}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      required={required}
      readOnly={readOnly}
      style={readOnly ? { background: 'var(--gray-100)', cursor: 'not-allowed' } : undefined}
    />
  )
}
