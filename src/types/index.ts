export interface LoggedUser {
  id: string
  name: string
  username: string
  is_superadmin: boolean
  is_temp_password: boolean
  whatsapp: string | null
  permissions: UserPermissions
}

export interface UserPermissions {
  dashboard?: boolean
  cash?: boolean
  financial?: boolean
  clients?: boolean
  monthlies?: boolean
  extra_services?: boolean
  employees?: boolean
  users?: boolean
  whatsapp?: boolean
}

export interface UserRecord {
  id: string
  name: string
  username: string
  whatsapp: string | null
  is_active: number
  is_superadmin: number
  is_temp_password: number
  created_at: string
}

export interface Client {
  id: string
  display_name: string | null
  company_name: string
  cnpj: string | null
  contact_name: string
  whatsapp: string
  monthly_fee: number
  due_day: number
  service_start: string
  status: 'Ativo' | 'Inativo' | 'Suspenso'
  photo_path: string | null
  created_at: string
}

export interface ClientMonthlyCharge {
  id: string
  client_id: string
  reference_month: string
  due_date: string
  amount: number
  paid_at: string | null
  is_pro_bono: number
  movement_id: number | null
  created_at: string
}

export interface ExtraServiceType {
  id: string
  name: string
  unit_price: number
  is_active: number
  created_at: string
}

export type OrderStatus = 'A fazer' | 'Em execução' | 'Homologação' | 'Em produção' | 'Entrega' | 'Concluído' | 'Cancelado'

export interface ExtraOrder {
  id: string
  client_id: string
  service_type_id: string
  quantity: number
  unit_price: number
  total_value: number
  paid_amount: number
  status: OrderStatus
  notes: string | null
  created_at: string
  updated_at: string
}

export interface ExtraOrderPayment {
  id: string
  order_id: string
  amount: number
  paid_at: string
  created_at: string
}

export type PaymentType = 'monthly' | 'biweekly'

export interface Employee {
  id: string
  name: string
  role: string | null
  whatsapp: string | null
  payment_type: PaymentType
  monthly_salary: number
  payment_day_1: number
  payment_day_2: number | null
  hired_at: string
  is_active: number
  photo_path: string | null
  created_at: string
}

export interface SalaryPayment {
  id: string
  employee_id: string
  amount: number
  payment_date: string
  reference_period: string
  movement_id: number | null
  receipt_path: string | null
  created_at: string
}

export type MovementBadge = 'Mensalidade' | 'Pedido Extra' | 'Pagamento Salarial' | 'Manual'

export interface Movement {
  id: number
  description: string
  amount: number
  type: 'Entrada' | 'Saida'
  date: string
  source_type: MovementBadge | null
  source_id: string | null
  badge: MovementBadge | null
  created_at: string
}

export interface AuditEntry {
  id: number
  entity_type: string
  entity_id: string
  action: 'create' | 'update' | 'delete'
  changes: string | null
  created_at: string
}

export interface MessageLog {
  id: string
  client_id: string | null
  company_name: string | null
  phone: string
  message_type: string
  status: 'sent' | 'failed'
  sent_at: string
  error_message: string | null
  reference_month: string | null
  created_at: string
}

export type Page =
  | 'home'
  | 'cash'
  | 'financial'
  | 'clients'
  | 'monthlies'
  | 'extra_services'
  | 'employees'
  | 'users'
  | 'whatsapp'

