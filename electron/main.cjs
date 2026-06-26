const { app, BrowserWindow, ipcMain, shell, dialog, protocol } = require('electron')
const { autoUpdater } = require('electron-updater')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const Database = require('better-sqlite3')

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

// ── Database ─────────────────────────────────────────────────────────────────
const dbPath = path.join(app.getPath('userData'), 'coneact-food.db')
const db = new Database(dbPath)

// Performance pragmas
db.pragma('journal_mode = WAL')
db.pragma('synchronous = NORMAL')
db.pragma('foreign_keys = ON')
db.pragma('temp_store = MEMORY')

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    username        TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    is_temp_password INTEGER NOT NULL DEFAULT 1,
    whatsapp        TEXT,
    is_active       INTEGER NOT NULL DEFAULT 1,
    is_superadmin   INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS user_permissions (
    id              TEXT PRIMARY KEY,
    user_id         TEXT NOT NULL,
    module          TEXT NOT NULL,
    allowed         INTEGER NOT NULL DEFAULT 0,
    UNIQUE(user_id, module)
  );

  CREATE TABLE IF NOT EXISTS clients (
    id              TEXT PRIMARY KEY,
    company_name    TEXT NOT NULL,
    cnpj            TEXT,
    contact_name    TEXT NOT NULL,
    whatsapp        TEXT NOT NULL,
    monthly_fee     REAL NOT NULL DEFAULT 0,
    due_day         INTEGER NOT NULL DEFAULT 1,
    service_start   TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'Ativo',
    photo_path      TEXT,
    created_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS client_monthly_charges (
    id              TEXT PRIMARY KEY,
    client_id       TEXT NOT NULL,
    reference_month TEXT NOT NULL,
    due_date        TEXT NOT NULL,
    amount          REAL NOT NULL,
    paid_at         TEXT,
    is_pro_bono     INTEGER NOT NULL DEFAULT 0,
    movement_id     INTEGER,
    created_at      TEXT DEFAULT (datetime('now')),
    UNIQUE(client_id, reference_month)
  );

  CREATE TABLE IF NOT EXISTS extra_service_types (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    unit_price      REAL NOT NULL DEFAULT 0,
    is_active       INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS extra_orders (
    id              TEXT PRIMARY KEY,
    client_id       TEXT NOT NULL,
    service_type_id TEXT NOT NULL,
    quantity        REAL NOT NULL DEFAULT 1,
    unit_price      REAL NOT NULL DEFAULT 0,
    total_value     REAL NOT NULL DEFAULT 0,
    paid_amount     REAL NOT NULL DEFAULT 0,
    status          TEXT NOT NULL DEFAULT 'A fazer',
    notes           TEXT,
    created_at      TEXT DEFAULT (datetime('now')),
    updated_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS extra_order_payments (
    id              TEXT PRIMARY KEY,
    order_id        TEXT NOT NULL,
    amount          REAL NOT NULL,
    paid_at         TEXT NOT NULL,
    created_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS employees (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    role            TEXT,
    whatsapp        TEXT,
    payment_type    TEXT NOT NULL DEFAULT 'monthly',
    monthly_salary  REAL NOT NULL DEFAULT 0,
    payment_day_1   INTEGER NOT NULL DEFAULT 5,
    payment_day_2   INTEGER,
    hired_at        TEXT NOT NULL,
    is_active       INTEGER NOT NULL DEFAULT 1,
    photo_path      TEXT,
    created_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS salary_payments (
    id              TEXT PRIMARY KEY,
    employee_id     TEXT NOT NULL,
    amount          REAL NOT NULL,
    payment_date    TEXT NOT NULL,
    reference_period TEXT NOT NULL,
    movement_id     INTEGER,
    created_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS movements (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    description TEXT    NOT NULL,
    amount      REAL    NOT NULL,
    type        TEXT    NOT NULL CHECK(type IN ('Entrada','Saida')),
    date        TEXT    NOT NULL,
    source_type TEXT,
    source_id   TEXT,
    badge       TEXT,
    created_at  TEXT    DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS whatsapp_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS message_logs (
    id              TEXT PRIMARY KEY,
    client_id       TEXT,
    phone           TEXT NOT NULL,
    message_type    TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'sent',
    sent_at         TEXT NOT NULL,
    error_message   TEXT,
    reference_month TEXT,
    created_at      TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_log (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type  TEXT NOT NULL,
    entity_id    TEXT NOT NULL,
    action       TEXT NOT NULL,
    changes      TEXT,
    created_at   TEXT DEFAULT (datetime('now'))
  );
`)

// ── Migrations ───────────────────────────────────────────────────────────────
const clientsCols2 = db.prepare("PRAGMA table_info(clients)").all().map(c => c.name)
if (!clientsCols2.includes('display_name')) {
  db.exec("ALTER TABLE clients ADD COLUMN display_name TEXT")
}

const salaryPaymentsCols = db.prepare("PRAGMA table_info(salary_payments)").all().map(c => c.name)
if (!salaryPaymentsCols.includes('receipt_path')) {
  db.exec("ALTER TABLE salary_payments ADD COLUMN receipt_path TEXT")
}

const messageLogsCols = db.prepare("PRAGMA table_info(message_logs)").all().map(c => c.name)
if (!messageLogsCols.includes('company_name')) {
  db.exec("ALTER TABLE message_logs ADD COLUMN company_name TEXT")
}

// Drop legacy 'notes' columns (campo nunca exibido na UI). SQLite 3.35+
if (salaryPaymentsCols.includes('notes')) {
  try { db.exec("ALTER TABLE salary_payments DROP COLUMN notes") } catch (err) { console.warn('drop notes salary_payments:', err.message) }
}
const orderPaymentsCols = db.prepare("PRAGMA table_info(extra_order_payments)").all().map(c => c.name)
if (orderPaymentsCols.includes('notes')) {
  try { db.exec("ALTER TABLE extra_order_payments DROP COLUMN notes") } catch (err) { console.warn('drop notes extra_order_payments:', err.message) }
}

// ── Indexes for hot query paths ───────────────────────────────────────────────
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_charges_client_month ON client_monthly_charges(client_id, reference_month);
  CREATE INDEX IF NOT EXISTS idx_charges_due_paid ON client_monthly_charges(due_date, paid_at);
  CREATE INDEX IF NOT EXISTS idx_charges_movement ON client_monthly_charges(movement_id);
  CREATE INDEX IF NOT EXISTS idx_orders_client_status ON extra_orders(client_id, status);
  CREATE INDEX IF NOT EXISTS idx_orders_service_type ON extra_orders(service_type_id);
  CREATE INDEX IF NOT EXISTS idx_order_payments_order ON extra_order_payments(order_id);
  CREATE INDEX IF NOT EXISTS idx_salary_emp_period ON salary_payments(employee_id, reference_period);
  CREATE INDEX IF NOT EXISTS idx_movements_date ON movements(date);
  CREATE INDEX IF NOT EXISTS idx_movements_source ON movements(source_type, source_id);
  CREATE INDEX IF NOT EXISTS idx_msglogs_client_month ON message_logs(client_id, reference_month, sent_at);
  CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log(entity_type, entity_id, created_at);
`)

// ── Seed superadmin if no users exist ────────────────────────────────────────
const userCount = db.prepare('SELECT COUNT(*) as n FROM users').get()
if (userCount.n === 0) {
  const id = crypto.randomUUID()
  const hash = crypto.createHash('sha256').update('admin123').digest('hex')
  db.prepare(`
    INSERT INTO users (id, name, username, password_hash, is_temp_password, is_superadmin)
    VALUES (?, ?, ?, ?, 1, 1)
  `).run(id, 'Super Admin', 'admin', hash)
}

// ── Recovery codes (in-memory, expires in 10 min) ───────────────────────────
const recoveryCodes = new Map()

function hashPassword(pwd) {
  return crypto.createHash('sha256').update(pwd).digest('hex')
}

// ── WhatsApp (Baileys — embutido, sem servidor externo) ──────────────────────
let waSocket = null
let waConnected = false
let waQR = null
let waPhone = null

const silentLogger = {
  level: 'silent', trace: () => { }, debug: () => { }, info: () => { },
  warn: () => { }, error: () => { }, fatal: () => { }, child: function () { return this },
}

async function initWhatsApp() {
  const QRCode = require('qrcode')
  const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
  } = await import('@whiskeysockets/baileys')

  const sessionDir = path.join(app.getPath('userData'), 'whatsapp-session')
  fs.mkdirSync(sessionDir, { recursive: true })

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir)

  let version
  try {
    const result = await fetchLatestBaileysVersion()
    version = result.version
  } catch {
    version = [2, 3000, 1015901307]
  }

  waSocket = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    logger: silentLogger,
    browser: ['Coneact Food', 'Desktop', '1.0.0'],
  })

  waSocket.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      try { waQR = await QRCode.toDataURL(qr) } catch { waQR = qr }
      waConnected = false
      win?.webContents.send('whatsapp:qr', waQR)
      win?.webContents.send('whatsapp:status', { connected: false, hasQR: true })
    }

    if (connection === 'close') {
      waConnected = false
      waQR = null
      const code = lastDisconnect?.error?.output?.statusCode
      const loggedOut = code === DisconnectReason.loggedOut
      win?.webContents.send('whatsapp:status', { connected: false, hasQR: false, loggedOut })
      if (!loggedOut) setTimeout(() => initWhatsApp().catch(console.error), 5000)
    }

    if (connection === 'open') {
      waConnected = true
      waQR = null
      waPhone = waSocket?.user?.id?.split(':')[0] ?? null
      win?.webContents.send('whatsapp:status', { connected: true, phone: waPhone })
      // Processa pendências logo após conectar
      processPendingCharges().catch(console.error)
    }
  })

  waSocket.ev.on('creds.update', saveCreds)
}

