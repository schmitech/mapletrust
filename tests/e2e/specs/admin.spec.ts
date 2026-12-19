import { expect, test } from '@playwright/test'
import { ADMIN, CUSTOMER, signIn } from './helpers'

test('customers cannot use the staff portal', async ({ page }) => {
  await signIn(page, '/admin/login', CUSTOMER)
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.getByRole('alert').first()).toBeVisible()
})

test('admin journey: overview, customers, audit logs', async ({ page }) => {
  await signIn(page, '/admin/login', ADMIN)
  await expect(page.getByRole('heading', { name: 'Operations overview' })).toBeVisible()

  await page.goto('/admin/customers?q=morgan')
  await expect(page.getByText('Alex Morgan').first()).toBeVisible()
  await page.getByText('Alex Morgan').first().click()
  await expect(page).toHaveURL(/\/admin\/customers\/[0-9a-f-]+/)
  await expect(page.getByRole('heading', { name: 'Alex Morgan' })).toBeVisible()
  await expect(page.getByText('alex.morgan@example.com').first()).toBeVisible()

  await page.goto('/admin/audit-logs')
  await expect(page.getByRole('heading', { name: 'Audit logs' })).toBeVisible()
  await expect(page.getByText('admin.customer_viewed').first()).toBeVisible()

  await page.goto('/admin/auth-events')
  await expect(page.getByRole('table').getByText('jordan.ellis@mapletrust.example').first()).toBeVisible()
})
