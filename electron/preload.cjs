const { contextBridge, ipcRenderer } = require('electron')

// Rastreador global de IPC em voo (para a barra de loading)
let pending = 0
const subscribers = new Set()
function notifyLoading() {
  for (const cb of subscribers) {
    try { cb(pending) } catch {}
  }
}

// Registro de listeners por ID (contextBridge não permite retornar funções como unsubscribe)
let nextHandlerId = 0
const handlerRegistry = new Map()
function registerHandler(channel, handler) {
  const id = ++nextHandlerId
  handlerRegistry.set(id, { channel, handler })
  ipcRenderer.on(channel, handler)
  return id
}
function unregisterHandler(id) {
  const entry = handlerRegistry.get(id)
  if (!entry) return
  ipcRenderer.removeListener(entry.channel, entry.handler)
  handlerRegistry.delete(id)
}

function wrapApiObject(obj) {
  if (!obj || typeof obj !== 'object') return obj
  const wrapped = {}
  for (const k of Object.keys(obj)) {
    const v = obj[k]
    if (typeof v === 'function') {
      wrapped[k] = (...args) => {
        const result = v(...args)
        if (result && typeof result.then === 'function') {
          pending++; notifyLoading()
          return result.finally(() => { pending--; notifyLoading() })
        }
        return result
      }
    } else if (v && typeof v === 'object') {
      wrapped[k] = wrapApiObject(v)
    } else {
      wrapped[k] = v
    }
  }
  return wrapped
}