async function sendWhatsAppMessage(phone, text) {
  if (!waSocket || !waConnected) throw new Error('WhatsApp não conectado')
  const number = phone.replace(/\D/g, '')
  await waSocket.sendMessage(`${number}@s.whatsapp.net`, { text })
}

// ── Auto-geração de cobranças do mês corrente ────────────────────────────────
const stmtFindCharge = db.prepare('SELECT id FROM client_monthly_charges WHERE client_id=? AND reference_month=?')
const stmtInsertCharge = db.prepare('INSERT INTO client_monthly_charges (id,client_id,reference_month,due_date,amount) VALUES (?,?,?,?,?)')

const generateChargesForMonth = db.transaction((clients, year, month, referenceMonth) => {
  let created = 0, skipped = 0
  for (const client of clients) {
    if (stmtFindCharge.get(client.id, referenceMonth)) { skipped++; continue }
    const dueDay = Math.min(client.due_day, new Date(year, month, 0).getDate())
    const dueDate = `${year}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`
    stmtInsertCharge.run(crypto.randomUUID(), client.id, referenceMonth, dueDate, client.monthly_fee)
    created++
  }
  return { created, skipped }
})

function autoGenerateMonthlyCharges() {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  const referenceMonth = `${year}-${String(month).padStart(2, '0')}`
  const clients = db.prepare("SELECT id, due_day, monthly_fee FROM clients WHERE status='Ativo'").all()
  const { created } = generateChargesForMonth(clients, year, month, referenceMonth)
  if (created > 0) console.log(`[auto-charge] ${created} cobrança(s) gerada(s) para ${referenceMonth}`)
}

