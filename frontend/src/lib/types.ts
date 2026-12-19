/** Types mirroring backend/app/schemas. Money fields are decimal strings (CAD). */

export type Money = string
export type Role = 'customer' | 'admin'

export interface Page<T> {
  items: T[]
  page: number
  page_size: number
  total: number
  pages: number
}

export interface SessionUser {
  id: string
  email: string
  role: Role
  display_name: string
  customer_id: string | null
  first_name: string | null
  last_login_at: string | null
}

export interface SessionInfo {
  user: SessionUser
  expires_at: string
  absolute_expires_at: string
  idle_timeout_seconds: number
}

export type AccountType = 'chequing' | 'savings' | 'credit'

export interface Account {
  id: string
  account_number: string
  account_type: AccountType
  product_name: string
  nickname: string | null
  currency: string
  balance: Money
  available_balance: Money
  credit_limit: Money | null
  interest_rate: Money | null
  status: 'active' | 'frozen' | 'closed'
  opened_on: string
}

export interface AccountSummary {
  id: string
  account_number: string
  account_type: AccountType
  product_name: string
  nickname: string | null
}

export interface Transaction {
  id: string
  account_id: string
  posted_at: string
  amount: Money
  balance_after: Money
  category: string
  description: string
  merchant: string | null
  reference: string
  channel: string
  transfer_id: string | null
  payment_id: string | null
}

export interface TransactionDetail extends Transaction {
  account: AccountSummary
}

export interface Transfer {
  id: string
  reference: string
  from_account_id: string
  to_account_id: string
  from_account: AccountSummary
  to_account: AccountSummary
  amount: Money
  description: string | null
  status: string
  created_at: string
}

export interface PayeeDirectoryEntry {
  id: string
  name: string
  category: string
  account_number_hint: string
  account_number_length: number
}

export interface CustomerPayee {
  id: string
  nickname: string | null
  account_reference_masked: string
  payee: PayeeDirectoryEntry
  created_at: string
}

export type PaymentStatus = 'scheduled' | 'completed' | 'cancelled' | 'failed'
export type PaymentFrequency = 'once' | 'weekly' | 'biweekly' | 'monthly'

export interface Payment {
  id: string
  reference: string
  from_account: AccountSummary
  payee_id: string
  payee_name: string
  payee_nickname: string | null
  amount: Money
  memo: string | null
  frequency: PaymentFrequency
  scheduled_date: string
  end_date: string | null
  status: PaymentStatus
  failure_reason: string | null
  parent_payment_id: string | null
  transaction_id: string | null
  processed_at: string | null
  cancelled_at: string | null
  created_at: string
}

export interface Statement {
  id: string
  document_number: string
  account: AccountSummary
  period_start: string
  period_end: string
  opening_balance: Money
  closing_balance: Money
  total_credits: Money
  total_debits: Money
  transaction_count: number
  generated_at: string
}

export interface Notification {
  id: string
  category: string
  title: string
  body: string
  read_at: string | null
  created_at: string
}

export interface SpendingMonth {
  month: string // YYYY-MM
  total: Money
  categories: Record<string, Money>
}

export interface Dashboard {
  greeting_name: string
  customer_since: string
  total_available: Money
  credit_balance_owing: Money
  accounts: Account[]
  recent_transactions: Transaction[]
  monthly_spending: SpendingMonth[]
  scheduled_payments: Payment[]
  notifications: Notification[]
  unread_notifications: number
}

export type TicketStatus = 'open' | 'in_progress' | 'awaiting_customer' | 'resolved' | 'closed'

export interface TicketMessage {
  id: string
  author_role: Role
  author_name: string
  body: string
  created_at: string
}

export interface Ticket {
  id: string
  reference: string
  subject: string
  category: string
  status: TicketStatus
  priority: 'low' | 'normal' | 'high'
  created_at: string
  updated_at: string
}

export interface TicketDetail extends Ticket {
  messages: TicketMessage[]
}

