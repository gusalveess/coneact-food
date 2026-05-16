import { useEffect, useState } from 'react'
import type { MessageLog } from '../types'
import type { ShowToast } from '../hooks/useToast'
import SendIcon from '@mui/icons-material/Send'
import RefreshIcon from '@mui/icons-material/Refresh'
import LogoutIcon from '@mui/icons-material/Logout'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import { PhoneInput, formatPhone } from '../components/PhoneInput'
import { ConfirmModal } from '../components/ConfirmModal'

interface Props { showToast: ShowToast }

interface WAStatus {
  connected: boolean
  qr: string | null
  phone: string | null
}

export function WhatsAppPage({ showToast }: Props) {
  const [status, setStatus] = useState<WAStatus>({ connected: false, qr: null, phone: null })
  const [logs, setLogs] = useState<MessageLog[]>([])
  const [loading, setLoading] = useState(true)

  const [testPhone, setTestPhone] = useState('')
  const [testMsg, setTestMsg] = useState('Olá! Este é um teste do sistema Coneact Food. 🚀')
  const [testing, setTesting] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [logsPage, setLogsPage] = useState(1)
  const LOGS_PAGE_SIZE = 50

  async function loadLogs() {
    const l = await window.api.whatsapp.logs.all()
    setLogs(l)
  }

  useEffect(() => {
    // Busca status inicial
    window.api.whatsapp.getStatus().then(s => {
      setStatus(s)
      setLoading(false)
    })
    loadLogs()

    // Escuta atualizações em tempo real vindas do main process
    let lastConnected: boolean | null = null
    const qrId = window.api.whatsapp.onQR(qr => {
      setStatus(prev => ({ ...prev, qr, connected: false }))
    })
    const statusId = window.api.whatsapp.onStatus(s => {
      setStatus(prev => ({
        connected: s.connected,
        qr: s.connected ? null : prev.qr,
        phone: s.phone ?? prev.phone,
      }))
      // Toast apenas em transição de estado, não em todo evento
      if (s.connected && lastConnected !== true) {
        showToast('success', 'WhatsApp conectado!', `Número: ${s.phone ?? '—'}`)
        loadLogs()
      }
      if (s.loggedOut && lastConnected !== false) {
        showToast('info', 'WhatsApp desconectado', 'Escaneie o QR Code para reconectar.')
      }
      lastConnected = s.connected
    })
    return () => {
      window.api.whatsapp.off(qrId)
      window.api.whatsapp.off(statusId)
    }
  }, [])

  function handleDisconnect() {
    setConfirmDisconnect(true)
  }

  async function confirmDisconnectAction() {
    setConfirmDisconnect(false)
    setDisconnecting(true)
    try {
      const result = await window.api.whatsapp.disconnect()
      if (result.success) {
        setStatus({ connected: false, qr: null, phone: null })
        showToast('info', 'Desconectado', 'Aguarde o novo QR Code...')
      } else {
        showToast('error', 'Erro ao desconectar', result.error)
      }
    } finally {
      setDisconnecting(false)
    }
  }

  async function handleSendTest(e: React.FormEvent) {
    e.preventDefault()
    setTesting(true)
    try {
      const result = await window.api.whatsapp.sendTest(testPhone.trim(), testMsg)
      if (result.success) showToast('success', 'Mensagem de teste enviada!')
      else showToast('error', 'Erro ao enviar', result.error)
    } finally {
      setTesting(false)
    }
  }

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)' }}>Carregando...</div>

  return (
    <div>
      <div className="page-header">
        <div className="page-header-text">
          <h2>WhatsApp</h2>
          <p>Conexão local — escaneie o QR Code uma vez e pronto</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>

        {/* Status e QR */}
        <div className="card-elevated" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: 32 }}>
          {status.connected ? (
            <>
              <div style={{
                width: 80, height: 80, borderRadius: '50%',
                background: 'var(--success-light)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <CheckCircleIcon style={{ fontSize: 44, color: 'var(--success)' }} />
              </div>
              <div style={{ textAlign: 'center' }}>
                <p style={{ fontWeight: 700, fontSize: 'var(--font-lg)', color: 'var(--success)' }}>Conectado</p>
                {status.phone && (
                  <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-muted)', marginTop: 6 }}>
                    📱 {formatPhone(status.phone)}
                  </p>
                )}
                <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', marginTop: 8, maxWidth: 260 }}>
                  O envio automático de cobranças está ativo enquanto o sistema estiver aberto.
                </p>
              </div>
              <button className="btn-cancel" onClick={handleDisconnect} disabled={disconnecting}>
                <LogoutIcon fontSize="small" /> {disconnecting ? 'Desconectando...' : 'Desconectar'}
              </button>
            </>
          ) : status.qr ? (
            <>
              <p style={{ fontWeight: 700, fontSize: 'var(--font-md)', textAlign: 'center' }}>
                Escaneie o QR Code
              </p>
              <img
                src={status.qr}
                alt="QR Code WhatsApp"
                style={{ width: 220, height: 220, borderRadius: 16, border: '4px solid var(--border)' }}
              />
              <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', textAlign: 'center', maxWidth: 260 }}>
                Abra o WhatsApp no celular → <strong>Dispositivos vinculados</strong> → <strong>Vincular um dispositivo</strong>
              </p>
              <p style={{ fontSize: 'var(--font-xs)', color: 'var(--warning)', fontWeight: 600 }}>
                ⏱ O QR expira em ~60 segundos. Um novo será gerado automaticamente.
              </p>
            </>
          ) : (
            <>
              <div style={{
                width: 80, height: 80, borderRadius: '50%',
                background: 'var(--gray-100)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <RefreshIcon style={{ fontSize: 40, color: 'var(--text-muted)' }} className="spin" />
              </div>
              <p style={{ fontWeight: 700, fontSize: 'var(--font-md)', textAlign: 'center' }}>
                Aguardando QR Code...
              </p>
              <p style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)', textAlign: 'center', maxWidth: 260 }}>
                O QR Code será exibido automaticamente. Se demorar mais de 30 segundos, reinicie o sistema.
              </p>
            </>
          )}
        </div>

        {/* Teste de envio */}
        <div className="card-elevated">
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700, marginBottom: 8 }}>Teste de Envio</h3>
          <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 20 }}>
            Verifique se a conexão está funcionando enviando uma mensagem de teste.
          </p>
          <form onSubmit={handleSendTest} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <label className="field-label">Número de destino</label>
              <PhoneInput value={testPhone} onChange={setTestPhone} required />
            </div>
            <div className="field">
              <label className="field-label">Mensagem</label>
              <textarea
                className="input"
                style={{ resize: 'vertical', minHeight: 80 }}
                value={testMsg}
                onChange={e => setTestMsg(e.target.value)}
                required
              />
            </div>
            <button
              type="submit"
              className="btn-success"
              disabled={testing || !status.connected}
              title={!status.connected ? 'Conecte o WhatsApp primeiro' : ''}
            >
              <SendIcon fontSize="small" />
              {testing ? 'Enviando...' : 'Enviar Teste'}
            </button>
            {!status.connected && (
              <p style={{ fontSize: 'var(--font-xs)', color: 'var(--warning)', textAlign: 'center' }}>
                Conecte o WhatsApp para enviar mensagens.
              </p>
            )}
          </form>

          <div style={{ marginTop: 28, borderTop: '1px solid var(--border)', paddingTop: 20 }}>
            <h4 style={{ fontSize: 'var(--font-sm)', fontWeight: 700, marginBottom: 8 }}>Como funciona</h4>
            <ul style={{ fontSize: 'var(--font-xs)', color: 'var(--text-secondary)', paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li>A sessão fica salva localmente — só precisa escanear o QR uma vez.</li>
              <li>Ao abrir o sistema, cobranças pendentes são enviadas automaticamente.</li>
              <li>As mensagens só são enviadas enquanto o sistema estiver aberto.</li>
              <li>Se o número for desconectado no celular, escaneie o QR novamente.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Logs */}
      <div className="card-elevated" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 'var(--font-md)', fontWeight: 700 }}>Histórico de Mensagens</h3>
          <button className="btn-icon" onClick={loadLogs} title="Atualizar"><RefreshIcon fontSize="small" /></button>
        </div>

        {logs.length === 0 ? (
          <div className="empty-state">
            <div className="glyph">📨</div>
            <h3>Nenhuma mensagem enviada ainda</h3>
            <p>O histórico de cobranças enviadas aparecerá aqui.</p>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--gray-50)', borderBottom: '1px solid var(--border)' }}>
                {['Data', 'Cliente', 'Número', 'Referência', 'Status', 'Detalhe'].map(h => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 'var(--font-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.slice((logsPage - 1) * LOGS_PAGE_SIZE, logsPage * LOGS_PAGE_SIZE).map((log, i, arr) => (
                <tr key={log.id} style={{ borderBottom: i < arr.length - 1 ? '1px solid var(--border)' : 'none' }}>
                  <td style={{ padding: '10px 16px', fontSize: 'var(--font-xs)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(log.sent_at + 'T00:00:00').toLocaleDateString('pt-BR')}
                  </td>
                  <td style={{ padding: '10px 16px', fontSize: 'var(--font-xs)' }}>{log.company_name ?? '—'}</td>
                  <td style={{ padding: '10px 16px', fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>{formatPhone(log.phone)}</td>
                  <td style={{ padding: '10px 16px', fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>{log.reference_month ?? '—'}</td>
                  <td style={{ padding: '10px 16px' }}>
                    <span className={`badge ${log.status === 'sent' ? 'badge-success' : 'badge-danger'}`}>
                      {log.status === 'sent' ? 'Enviado' : 'Falhou'}
                    </span>
                  </td>
                  <td style={{ padding: '10px 16px', fontSize: 'var(--font-xs)', color: 'var(--danger)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {log.error_message ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {logs.length > LOGS_PAGE_SIZE && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: 'var(--font-xs)', color: 'var(--text-muted)' }}>
              {(logsPage - 1) * LOGS_PAGE_SIZE + 1}–{Math.min(logsPage * LOGS_PAGE_SIZE, logs.length)} de {logs.length}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn-secondary btn-sm" disabled={logsPage === 1} onClick={() => setLogsPage(p => p - 1)}>Anterior</button>
              <span style={{ fontSize: 'var(--font-sm)', alignSelf: 'center', padding: '0 8px' }}>{logsPage} / {Math.ceil(logs.length / LOGS_PAGE_SIZE)}</span>
              <button className="btn-secondary btn-sm" disabled={logsPage >= Math.ceil(logs.length / LOGS_PAGE_SIZE)} onClick={() => setLogsPage(p => p + 1)}>Próxima</button>
            </div>
          </div>
        )}
      </div>

      {confirmDisconnect && (
        <ConfirmModal
          title="Desconectar WhatsApp"
          message="Desconectar o WhatsApp? Será necessário escanear o QR Code novamente."
          confirmLabel="Desconectar"
          onConfirm={confirmDisconnectAction}
          onCancel={() => setConfirmDisconnect(false)}
        />
      )}
    </div>
  )
}