// ── Templates de mensagens ────────────────────────────────────────────────────
function buildChargeMessage(contactName) {
  return `Olá, ${contactName}!
Tudo bem?

Passando para lembrar que a mensalidade deste mês, referente às estratégias de marketing da Coneact Food, está próxima do vencimento.
A pontualidade nos ajuda a manter o ritmo acelerado de todas as nossas entregas e planejamentos para a sua marca. 🤝

Caso já tenha realizado o pagamento, por favor, desconsidere este aviso. Se precisar de qualquer ajuda, é só me chamar por aqui!

Obrigado por seguir construindo essa parceria com a gente. 🚀`
}

function buildOverdueMessage(contactName) {
  return `Olá, ${contactName}!

Notamos que a mensalidade deste mês, referente às estratégias de marketing da Coneact Food, está em aberto após o vencimento.

Se o pagamento já foi realizado, por favor, nos envie o comprovante para regularizarmos. Caso contrário, contamos com sua atenção para colocarmos tudo em dia. 🤝

Estamos por aqui para qualquer dúvida ou ajuste. Obrigado pela parceria! 🚀`
}

// ── WhatsApp automation ───────────────────────────────────────────────────────
async function sendChargesBatch(charges, messageType, buildMessage) {
  const today = new Date().toISOString().slice(0, 10)
  for (const charge of charges) {
    const msg = buildMessage(charge.contact_name)
    const logId = crypto.randomUUID()
    try {
      await sendWhatsAppMessage(charge.whatsapp, msg)
      db.prepare(`INSERT INTO message_logs (id,client_id,phone,message_type,status,sent_at,reference_month) VALUES (?,?,?,?,?,?,?)`)
        .run(logId, charge.client_id, charge.whatsapp, messageType, 'sent', today, charge.reference_month)
    } catch (err) {
      db.prepare(`INSERT INTO message_logs (id,client_id,phone,message_type,status,sent_at,error_message,reference_month) VALUES (?,?,?,?,?,?,?,?)`)
        .run(logId, charge.client_id, charge.whatsapp, messageType, 'failed', today, String(err.message), charge.reference_month)
    }
  }
}

async function processPendingCharges() {
  if (!waConnected) return

  const today = new Date().toISOString().slice(0, 10)

  // (A) Lembrete pré-vencimento: 1× no dia anterior ao vencimento. Se o app estiver
  // offline no dia exato, ainda envia em qualquer momento antes do vencimento.
  const preCharges = db.prepare(`
    SELECT c.id as charge_id, c.client_id, c.reference_month, c.due_date,
           cl.contact_name, cl.whatsapp
    FROM client_monthly_charges c
    JOIN clients cl ON cl.id = c.client_id
    WHERE c.paid_at IS NULL AND c.is_pro_bono = 0
      AND date(c.due_date, '-1 day') <= ?
      AND c.due_date > ?
      AND cl.status = 'Ativo'
      AND NOT EXISTS (
        SELECT 1 FROM message_logs ml
        WHERE ml.client_id = c.client_id
          AND ml.reference_month = c.reference_month
          AND ml.message_type = 'monthly_charge'
          AND ml.status = 'sent'
      )
  `).all(today, today)

  // (B) Lembrete pós-vencimento: 1× a partir de 1 dia após o vencimento, enquanto
  // a cobrança continuar em aberto.
  const overdueCharges = db.prepare(`
    SELECT c.id as charge_id, c.client_id, c.reference_month, c.due_date,
           cl.contact_name, cl.whatsapp
    FROM client_monthly_charges c
    JOIN clients cl ON cl.id = c.client_id
    WHERE c.paid_at IS NULL AND c.is_pro_bono = 0
      AND c.due_date < ?
      AND cl.status = 'Ativo'
      AND NOT EXISTS (
        SELECT 1 FROM message_logs ml
        WHERE ml.client_id = c.client_id
          AND ml.reference_month = c.reference_month
          AND ml.message_type = 'monthly_charge_overdue'
          AND ml.status = 'sent'
      )
  `).all(today)

  await sendChargesBatch(preCharges, 'monthly_charge', buildChargeMessage)
  await sendChargesBatch(overdueCharges, 'monthly_charge_overdue', buildOverdueMessage)
}

// ── IPC Handlers ─────────────────────────────────────────────────────────────

// ── Users
ipcMain.handle('users:login', (_, username, password) => {
  const hash = hashPassword(password)
  const user = db.prepare('SELECT * FROM users WHERE username=? AND password_hash=? AND is_active=1').get(username, hash)
  if (!user) return null
  const permsRows = db.prepare('SELECT module, allowed FROM user_permissions WHERE user_id=?').all(user.id)
  const permissions = {}
  permsRows.forEach(r => { permissions[r.module] = Boolean(r.allowed) })
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    is_superadmin: Boolean(user.is_superadmin),
    is_temp_password: Boolean(user.is_temp_password),
    whatsapp: user.whatsapp,
    permissions,
  }
})

ipcMain.handle('users:changePassword', (_, userId, newPassword) => {
  const hash = hashPassword(newPassword)
  db.prepare('UPDATE users SET password_hash=?, is_temp_password=0 WHERE id=?').run(hash, userId)
})