const rawApi = ({
  // Users
  users: {
    login:            (username, password)         => ipcRenderer.invoke('users:login', username, password),
    changePassword:   (userId, newPassword)        => ipcRenderer.invoke('users:changePassword', userId, newPassword),
    sendRecovery:     (username)                   => ipcRenderer.invoke('users:sendRecovery', username),
    verifyRecovery:   (username, code, newPwd)     => ipcRenderer.invoke('users:verifyRecovery', username, code, newPwd),
    all:              ()                           => ipcRenderer.invoke('users:all'),
    save:             (u)                          => ipcRenderer.invoke('users:save', u),
    delete:           (id)                         => ipcRenderer.invoke('users:delete', id),
    resetPassword:    (userId, tempPwd)            => ipcRenderer.invoke('users:resetPassword', userId, tempPwd),
    permissions: {
      get:  (userId)              => ipcRenderer.invoke('users:permissions:get', userId),
      save: (userId, permissions) => ipcRenderer.invoke('users:permissions:save', userId, permissions),
    },
  },

  // Clients
  clients: {
    all:       ()    => ipcRenderer.invoke('clients:all'),
    save:      (c)   => ipcRenderer.invoke('clients:save', c),
    delete:    (id)  => ipcRenderer.invoke('clients:delete', id),
    pickPhoto: ()    => ipcRenderer.invoke('clients:pickPhoto'),
    auditLog:  (id)  => ipcRenderer.invoke('clients:auditLog', id),
  },

  // Monthly Charges
  charges: {
    all:          ()                           => ipcRenderer.invoke('charges:all'),
    generate:     (clientId, referenceMonth)   => ipcRenderer.invoke('charges:generate', clientId, referenceMonth),
    generateBulk: (referenceMonth)             => ipcRenderer.invoke('charges:generateBulk', referenceMonth),
    pay:          (chargeId, paidAt)           => ipcRenderer.invoke('charges:pay', chargeId, paidAt),
    proBono:      (chargeId)                   => ipcRenderer.invoke('charges:proBono', chargeId),
    unproBono:    (chargeId)                   => ipcRenderer.invoke('charges:unproBono', chargeId),
    delete:       (chargeId)                   => ipcRenderer.invoke('charges:delete', chargeId),
  },

  // Extra Service Types
  serviceTypes: {
    all:    ()    => ipcRenderer.invoke('serviceTypes:all'),
    save:   (t)   => ipcRenderer.invoke('serviceTypes:save', t),
    delete: (id)  => ipcRenderer.invoke('serviceTypes:delete', id),
  },

  // Extra Orders
  orders: {
    all:          ()                               => ipcRenderer.invoke('orders:all'),
    save:         (o)                             => ipcRenderer.invoke('orders:save', o),
    delete:       (id)                             => ipcRenderer.invoke('orders:delete', id),
    addPayment:   (orderId, amount, paidAt) => ipcRenderer.invoke('orders:addPayment', orderId, amount, paidAt),
    updateStatus: (id, status)                     => ipcRenderer.invoke('orders:updateStatus', id, status),
  },

  // Employees
  employees: {
    all:       ()    => ipcRenderer.invoke('employees:all'),
    save:      (e)   => ipcRenderer.invoke('employees:save', e),
    delete:    (id)  => ipcRenderer.invoke('employees:delete', id),
    pickPhoto: ()    => ipcRenderer.invoke('employees:pickPhoto'),
  },

  // Salary Payments
  salaryPayments: {
    all:         ()         => ipcRenderer.invoke('salaryPayments:all'),
    register:    (p)        => ipcRenderer.invoke('salaryPayments:register', p),
    delete:      (id)       => ipcRenderer.invoke('salaryPayments:delete', id),
    pickReceipt: ()         => ipcRenderer.invoke('salaryPayments:pickReceipt'),
    openReceipt: (filePath) => ipcRenderer.invoke('salaryPayments:openReceipt', filePath),
  },

  // Movements
  movements: {
    all:    ()    => ipcRenderer.invoke('movements:all'),
    add:    (m)   => ipcRenderer.invoke('movements:add', m),
    update: (m)   => ipcRenderer.invoke('movements:update', m),
    delete: (id)  => ipcRenderer.invoke('movements:delete', id),
  },

  // WhatsApp (Baileys embutido)
  whatsapp: {
    getStatus:  ()                 => ipcRenderer.invoke('whatsapp:getStatus'),
    disconnect: ()                 => ipcRenderer.invoke('whatsapp:disconnect'),
    sendTest:   (phone, message)   => ipcRenderer.invoke('whatsapp:sendTest', phone, message),
    sendManual: (chargeId)         => ipcRenderer.invoke('whatsapp:sendManual', chargeId),
    logs:       { all: ()         => ipcRenderer.invoke('whatsapp:logs:all') },
    onQR:       (cb) => registerHandler('whatsapp:qr',     (_, qr)     => cb(qr)),
    onStatus:   (cb) => registerHandler('whatsapp:status', (_, status) => cb(status)),
    off:        (id) => unregisterHandler(id),
  },

  // Settings
  settings: {
    get: (key)         => ipcRenderer.invoke('settings:get', key),
    set: (key, value)  => ipcRenderer.invoke('settings:set', key, value),
  },

  // App utilities
  app: {
    dataPath:          () => ipcRenderer.invoke('app:dataPath'),
    backup:            () => ipcRenderer.invoke('app:backup'),
    lastAutoBackup:    () => ipcRenderer.invoke('app:lastAutoBackup'),
    openBackupsFolder: () => ipcRenderer.invoke('app:openBackupsFolder'),
  },

  // Updates
  updates: {
    version:      () => ipcRenderer.invoke('updates:version'),
    check:        () => ipcRenderer.invoke('updates:check'),
    install:      () => ipcRenderer.invoke('updates:install'),
    onAvailable:  (cb) => registerHandler('update:available',  (_, info)     => cb(info)),
    onProgress:   (cb) => registerHandler('update:progress',   (_, progress) => cb(progress)),
    onDownloaded: (cb) => registerHandler('update:downloaded', (_, info)     => cb(info)),
    onError:      (cb) => registerHandler('update:error',      (_, msg)      => cb(msg)),
    off:          (id) => unregisterHandler(id),
  },

  // Shell
  shell: {
    open:    (path) => ipcRenderer.invoke('shell:open', path),
    openURL: (url)  => ipcRenderer.invoke('shell:openURL', url),
  },

  // PDF
  pdf: {
    generateClosing: (payload) => ipcRenderer.invoke('pdf:generateClosing', payload),
  },
})

contextBridge.exposeInMainWorld('api', wrapApiObject(rawApi))

contextBridge.exposeInMainWorld('apiLoading', {
  subscribe: (cb) => {
    subscribers.add(cb)
    cb(pending)
  },
  unsubscribe: (cb) => subscribers.delete(cb),
})
