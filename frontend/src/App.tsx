import { lazy, Suspense, type ComponentType } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthContext'
import { RequireRole } from './auth/RequireRole'
import { PageLoader, ToastProvider } from './components/ui'
import AdminLayout from './layouts/AdminLayout'
import CustomerLayout from './layouts/CustomerLayout'
import PublicLayout from './layouts/PublicLayout'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'

const page = (loader: () => Promise<{ default: ComponentType }>) => {
  const C = lazy(loader)
  return (
    <Suspense fallback={<PageLoader />}>
      <C />
    </Suspense>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={page(() => import('./pages/public/HomePage'))} />
              <Route path="personal" element={page(() => import('./pages/public/PersonalBankingPage'))} />
              <Route path="products" element={page(() => import('./pages/public/ProductsPage'))} />
              <Route path="mortgage-calculator" element={page(() => import('./pages/public/MortgageCalculatorPage'))} />
              <Route path="branches" element={page(() => import('./pages/public/BranchesPage'))} />
              <Route path="contact" element={page(() => import('./pages/public/ContactPage'))} />
              <Route path="faq" element={page(() => import('./pages/public/FaqPage'))} />
              <Route path="login" element={<LoginPage portal="customer" />} />
              <Route path="admin/login" element={<LoginPage portal="admin" />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route path="app" element={<RequireRole role="customer"><CustomerLayout /></RequireRole>}>
              <Route index element={page(() => import('./pages/customer/DashboardPage'))} />
              <Route path="accounts" element={page(() => import('./pages/customer/AccountsPage'))} />
              <Route path="accounts/:accountId" element={page(() => import('./pages/customer/AccountDetailPage'))} />
              <Route path="transactions" element={page(() => import('./pages/customer/TransactionsPage'))} />
              <Route path="transactions/:transactionId" element={page(() => import('./pages/customer/TransactionDetailPage'))} />
              <Route path="transfers" element={page(() => import('./pages/customer/TransfersPage'))} />
              <Route path="transfers/:transferId" element={page(() => import('./pages/customer/TransferReceiptPage'))} />
              <Route path="payments" element={page(() => import('./pages/customer/PaymentsPage'))} />
              <Route path="documents" element={page(() => import('./pages/customer/DocumentsPage'))} />
              <Route path="notifications" element={page(() => import('./pages/customer/NotificationsPage'))} />
              <Route path="support" element={page(() => import('./pages/customer/SupportPage'))} />
              <Route path="support/:ticketId" element={page(() => import('./pages/customer/TicketPage'))} />
              <Route path="profile" element={page(() => import('./pages/customer/ProfilePage'))} />
              <Route path="*" element={<NotFoundPage inApp />} />
            </Route>

            <Route path="admin" element={<RequireRole role="admin"><AdminLayout /></RequireRole>}>
              <Route index element={page(() => import('./pages/admin/AdminOverviewPage'))} />
              <Route path="customers" element={page(() => import('./pages/admin/AdminCustomersPage'))} />
              <Route path="customers/:customerId" element={page(() => import('./pages/admin/AdminCustomerDetailPage'))} />
              <Route path="accounts" element={page(() => import('./pages/admin/AdminAccountsPage'))} />
              <Route path="transactions" element={page(() => import('./pages/admin/AdminTransactionsPage'))} />
              <Route path="support" element={page(() => import('./pages/admin/AdminTicketsPage'))} />
              <Route path="support/:ticketId" element={page(() => import('./pages/admin/AdminTicketPage'))} />
              <Route path="contact-messages" element={page(() => import('./pages/admin/AdminContactMessagesPage'))} />
              <Route path="activity" element={page(() => import('./pages/admin/AdminActivityPage'))} />
              <Route path="auth-events" element={page(() => import('./pages/admin/AdminAuthEventsPage'))} />
              <Route path="audit-logs" element={page(() => import('./pages/admin/AdminAuditLogsPage'))} />
              <Route path="security" element={page(() => import('./pages/admin/AdminSecurityPage'))} />
              <Route path="*" element={<NotFoundPage inApp />} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