ipcMain.handle('users:sendRecovery', async (_, username) => {
  const user = db.prepare('SELECT * FROM users WHERE username=? AND is_active=1').get(username)
  if (!user || !user.whatsapp) return { success: false, error: 'Usuário não encontrado ou sem WhatsApp cadastrado' }
  const code = String(Math.floor(100000 + Math.random() * 900000))
  recoveryCodes.set(username, { code, expires: Date.now() + 10 * 60 * 1000 })
  try {
    await sendWhatsAppMessage(user.whatsapp, `Seu código de recuperação do Coneact Food é: *${code}*\n\nVálido por 10 minutos. Não compartilhe com ninguém.`)
    return { success: true }
  } catch (err) {
    return { success: false, error: String(err.message) }
  }
})

ipcMain.handle('users:verifyRecovery', (_, username, code, newPassword) => {
  const entry = recoveryCodes.get(username)
  if (!entry || entry.code !== code || Date.now() > entry.expires) return { success: false, error: 'Código inválido ou expirado' }
  const hash = hashPassword(newPassword)
  db.prepare('UPDATE users SET password_hash=?, is_temp_password=0 WHERE username=?').run(hash, username)
  recoveryCodes.delete(username)
  return { success: true }
})

ipcMain.handle('users:all', () =>
  db.prepare('SELECT id,name,username,whatsapp,is_active,is_superadmin,is_temp_password,created_at FROM users ORDER BY name ASC').all()
)

ipcMain.handle('users:save', (_, u) => {
  const existing = db.prepare('SELECT id FROM users WHERE id=?').get(u.id)
  if (existing) {
    db.prepare('UPDATE users SET name=?,username=?,whatsapp=?,is_active=?,is_superadmin=? WHERE id=?')
      .run(u.name, u.username, u.whatsapp ?? null, u.is_active, u.is_superadmin, u.id)
  } else {
    const hash = hashPassword(u.temp_password || 'Coneact@2025')
    db.prepare('INSERT INTO users (id,name,username,password_hash,is_temp_password,whatsapp,is_active,is_superadmin) VALUES (?,?,?,?,1,?,?,?)')
      .run(u.id, u.name, u.username, hash, u.whatsapp ?? null, u.is_active ?? 1, u.is_superadmin ?? 0)
  }
})

ipcMain.handle('users:delete', (_, id) => {
  db.prepare('DELETE FROM user_permissions WHERE user_id=?').run(id)
  db.prepare('DELETE FROM users WHERE id=?').run(id)
})

ipcMain.handle('users:permissions:save', (_, userId, permissions) => {
  const modules = ['dashboard', 'cash', 'financial', 'clients', 'monthlies', 'extra_services', 'employees', 'users', 'whatsapp']
  modules.forEach(mod => {
    const id = crypto.randomUUID()
    db.prepare(`INSERT INTO user_permissions (id,user_id,module,allowed) VALUES (?,?,?,?)
      ON CONFLICT(user_id,module) DO UPDATE SET allowed=excluded.allowed`)
      .run(id, userId, mod, permissions[mod] ? 1 : 0)
  })
})

ipcMain.handle('users:permissions:get', (_, userId) => {
  const rows = db.prepare('SELECT module, allowed FROM user_permissions WHERE user_id=?').all(userId)
  const perms = {}
  rows.forEach(r => { perms[r.module] = Boolean(r.allowed) })
  return perms
})

ipcMain.handle('users:resetPassword', (_, userId, tempPassword) => {
  const hash = hashPassword(tempPassword)
  db.prepare('UPDATE users SET password_hash=?, is_temp_password=1 WHERE id=?').run(hash, userId)
})

// ── Clients
ipcMain.handle('clients:all', () =>
  db.prepare('SELECT * FROM clients ORDER BY COALESCE(NULLIF(display_name,\'\'),company_name) ASC').all()
)

const AUDITED_CLIENT_FIELDS = ['display_name', 'company_name', 'cnpj', 'contact_name', 'whatsapp', 'monthly_fee', 'due_day', 'service_start', 'status']

const saveClientTxn = db.transaction((c) => {
  const before = db.prepare('SELECT * FROM clients WHERE id=?').get(c.id)
  db.prepare(`
    INSERT INTO clients (id,display_name,company_name,cnpj,contact_name,whatsapp,monthly_fee,due_day,service_start,status,photo_path)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      display_name=excluded.display_name, company_name=excluded.company_name, cnpj=excluded.cnpj,
      contact_name=excluded.contact_name, whatsapp=excluded.whatsapp, monthly_fee=excluded.monthly_fee,
      due_day=excluded.due_day, service_start=excluded.service_start, status=excluded.status, photo_path=excluded.photo_path
  `).run(c.id, c.display_name || null, c.company_name, c.cnpj ?? null, c.contact_name, c.whatsapp,
    c.monthly_fee, c.due_day, c.service_start, c.status, c.photo_path ?? null)

  if (!before) {
    db.prepare('INSERT INTO audit_log (entity_type,entity_id,action,changes) VALUES (?,?,?,?)')
      .run('client', c.id, 'create', JSON.stringify({ display_name: c.display_name, company_name: c.company_name }))
  } else {
    const diff = {}
    for (const f of AUDITED_CLIENT_FIELDS) {
      const oldVal = before[f] ?? null
      const newVal = (c[f] === '' ? null : c[f] ?? null)
      if (oldVal !== newVal) diff[f] = { from: oldVal, to: newVal }
    }
    if (Object.keys(diff).length > 0) {
      db.prepare('INSERT INTO audit_log (entity_type,entity_id,action,changes) VALUES (?,?,?,?)')
        .run('client', c.id, 'update', JSON.stringify(diff))
    }
  }
})
ipcMain.handle('clients:save', (_, c) => saveClientTxn(c))

ipcMain.handle('clients:auditLog', (_, clientId) =>
  db.prepare('SELECT * FROM audit_log WHERE entity_type=? AND entity_id=? ORDER BY created_at DESC LIMIT 50').all('client', clientId)
)

