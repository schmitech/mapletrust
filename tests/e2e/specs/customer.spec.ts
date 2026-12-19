import { expect, test } from '@playwright/test'
import { CUSTOMER, signIn } from './helpers'

test('invalid credentials show a generic error', async ({ page }) => {
  await signIn(page, '/login', { email: CUSTOMER.email, password: 'definitely-wrong-password' })
  await expect(page.getByRole('alert').first()).toContainText(/incorrect|invalid/i)
  await expect(page).toHaveURL(/\/login/)
})

test('customer journey: dashboard, accounts, transfer, statements, sign out', async ({ page }) => {
  await signIn(page, '/login', CUSTOMER)
  await expect(page).toHaveURL(/\/app$/)
  await expect(page.getByRole('heading', { name: /Alex/ })).toBeVisible()
  await expect(page.getByText('Everyday Chequing').first()).toBeVisible()

  await page.getByRole('link', { name: 'Accounts', exact: true }).click()
  await page.getByText('Everyday Chequing').first().click()
  await expect(page).toHaveURL(/\/app\/accounts\/[0-9a-f-]+/)
  await expect(page.getByRole('table').first()).toBeVisible()

  await page.goto('/app/transfers')
  await page.locator('#tr-from').selectOption({ index: 1 })
  await page.locator('#tr-to').selectOption({ index: 1 })
  await page.locator('#tr-amount').fill('12.34')
  await page.locator('#tr-desc').fill('E2E test transfer')
  await page.getByRole('button', { name: 'Review transfer' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Transfer \$12\.34/ }).click()
  await expect(page).toHaveURL(/\/app\/transfers\/[0-9a-f-]+/)
  await expect(page.getByText('Transfer receipt')).toBeVisible()
  await expect(page.getByText('E2E test transfer').first()).toBeVisible()

  await page.goto('/app/documents')
  await expect(page.getByRole('button', { name: /Preview .* statement/ }).first()).toBeVisible()

  await page.getByRole('button', { name: /Sign out/ }).click()
  await expect(page).toHaveURL(/\/(login)?$/)
  await page.goto('/app')
  await expect(page).toHaveURL(/\/login/)
})

test('transfer form validates input before submitting', async ({ page }) => {
  await signIn(page, '/login', CUSTOMER)
  await expect(page).toHaveURL(/\/app$/)
  await page.goto('/app/transfers')
  await page.getByRole('button', { name: 'Review transfer' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Select the account to transfer from.')).toBeVisible()
})
