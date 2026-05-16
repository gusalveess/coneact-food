import { useState } from 'react'
import type { LoggedUser } from '../types'
import { PasswordInput } from '../components/PasswordInput'

type Step = 'login' | 'change_password' | 'recovery_username' | 'recovery_code' | 'recovery_password'

interface Props {
  onLogin: (user: LoggedUser) => void
}

export function LoginPage({ onLogin }: Props) {
  const [step, setStep] = useState<Step>('login')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  // Login
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pendingUser, setPendingUser] = useState<LoggedUser | null>(null)

  // Change password
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Recovery
  const [recoveryUser, setRecoveryUser] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [recoveryPassword, setRecoveryPassword] = useState('')
  const [recoveryConfirm, setRecoveryConfirm] = useState('')

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(''); setInfo('')
    setLoading(true)
    try {
      const user = await window.api.users.login(username.trim(), password)
      if (!user) { setError('Usuário ou senha incorretos.'); return }
      if (user.is_temp_password) { setPendingUser(user); setStep('change_password'); return }
      onLogin(user)
    } finally {
      setLoading(false)
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (newPassword.length < 6) { setError('A senha deve ter pelo menos 6 caracteres.'); return }
    if (newPassword !== confirmPassword) { setError('As senhas não coincidem.'); return }
    setLoading(true)
    try {
      await window.api.users.changePassword(pendingUser!.id, newPassword)
      const updated = { ...pendingUser!, is_temp_password: false }
      onLogin(updated)
    } finally {
      setLoading(false)
    }
  }

  async function handleSendRecovery(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const result = await window.api.users.sendRecovery(recoveryUser.trim())
      if (!result.success) { setError(result.error || 'Erro ao enviar código.'); return }
      setStep('recovery_code')
    } finally {
      setLoading(false)
    }
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!recoveryCode.trim()) { setError('Informe o código recebido.'); return }
    setStep('recovery_password')
  }

  async function handleRecoveryPassword(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (recoveryPassword.length < 6) { setError('A senha deve ter pelo menos 6 caracteres.'); return }
    if (recoveryPassword !== recoveryConfirm) { setError('As senhas não coincidem.'); return }
    setLoading(true)
    try {
      const result = await window.api.users.verifyRecovery(recoveryUser.trim(), recoveryCode.trim(), recoveryPassword)
      if (!result.success) { setError(result.error || 'Código inválido ou expirado.'); return }
      setStep('login')
      setError('')
      setInfo('Senha redefinida com sucesso! Faça login com a nova senha.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg)', padding: 24,
    }}>
      <div style={{
        width: '100%', maxWidth: 400,
        background: 'var(--card)', borderRadius: 'var(--radius-xl)',
        border: '1px solid var(--border)', boxShadow: 'var(--shadow-md)',
        padding: 40,
      }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <img src="/logo.png" alt="Logo" style={{ width: 150, height: 150, objectFit: 'contain' }}
            onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
          <h1 style={{ fontFamily: 'var(--font-bebas)', fontSize: 32, letterSpacing: 2, color: 'var(--text-primary)' }}>
            CONEACT FOOD
          </h1>
          <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
            {step === 'login' && 'Acesse o sistema'}
            {step === 'change_password' && 'Defina sua nova senha'}
            {step === 'recovery_username' && 'Recuperação de senha'}
            {step === 'recovery_code' && 'Informe o código recebido'}
            {step === 'recovery_password' && 'Crie sua nova senha'}
          </p>
        </div>

        {error && (
          <div style={{
            background: 'var(--danger-light)', color: 'var(--danger)',
            borderRadius: 'var(--radius-md)', padding: '10px 14px',
            fontSize: 'var(--font-sm)', fontWeight: 600, marginBottom: 20,
          }}>{error}</div>
        )}
        {info && !error && (
          <div style={{
            background: 'var(--success-light)', color: 'var(--success)',
            borderRadius: 'var(--radius-md)', padding: '10px 14px',
            fontSize: 'var(--font-sm)', fontWeight: 600, marginBottom: 20,
          }}>{info}</div>
        )}

        {step === 'login' && (
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field">
              <label className="field-label">Usuário</label>
              <input className="input" type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="Digite seu usuário" required autoFocus />
            </div>
            <div className="field">
              <label className="field-label">Senha</label>
              <PasswordInput value={password} onChange={setPassword} placeholder="Digite sua senha" required />
            </div>
            <button className="btn-primary" type="submit" disabled={loading} style={{ width: '100%', marginTop: 4 }}>
              {loading ? 'Entrando...' : 'Entrar'}
            </button>
            <button type="button" onClick={() => { setStep('recovery_username'); setError('') }}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 'var(--font-sm)', cursor: 'pointer', textAlign: 'center', padding: 0 }}>
              Esqueceu a senha?
            </button>
          </form>
        )}

        {step === 'change_password' && (
          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)', marginBottom: 4 }}>
              Esta é sua primeira entrada. Defina uma senha pessoal para continuar.
            </p>
            <div className="field">
              <label className="field-label">Nova senha</label>
              <PasswordInput value={newPassword} onChange={setNewPassword} placeholder="Mínimo 6 caracteres" required autoFocus />
            </div>
            <div className="field">
              <label className="field-label">Confirmar senha</label>
              <PasswordInput value={confirmPassword} onChange={setConfirmPassword} placeholder="Repita a nova senha" required />
            </div>
            <button className="btn-primary" type="submit" disabled={loading} style={{ width: '100%' }}>
              {loading ? 'Salvando...' : 'Definir senha e entrar'}
            </button>
          </form>
        )}

        {step === 'recovery_username' && (
          <form onSubmit={handleSendRecovery} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)' }}>
              Um código será enviado ao WhatsApp cadastrado do usuário.
            </p>
            <div className="field">
              <label className="field-label">Usuário</label>
              <input className="input" type="text" value={recoveryUser} onChange={e => setRecoveryUser(e.target.value)} placeholder="Digite seu usuário" required autoFocus />
            </div>
            <button className="btn-primary" type="submit" disabled={loading} style={{ width: '100%' }}>
              {loading ? 'Enviando...' : 'Enviar código via WhatsApp'}
            </button>
            <button type="button" onClick={() => { setStep('login'); setError('') }}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 'var(--font-sm)', cursor: 'pointer', textAlign: 'center' }}>
              Voltar ao login
            </button>
          </form>
        )}

        {step === 'recovery_code' && (
          <form onSubmit={handleVerifyCode} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)' }}>
              Digite o código de 6 dígitos enviado ao WhatsApp de <strong>{recoveryUser}</strong>.
            </p>
            <div className="field">
              <label className="field-label">Código de recuperação</label>
              <input className="input" type="text" value={recoveryCode} onChange={e => setRecoveryCode(e.target.value)} placeholder="000000" maxLength={6} required autoFocus
                style={{ textAlign: 'center', fontSize: 24, letterSpacing: 8, fontWeight: 700 }} />
            </div>
            <button className="btn-primary" type="submit" style={{ width: '100%' }}>Confirmar código</button>
            <button type="button" onClick={() => setStep('recovery_username')}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 'var(--font-sm)', cursor: 'pointer', textAlign: 'center' }}>
              Reenviar código
            </button>
          </form>
        )}

        {step === 'recovery_password' && (
          <form onSubmit={handleRecoveryPassword} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field">
              <label className="field-label">Nova senha</label>
              <PasswordInput value={recoveryPassword} onChange={setRecoveryPassword} placeholder="Mínimo 6 caracteres" required autoFocus />
            </div>
            <div className="field">
              <label className="field-label">Confirmar nova senha</label>
              <PasswordInput value={recoveryConfirm} onChange={setRecoveryConfirm} placeholder="Repita a senha" required />
            </div>
            <button className="btn-primary" type="submit" disabled={loading} style={{ width: '100%' }}>
              {loading ? 'Salvando...' : 'Redefinir senha'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