const deleteClientTxn = db.transaction((id) => {
  const before = db.prepare('SELECT display_name, company_name FROM clients WHERE id=?').get(id)
  db.prepare('DELETE FROM client_monthly_charges WHERE client_id=?').run(id)
  db.prepare('DELETE FROM message_logs WHERE client_id=?').run(id)
  db.prepare('DELETE FROM clients WHERE id=?').run(id)
  if (before) {
    db.prepare('INSERT INTO audit_log (entity_type,entity_id,action,changes) VALUES (?,?,?,?)')
      .run('client', id, 'delete', JSON.stringify({ display_name: before.display_name, company_name: before.company_name }))
  }
})
ipcMain.handle('clients:delete', (_, id) => deleteClientTxn(id))

ipcMain.handle('clients:pickPhoto', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Selecionar foto do cliente',
    filters: [{ name: 'Imagens', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    properties: ['openFile'],
  })
  if (result.canceled || !result.filePaths[0]) return null
  const src = result.filePaths[0]
  const ext = path.extname(src)
  const dir = path.join(app.getPath('userData'), 'photos')
  fs.mkdirSync(dir, { recursive: true })
  const dest = path.join(dir, `${Date.now()}${ext}`)
  fs.copyFileSync(src, dest)
  return dest
})

// ── Monthly Charges
ipcMain.handle('charges:all', () =>
  db.prepare('SELECT * FROM client_monthly_charges ORDER BY due_date DESC').all()
)

ipcMain.handle('charges:generate', (_, clientId, referenceMonth) => {
  const client = db.prepare('SELECT * FROM clients WHERE id=?').get(clientId)
  if (!client) return { success: false, error: 'Cliente não encontrado' }
  const existing = db.prepare('SELECT id FROM client_monthly_charges WHERE client_id=? AND reference_month=?').get(clientId, referenceMonth)
  if (existing) return { success: false, error: 'Cobrança já existe para este mês' }
  const [year, month] = referenceMonth.split('-').map(Number)
  const dueDay = Math.min(client.due_day, new Date(year, month, 0).getDate())
  const dueDate = `${year}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`
  const id = crypto.randomUUID()
  db.prepare('INSERT INTO client_monthly_charges (id,client_id,reference_month,due_date,amount) VALUES (?,?,?,?,?)')
    .run(id, clientId, referenceMonth, dueDate, client.monthly_fee)
  return { success: true, id }
})

ipcMain.handle('charges:generateBulk', (_, referenceMonth) => {
  const clients = db.prepare("SELECT id, due_day, monthly_fee FROM clients WHERE status='Ativo'").all()
  const [year, month] = referenceMonth.split('-').map(Number)
  return generateChargesForMonth(clients, year, month, referenceMonth)
})

const payChargeTxn = db.transaction((chargeId, paidAt) => {
  const charge = db.prepare('SELECT * FROM client_monthly_charges WHERE id=?').get(chargeId)
  if (!charge) return
  const client = db.prepare('SELECT display_name, company_name FROM clients WHERE id=?').get(charge.client_id)
  const clientName = client?.display_name || client?.company_name || ''
  const movId = db.prepare(`
    INSERT INTO movements (description,amount,type,date,source_type,source_id,badge)
    VALUES (?,?,?,?,?,?,?)
  `).run(
    `Mensalidade ${charge.reference_month} — ${clientName}`,
    charge.amount, 'Entrada', paidAt, 'Mensalidade', chargeId, 'Mensalidade'
  ).lastInsertRowid
  db.prepare('UPDATE client_monthly_charges SET paid_at=?, movement_id=? WHERE id=?').run(paidAt, movId, chargeId)
})
ipcMain.handle('charges:pay', (_, chargeId, paidAt) => payChargeTxn(chargeId, paidAt))

ipcMain.handle('charges:proBono', (_, chargeId) => {
  db.prepare('UPDATE client_monthly_charges SET is_pro_bono=1, paid_at=NULL, movement_id=NULL WHERE id=?').run(chargeId)
})

ipcMain.handle('charges:unproBono', (_, chargeId) => {
  db.prepare('UPDATE client_monthly_charges SET is_pro_bono=0 WHERE id=?').run(chargeId)
})

ipcMain.handle('charges:delete', (_, chargeId) => {
  const charge = db.prepare('SELECT movement_id FROM client_monthly_charges WHERE id=?').get(chargeId)
  if (charge?.movement_id) db.prepare('DELETE FROM movements WHERE id=?').run(charge.movement_id)
  db.prepare('DELETE FROM client_monthly_charges WHERE id=?').run(chargeId)
})

// ── Extra Service Types
ipcMain.handle('serviceTypes:all', () =>
  db.prepare('SELECT * FROM extra_service_types ORDER BY name ASC').all()
)

ipcMain.handle('serviceTypes:save', (_, t) => {
  db.prepare(`
    INSERT INTO extra_service_types (id,name,unit_price,is_active) VALUES (?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, unit_price=excluded.unit_price, is_active=excluded.is_active
  `).run(t.id, t.name, t.unit_price, t.is_active ?? 1)
})

ipcMain.handle('serviceTypes:delete', (_, id) =>
  db.prepare('DELETE FROM extra_service_types WHERE id=?').run(id)
)

// ── Extra Orders
ipcMain.handle('orders:all', () => {
  const orders = db.prepare('SELECT * FROM extra_orders ORDER BY created_at DESC').all()
  const payments = db.prepare('SELECT * FROM extra_order_payments ORDER BY paid_at ASC').all()
  return { orders, payments }
})