export interface Profile {
  customer_number: string
  first_name: string
  last_name: string
  email: string
  phone: string
  date_of_birth: string
  address_line1: string
  address_line2: string | null
  city: string
  province: string
  postal_code: string
  customer_since: string
  communication_preferences: {
    email_notifications: boolean
    sms_notifications: boolean
    paper_statements: boolean
    marketing_messages: boolean
  }
  security_preferences: {
    login_alerts: boolean
    transfer_alerts: boolean
    large_transaction_alerts: boolean
  }
  last_login_at: string | null
  password_changed_at: string | null
}

// ---- public site
export interface Branch {
  transit_number: string
  name: string
  address: string
  city: string
  province: string
  postal_code: string
  phone: string
  hours: Record<string, string>
  services: string[]
}

export interface Product {
  slug: string
  category: 'chequing' | 'savings' | 'credit' | 'mortgage' | 'investing'
  name: string
  summary: string
  features: string[]
  monthly_fee: Money | null
  rate: Money | null
  rate_label: string | null
}

export interface Faq {
  topic: string
  question: string
  answer: string
}

export interface MortgageResult {
  errors: string[]
  mortgage_amount?: Money
  insurance_premium?: Money
  total_principal?: Money
  payment?: Money
  payments_per_year?: number
  total_interest?: Money
  total_cost?: Money
  payoff_years?: number
  schedule: { year: number; principal_paid: Money; interest_paid: Money; ending_balance: Money }[]
}

// ---- administration
export interface AdminCustomerRow {
  id: string
  customer_number: string
  full_name: string
  email: string
  city: string
  province: string
  status: 'active' | 'suspended'
  locked: boolean
  account_count: number
  total_deposits: Money
  last_login_at: string | null
  customer_since: string
}

export interface AuthEvent {
  id: string
  user_id: string | null
  email: string | null
  event_type: string
  success: boolean
  reason: string | null
  ip_address: string | null
  user_agent: string | null
  correlation_id: string | null
  created_at: string
}

export interface AdminCustomerDetail extends AdminCustomerRow {
  first_name: string
  last_name: string
  phone: string
  date_of_birth: string
  address_line1: string
  address_line2: string | null
  postal_code: string
  failed_login_count: number
  locked_until: string | null
  accounts: Account[]
  tickets: Ticket[]
  recent_auth_events: AuthEvent[]
}

export interface AdminAccountRow extends Account {
  customer_id: string
  customer_name: string
  customer_number: string
}

export interface AdminTransactionRow extends Transaction {
  account_number: string
  account_type: AccountType
  customer_id: string
  customer_name: string
}

export interface AdminTicketRow extends Ticket {
  customer_id: string
  customer_name: string
  assigned_to: string | null
  message_count: number
}

export interface AdminTicketDetail extends TicketDetail {
  customer_id: string
  customer_name: string
  customer_email: string
  assigned_to: string | null
}

export interface AuditLog {
  id: string
  actor_user_id: string | null
  actor_email: string | null
  actor_role: Role | null
  action: string
  resource_type: string
  resource_id: string | null
  details: Record<string, unknown>
  ip_address: string | null
  correlation_id: string | null
  created_at: string
}

export interface ActiveSession {
  id: string
  email: string
  role: Role
  created_at: string
  last_seen_at: string
  idle_expires_at: string
  ip_address: string | null
}

export interface DailyActivity {
  date: string
  logins: number
  failed_logins: number
  transfers: number
  payments: number
  tickets: number
}

export interface Activity {
  active_sessions: ActiveSession[]
  daily: DailyActivity[]
}

export interface ContactMessage {
  id: string
  reference: string
  name: string
  email: string
  phone: string | null
  topic: string
  message: string
  status: string
  created_at: string
}

export interface AdminOverview {
  customers_total: number
  customers_active: number
  customers_suspended: number
  accounts_by_type: Record<string, number>
  accounts_frozen: number
  total_deposits: Money
  total_credit_owing: Money
  transactions_24h: number
  transfers_24h: number
  transfer_volume_24h: Money
  scheduled_payments: number
  open_tickets: number
  tickets_by_status: Record<string, number>
  logins_24h: number
  failed_logins_24h: number
  active_sessions: number
  recent_transactions: AdminTransactionRow[]
}
