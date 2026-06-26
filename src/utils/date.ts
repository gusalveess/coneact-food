// Data de hoje em formato ISO "YYYY-MM-DD" usando componentes LOCAIS.
// Evita o bug de `new Date().toISOString()` que usa UTC — perto da meia-noite no
// Brasil (UTC-3) o ISO/UTC pode cair no dia seguinte.
export function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Chave de mês "YYYY-MM" do mês atual (local).
export function currentMonthKey(): string {
  return todayISO().slice(0, 7)
}