ipcMain.handle('orders:save', (_, o) => {
  db.prepare(`
    INSERT INTO extra_orders (id,client_id,service_type_id,quantity,unit_price,total_value,paid_amount,status,notes,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      client_id=excluded.client_id, service_type_id=excluded.service_type_id,
      quantity=excluded.quantity, unit_price=excluded.unit_price, total_value=excluded.total_value,
      paid_amount=excluded.paid_amount, status=excluded.status, notes=excluded.notes, updated_at=excluded.updated_at
  `).run(o.id, o.client_id, o.service_type_id, o.quantity, o.unit_price, o.total_value,
    o.paid_amount ?? 0, o.status, o.notes ?? null, new Date().toISOString().slice(0, 10))
})

const deleteOrderTxn = db.transaction((id) => {
  db.prepare("DELETE FROM movements WHERE source_id=? AND source_type='Pedido Extra'").run(id)
  db.prepare('DELETE FROM extra_order_payments WHERE order_id=?').run(id)
  db.prepare('DELETE FROM extra_orders WHERE id=?').run(id)
})
ipcMain.handle('orders:delete', (_, id) => deleteOrderTxn(id))

const addOrderPaymentTxn = db.transaction((orderId, amount, paidAt) => {
  const paymentId = crypto.randomUUID()
  db.prepare('INSERT INTO extra_order_payments (id,order_id,amount,paid_at) VALUES (?,?,?,?)')
    .run(paymentId, orderId, amount, paidAt)
  const order = db.prepare('SELECT * FROM extra_orders WHERE id=?').get(orderId)
  const newPaid = (order.paid_amount || 0) + amount
  const newStatus = (newPaid >= order.total_value && order.status !== 'Cancelado') ? 'Concluído' : order.status
  db.prepare('UPDATE extra_orders SET paid_amount=?, status=?, updated_at=? WHERE id=?')
    .run(newPaid, newStatus, paidAt, orderId)
  const client = db.prepare('SELECT display_name, company_name FROM clients WHERE id=?').get(order.client_id)
  const clientName = client?.display_name || client?.company_name || ''
  const serviceType = db.prepare('SELECT name FROM extra_service_types WHERE id=?').get(order.service_type_id)
  db.prepare(`INSERT INTO movements (description,amount,type,date,source_type,source_id,badge) VALUES (?,?,?,?,?,?,?)`)
    .run(
      `Pedido Extra — ${serviceType?.name ?? ''} — ${clientName}`,
      amount, 'Entrada', paidAt, 'Pedido Extra', orderId, 'Pedido Extra'
    )
  return { paymentId, newPaid, newStatus, updatedAt: paidAt }
})
ipcMain.handle('orders:addPayment', (_, orderId, amount, paidAt) => addOrderPaymentTxn(orderId, amount, paidAt))

ipcMain.handle('orders:updateStatus', (_, id, status) =>
  db.prepare('UPDATE extra_orders SET status=?, updated_at=? WHERE id=?').run(status, new Date().toISOString().slice(0, 10), id)
)

// ── Employees
ipcMain.handle('employees:all', () =>
  db.prepare('SELECT * FROM employees ORDER BY name ASC').all()
)

ipcMain.handle('employees:save', (_, e) => {
  db.prepare(`
    INSERT INTO employees (id,name,role,whatsapp,payment_type,monthly_salary,payment_day_1,payment_day_2,hired_at,is_active,photo_path)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, role=excluded.role, whatsapp=excluded.whatsapp,
      payment_type=excluded.payment_type, monthly_salary=excluded.monthly_salary,
      payment_day_1=excluded.payment_day_1, payment_day_2=excluded.payment_day_2,
      hired_at=excluded.hired_at, is_active=excluded.is_active, photo_path=excluded.photo_path
  `).run(e.id, e.name, e.role ?? null, e.whatsapp ?? null, e.payment_type, e.monthly_salary,
    e.payment_day_1, e.payment_day_2 ?? null, e.hired_at, e.is_active, e.photo_path ?? null)
})

ipcMain.handle('employees:delete', (_, id) =>
  db.prepare('DELETE FROM employees WHERE id=?').run(id)
)

ipcMain.handle('employees:pickPhoto', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Selecionar foto do funcionário',
    filters: [{ name: 'Imagens', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
    properties: ['openFile'],
  })
  if (result.canceled || !result.filePaths[0]) return null
  const src = result.filePaths[0]
  const ext = path.extname(src)
  const dir = path.join(app.getPath('userData'), 'photos')
  fs.mkdirSync(dir, { recursive: true })
  const dest = path.join(dir, `${Date.now()}${ext}`)
  fs.copyFileSync(src, dest)
  return dest
})

// ── Salary Payments
ipcMain.handle('salaryPayments:all', () =>
  db.prepare('SELECT * FROM salary_payments ORDER BY payment_date DESC').all()
)

const registerSalaryPaymentTxn = db.transaction((p) => {
  const id = crypto.randomUUID()
  const employee = db.prepare('SELECT name FROM employees WHERE id=?').get(p.employee_id)
  const movId = db.prepare(`INSERT INTO movements (description,amount,type,date,source_type,source_id,badge) VALUES (?,?,?,?,?,?,?)`)
    .run(
      `Pagamento Salarial — ${employee?.name ?? ''} (${p.reference_period})`,
      p.amount, 'Saida', p.payment_date, 'Pagamento Salarial', id, 'Pagamento Salarial'
    ).lastInsertRowid
  db.prepare('INSERT INTO salary_payments (id,employee_id,amount,payment_date,reference_period,movement_id,receipt_path) VALUES (?,?,?,?,?,?,?)')
    .run(id, p.employee_id, p.amount, p.payment_date, p.reference_period, movId, p.receipt_path ?? null)
  return id
})
ipcMain.handle('salaryPayments:register', (_, p) => ({ id: registerSalaryPaymentTxn(p) }))

