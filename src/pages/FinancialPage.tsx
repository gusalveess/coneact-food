import { useEffect, useState, useMemo } from 'react'
import type { Movement } from '../types'
import type { ShowToast } from '../hooks/useToast'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts'

interface Props { showToast: ShowToast }

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

const MONTHS_SHORT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
const PIE_COLORS = ['#1A1A1A', '#C17B3D', '#2D7A4F', '#C07D1A', '#A09488']

export function FinancialPage({ showToast: _t }: Props) {
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [year, setYear] = useState(new Date().getFullYear())

  useEffect(() => {
    window.api.movements.all().then(data => { setMovements(data); setLoading(false) })
  }, [])

  const years = useMemo(() => {
    const ys = [...new Set(movements.map(m => Number(m.date.slice(0, 4))))].sort((a,b) => b-a)
    if (!ys.includes(year)) ys.unshift(year)
    return ys
  }, [movements, year])

  const yearMovements = useMemo(() =>
    // Comparação por string — evita o bug de fuso do new Date("YYYY-MM-DD")
    movements.filter(m => m.date.slice(0, 4) === String(year)),
    [movements, year]
  )

  // Monthly bar chart data
  const monthlyData = useMemo(() => MONTHS_SHORT.map((name, i) => {
    const monthMovs = yearMovements.filter(m => Number(m.date.slice(5, 7)) === i + 1)
    const entrada = monthMovs.filter(m => m.type === 'Entrada').reduce((s, m) => s + m.amount, 0)
    const saida = monthMovs.filter(m => m.type === 'Saida').reduce((s, m) => s + m.amount, 0)
    return { name, Entradas: entrada, Saídas: saida, Resultado: entrada - saida }
  }), [yearMovements])

  // Revenue by source (pie)
  const bySource = useMemo(() => {
    const groups: Record<string, number> = {}
    yearMovements.filter(m => m.type === 'Entrada').forEach(m => {
      const key = m.badge ?? 'Outros'
      groups[key] = (groups[key] ?? 0) + m.amount
    })
    return Object.entries(groups).map(([name, value]) => ({ name, value }))
  }, [yearMovements])

  const totalIn  = yearMovements.filter(m => m.type === 'Entrada').reduce((s,m) => s + m.amount, 0)
  const totalOut = yearMovements.filter(m => m.type === 'Saida').reduce((s,m) => s + m.amount, 0)
  const balance  = totalIn - totalOut
  const avgMonthly = totalIn / 12

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>Financeiro</h2>
          <p>Visão anual do desempenho financeiro da agência</p>
        </div>
        <select className="select" style={{ width: 'auto' }} value={year} onChange={e => setYear(Number(e.target.value))}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      {/* KPIs */}
      <div className="kpi-grid kpi-grid-4" style={{ marginBottom: 24 }}>
        <div className="card-elevated">
          <p className="card-label">Receita Total</p>
          <p className="card-value" style={{ color: 'var(--success)' }}>{fmt(totalIn)}</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Despesas Total</p>
          <p className="card-value" style={{ color: 'var(--danger)' }}>{fmt(totalOut)}</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Resultado Líquido</p>
          <p className="card-value" style={{ color: balance >= 0 ? 'var(--success)' : 'var(--danger)' }}>{fmt(balance)}</p>
        </div>
        <div className="card-elevated">
          <p className="card-label">Média Mensal</p>
          <p className="card-value" style={{ color: 'var(--accent)' }}>{fmt(avgMonthly)}</p>
        </div>
      </div>

      {/* Bar chart */}
      <div className="card-elevated" style={{ marginBottom: 16 }}>
        <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 20 }}>Entradas × Saídas — {year}</h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={monthlyData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
            <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickFormatter={v => `R$${(v/1000).toFixed(0)}k`} />
            <Tooltip formatter={(v) => fmt(Number(v))} />
            <Legend />
            <Bar dataKey="Entradas" fill="var(--success)" radius={[4,4,0,0]} />
            <Bar dataKey="Saídas"   fill="var(--danger)"  radius={[4,4,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Pie + table */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card-elevated">
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 16 }}>Receita por Origem</h3>
          {bySource.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 'var(--font-sm)', textAlign: 'center', padding: '32px 0' }}>Sem dados para o período.</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={bySource} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                    {bySource.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => fmt(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {bySource.map((s, i) => (
                  <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--font-xs)' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 2, background: PIE_COLORS[i % PIE_COLORS.length], flexShrink: 0 }} />
                      {s.name}
                    </span>
                    <span style={{ fontWeight: 700 }}>{fmt(s.value)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="card-elevated">
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 16 }}>Resultado por Mês</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-xs)' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                <th style={{ textAlign: 'left', padding: '4px 0', color: 'var(--text-muted)', fontWeight: 700, width: 40 }}>Mês</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', color: 'var(--text-muted)', fontWeight: 700 }}>Entradas</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', color: 'var(--text-muted)', fontWeight: 700 }}>Saídas</th>
                <th style={{ textAlign: 'right', padding: '4px 0', color: 'var(--text-muted)', fontWeight: 700 }}>Resultado</th>
              </tr>
            </thead>
            <tbody>
              {monthlyData.map(m => {
                const result = m.Entradas - m.Saídas
                return (
                  <tr key={m.name} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '6px 0', fontWeight: 600, color: 'var(--text-secondary)' }}>{m.name}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: 'var(--success)' }}>{fmt(m.Entradas)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: 'var(--danger)' }}>{fmt(m.Saídas)}</td>
                    <td style={{ padding: '6px 0', textAlign: 'right', fontWeight: 700, color: result >= 0 ? 'var(--success)' : 'var(--danger)' }}>{fmt(result)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
