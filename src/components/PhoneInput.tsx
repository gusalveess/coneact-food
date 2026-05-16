import { useRef } from 'react'

export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^55/, '')
  if (digits.length === 0) return raw
  if (digits.length <= 2) return `(${digits}`
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`
}

interface Props {
  value: string
  onChange: (stored: string) => void
  placeholder?: string
  required?: boolean
  className?: string
}

function toDisplay(raw: string): string {
  return formatPhone(raw)
}

function toStored(display: string): string {
  const digits = display.replace(/\D/g, '')
  if (digits.length === 0) return ''
  return `55${digits}`
}

export function PhoneInput({ value, onChange, placeholder = '(DDD) 99999-9999', required, className }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value
    const digits = raw.replace(/\D/g, '').slice(0, 11)
    const display = toDisplay(digits)
    onChange(toStored(display))
    requestAnimationFrame(() => {
      if (inputRef.current) {
        const len = display.length
        inputRef.current.setSelectionRange(len, len)
      }
    })
  }

  return (
    <input
      ref={inputRef}
      type="tel"
      className={className ?? 'input'}
      value={toDisplay(value)}
      onChange={handleChange}
      placeholder={placeholder}
      required={required}
    />
  )
}