const deleteSalaryPaymentTxn = db.transaction((id) => {
  const sp = db.prepare('SELECT movement_id FROM salary_payments WHERE id=?').get(id)
  if (sp?.movement_id) db.prepare('DELETE FROM movements WHERE id=?').run(sp.movement_id)
  db.prepare('DELETE FROM salary_payments WHERE id=?').run(id)
})
ipcMain.handle('salaryPayments:delete', (_, id) => deleteSalaryPaymentTxn(id))

ipcMain.handle('salaryPayments:pickReceipt', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Comprovante', extensions: ['jpg', 'jpeg', 'png', 'pdf'] }] })
  if (result.canceled || !result.filePaths[0]) return null
  const src = result.filePaths[0]
  const ext = path.extname(src)
  const dir = path.join(app.getPath('userData'), 'receipts')
  fs.mkdirSync(dir, { recursive: true })
  const dest = path.join(dir, `${Date.now()}${ext}`)
  fs.copyFileSync(src, dest)
  return dest
})

ipcMain.handle('salaryPayments:openReceipt', (_, filePath) => {
  shell.openPath(filePath)
})

// ── Movements
ipcMain.handle('movements:all', () =>
  db.prepare('SELECT * FROM movements ORDER BY date DESC, id DESC').all()
)

ipcMain.handle('movements:add', (_, m) => {
  const info = db.prepare('INSERT INTO movements (description,amount,type,date,source_type,source_id,badge) VALUES (?,?,?,?,?,?,?)')
    .run(m.description, m.amount, m.type, m.date, m.source_type ?? null, m.source_id ?? null, m.badge ?? 'Manual')
  return { id: Number(info.lastInsertRowid) }
})

ipcMain.handle('movements:update', (_, m) =>
  db.prepare('UPDATE movements SET description=?,amount=?,type=?,date=? WHERE id=? AND source_type IS NULL')
    .run(m.description, m.amount, m.type, m.date, m.id)
)

ipcMain.handle('movements:delete', (_, id) => {
  const mov = db.prepare('SELECT source_type, source_id FROM movements WHERE id=?').get(id)
  if (mov?.source_type === 'Mensalidade') {
    db.prepare('UPDATE client_monthly_charges SET paid_at=NULL, movement_id=NULL WHERE movement_id=?').run(id)
  }
  db.prepare('DELETE FROM movements WHERE id=?').run(id)
})

// ── WhatsApp (Baileys)
ipcMain.handle('whatsapp:getStatus', () => ({
  connected: waConnected,
  qr: waQR,
  phone: waPhone,
}))

ipcMain.handle('whatsapp:disconnect', async () => {
  try {
    if (waSocket) {
      await waSocket.logout().catch(() => { })
      waSocket = null
    }
    waConnected = false
    waQR = null
    waPhone = null
    const sessionDir = path.join(app.getPath('userData'), 'whatsapp-session')
    if (fs.existsSync(sessionDir)) fs.rmSync(sessionDir, { recursive: true, force: true })
    // Reinicia para gerar novo QR
    setTimeout(() => initWhatsApp().catch(console.error), 1000)
    return { success: true }
  } catch (err) {
    return { success: false, error: String(err.message) }
  }
})

ipcMain.handle('whatsapp:sendTest', async (_, phone, message) => {
  try {
    await sendWhatsAppMessage(phone, message)
    return { success: true }
  } catch (err) {
    return { success: false, error: String(err.message) }
  }
})

ipcMain.handle('whatsapp:sendManual', async (_, chargeId) => {
  const charge = db.prepare('SELECT * FROM client_monthly_charges WHERE id=?').get(chargeId)
  if (!charge) return { success: false, error: 'Cobrança não encontrada' }
  const client = db.prepare('SELECT * FROM clients WHERE id=?').get(charge.client_id)
  if (!client) return { success: false, error: 'Cliente não encontrado' }
  const msg = buildChargeMessage(client.contact_name)
  try {
    await sendWhatsAppMessage(client.whatsapp, msg)
    const logId = crypto.randomUUID()
    const today = new Date().toISOString().slice(0, 10)
    db.prepare('INSERT INTO message_logs (id,client_id,phone,message_type,status,sent_at,reference_month) VALUES (?,?,?,?,?,?,?)')
      .run(logId, client.id, client.whatsapp, 'monthly_charge_manual', 'sent', today, charge.reference_month)
    return { success: true }
  } catch (err) {
    return { success: false, error: String(err.message) }
  }
})

ipcMain.handle('whatsapp:logs:all', () =>
  db.prepare('SELECT ml.*, COALESCE(NULLIF(c.display_name,\'\'),c.company_name) as company_name FROM message_logs ml LEFT JOIN clients c ON c.id=ml.client_id ORDER BY ml.sent_at DESC').all()
)

// ── Settings
ipcMain.handle('settings:get', (_, key) => {
  const row = db.prepare('SELECT value FROM settings WHERE key=?').get(key)
  return row ? row.value : null
})

ipcMain.handle('settings:set', (_, key, value) =>
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value)
)

// ── App utilities
ipcMain.handle('app:dataPath', () => app.getPath('userData'))
const MAX_BACKUPS = 3
const backupsDir = path.join(app.getPath('userData'), 'backups')

function pruneBackups() {
  if (!fs.existsSync(backupsDir)) return
  const files = fs.readdirSync(backupsDir)
    .filter(f => f.startsWith('coneact-backup-') && f.endsWith('.db'))
    .sort()
  if (files.length > MAX_BACKUPS) {
    files.slice(0, files.length - MAX_BACKUPS).forEach(f => {
      try { fs.unlinkSync(path.join(backupsDir, f)) } catch { }
    })
  }
}