declare global {
  interface Window {
    api: {
      users: {
        login: (username: string, password: string) => Promise<LoggedUser | null>
        changePassword: (userId: string, newPassword: string) => Promise<void>
        sendRecovery: (username: string) => Promise<{ success: boolean; error?: string }>
        verifyRecovery: (username: string, code: string, newPwd: string) => Promise<{ success: boolean; error?: string }>
        all: () => Promise<UserRecord[]>
        save: (u: Partial<UserRecord> & { id: string; temp_password?: string }) => Promise<void>
        delete: (id: string) => Promise<void>
        resetPassword: (userId: string, tempPwd: string) => Promise<void>
        permissions: {
          get: (userId: string) => Promise<UserPermissions>
          save: (userId: string, permissions: UserPermissions) => Promise<void>
        }
      }
      clients: {
        all: () => Promise<Client[]>
        save: (c: Client) => Promise<void>
        delete: (id: string) => Promise<void>
        pickPhoto: () => Promise<string | null>
        auditLog: (id: string) => Promise<AuditEntry[]>
      }
      charges: {
        all: () => Promise<ClientMonthlyCharge[]>
        generate: (clientId: string, referenceMonth: string) => Promise<{ success: boolean; id?: string; error?: string }>
        generateBulk: (referenceMonth: string) => Promise<{ created: number; skipped: number }>
        pay: (chargeId: string, paidAt: string) => Promise<void>
        proBono: (chargeId: string) => Promise<void>
        unproBono: (chargeId: string) => Promise<void>
        delete: (chargeId: string) => Promise<void>
      }
      serviceTypes: {
        all: () => Promise<ExtraServiceType[]>
        save: (t: ExtraServiceType) => Promise<void>
        delete: (id: string) => Promise<void>
      }
      orders: {
        all: () => Promise<{ orders: ExtraOrder[]; payments: ExtraOrderPayment[] }>
        save: (o: ExtraOrder) => Promise<void>
        delete: (id: string) => Promise<void>
        addPayment: (orderId: string, amount: number, paidAt: string) => Promise<{ paymentId: string; newPaid: number; newStatus: OrderStatus; updatedAt: string }>
        updateStatus: (id: string, status: OrderStatus) => Promise<void>
      }
      employees: {
        all: () => Promise<Employee[]>
        save: (e: Employee) => Promise<void>
        delete: (id: string) => Promise<void>
        pickPhoto: () => Promise<string | null>
      }
      salaryPayments: {
        all: () => Promise<SalaryPayment[]>
        register: (p: Omit<SalaryPayment, 'id' | 'movement_id' | 'created_at'>) => Promise<{ id: string }>
        delete: (id: string) => Promise<void>
        pickReceipt: () => Promise<string | null>
        openReceipt: (path: string) => Promise<void>
      }
      movements: {
        all: () => Promise<Movement[]>
        add: (m: Omit<Movement, 'id' | 'created_at'>) => Promise<{ id: number }>
        update: (m: Partial<Movement> & { id: number }) => Promise<void>
        delete: (id: number) => Promise<void>
      }
      whatsapp: {
        getStatus: () => Promise<{ connected: boolean; qr: string | null; phone: string | null }>
        disconnect: () => Promise<{ success: boolean; error?: string }>
        sendTest: (phone: string, message: string) => Promise<{ success: boolean; error?: string }>
        sendManual: (chargeId: string) => Promise<{ success: boolean; error?: string }>
        logs: { all: () => Promise<MessageLog[]> }
        onQR: (cb: (qr: string) => void) => number
        onStatus: (cb: (status: { connected: boolean; hasQR?: boolean; phone?: string; loggedOut?: boolean }) => void) => number
        off: (id: number) => void
      }
      settings: {
        get: (key: string) => Promise<string | null>
        set: (key: string, value: string) => Promise<void>
      }
      app: {
        dataPath: () => Promise<string>
        backup: () => Promise<{ success: boolean; path?: string; error?: string }>
        lastAutoBackup: () => Promise<string | null>
        openBackupsFolder: () => Promise<void>
      }
      updates: {
        version: () => Promise<string>
        check: () => Promise<void>
        install: () => Promise<void>
        onAvailable: (cb: (info: unknown) => void) => number
        onProgress: (cb: (progress: unknown) => void) => number
        onDownloaded: (cb: (info: unknown) => void) => number
        onError: (cb: (msg: string) => void) => number
        off: (id: number) => void
      }
      shell: {
        open: (path: string) => Promise<void>
        openURL: (url: string) => Promise<void>
      }
      pdf: {
        generateClosing: (payload: { html: string; defaultFileName: string }) => Promise<{ success?: boolean; canceled?: boolean; path?: string; error?: string }>
      }
    }
  }
}