function writeBackupFile() {
  fs.mkdirSync(backupsDir, { recursive: true })
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const dest = path.join(backupsDir, `coneact-backup-${ts}.db`)
  fs.copyFileSync(dbPath, dest)
  pruneBackups()
  return dest
}

ipcMain.handle('app:backup', () => {
  try {
    const dest = writeBackupFile()
    return { success: true, path: dest }
  } catch (err) {
    return { success: false, error: String(err.message) }
  }
})

ipcMain.handle('app:lastAutoBackup', () => {
  try {
    if (!fs.existsSync(backupsDir)) return null
    const files = fs.readdirSync(backupsDir)
      .filter(f => f.startsWith('coneact-backup-') && f.endsWith('.db'))
      .sort()
    if (files.length === 0) return null
    const last = files[files.length - 1]
    return last.replace('coneact-backup-', '').replace('.db', '').slice(0, 10)
  } catch { return null }
})

ipcMain.handle('app:openBackupsFolder', () => {
  fs.mkdirSync(backupsDir, { recursive: true })
  shell.openPath(backupsDir)
})

ipcMain.handle('shell:open', (_, filePath) => shell.openPath(filePath))
ipcMain.handle('shell:openURL', (_, url) => shell.openExternal(url))

// ── PDF (fechamento do mês) — renderiza o HTML numa janela oculta e gera o PDF
ipcMain.handle('pdf:generateClosing', async (_, { html, defaultFileName }) => {
  let pdfWin = null
  let tmpPath = null
  try {
    tmpPath = path.join(app.getPath('temp'), `coneact-fechamento-${Date.now()}.html`)
    fs.writeFileSync(tmpPath, html, 'utf8')

    pdfWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
    await pdfWin.loadFile(tmpPath)

    const data = await pdfWin.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
    })

    const result = await dialog.showSaveDialog(win, {
      title: 'Salvar fechamento do mês',
      defaultPath: defaultFileName || 'Fechamento.pdf',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (result.canceled || !result.filePath) return { canceled: true }

    fs.writeFileSync(result.filePath, data)
    shell.openPath(result.filePath)
    return { success: true, path: result.filePath }
  } catch (err) {
    return { success: false, error: String(err?.message ?? err) }
  } finally {
    if (pdfWin && !pdfWin.isDestroyed()) pdfWin.destroy()
    if (tmpPath) { try { fs.unlinkSync(tmpPath) } catch { } }
  }
})

// ── Updates
ipcMain.handle('updates:version', () => app.getVersion())
ipcMain.handle('updates:check', () => { if (!isDev) autoUpdater.checkForUpdates().catch(() => { }) })
ipcMain.handle('updates:install', () => autoUpdater.quitAndInstall(false, true))

// ── Auto-backup (mesmo destino que o manual; rotaciona em 3 arquivos)
function performAutoBackup() {
  try {
    // Não duplicar se já tem backup de hoje
    fs.mkdirSync(backupsDir, { recursive: true })
    const today = new Date().toISOString().slice(0, 10)
    const existsToday = fs.readdirSync(backupsDir).some(f =>
      f.startsWith(`coneact-backup-${today}`) && f.endsWith('.db')
    )
    if (existsToday) return
    writeBackupFile()
  } catch (err) {
    console.error('Auto-backup failed:', err)
  }
}

// ── Window ───────────────────────────────────────────────────────────────────
let win

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#EFE7DD',
    icon: path.join(__dirname, '../public/logo-exec.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#1A1A1A',
      symbolColor: '#EFE7DD',
      height: 40,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (isDev) {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools()
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

app.whenReady().then(() => {
  // Restringe localfile:// a subpastas de userData (photos/, receipts/)
  const allowedRoots = [
    path.resolve(app.getPath('userData'), 'photos'),
    path.resolve(app.getPath('userData'), 'receipts'),
  ]
  protocol.registerFileProtocol('localfile', (request, callback) => {
    try {
      const requested = decodeURIComponent(request.url.replace('localfile://', ''))
      const resolved = path.resolve(requested)
      const ok = allowedRoots.some(root => resolved === root || resolved.startsWith(root + path.sep))
      if (!ok) {
        console.warn('[localfile] blocked path outside allowed roots:', resolved)
        return callback({ error: -6 }) // FILE_NOT_FOUND
      }
      callback({ path: resolved })
    } catch (err) {
      console.error('[localfile] error:', err)
      callback({ error: -2 })
    }
  })

  createWindow()
  performAutoBackup()
  setInterval(performAutoBackup, 24 * 60 * 60 * 1000)

  // Gera cobranças do mês corrente para clientes ativos sem cobrança ainda
  autoGenerateMonthlyCharges()
  setInterval(autoGenerateMonthlyCharges, 24 * 60 * 60 * 1000)

  // Inicia WhatsApp somente após a tela de login estar pintada e interativa
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => initWhatsApp().catch(err => console.error('WhatsApp init error:', err)), 500)
  })
  // Re-processa pendências a cada 12h caso já esteja conectado
  setInterval(() => processPendingCharges().catch(console.error), 12 * 60 * 60 * 1000)

  if (!isDev) {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true

    autoUpdater.on('update-available', info => win?.webContents.send('update:available', info))
    autoUpdater.on('download-progress', progress => win?.webContents.send('update:progress', progress))
    autoUpdater.on('update-downloaded', info => win?.webContents.send('update:downloaded', info))
    autoUpdater.on('error', err => win?.webContents.send('update:error', String(err)))

    setTimeout(() => autoUpdater.checkForUpdates().catch(() => { }), 5000)
  }
})

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
