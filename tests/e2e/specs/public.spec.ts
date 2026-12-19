import { expect, test } from '@playwright/test'

test('public website renders live content', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Banking with confidence.' })).toBeVisible()
  await expect(page.getByText('Demo Environment', { exact: false }).first()).toBeVisible()

  await page.goto('/products')
  await expect(page.getByText('Everyday Chequing').first()).toBeVisible()
  await page.goto('/branches')
  await expect(page.getByText(/Transit/i).first()).toBeVisible()
  await page.goto('/faq')
  await expect(page.getByRole('button', { expanded: false }).first()).toBeVisible()
  await page.goto('/mortgage-calculator')
  await expect(page.getByText(/payment/i).first()).toBeVisible()
  expect(errors).toEqual([])
})

test('unknown route shows not-found page', async ({ page }) => {
  await page.goto('/this-page-does-not-exist')
  await expect(page.getByText(/not found|can't find|cannot find/i).first()).toBeVisible()
})

test('protected pages redirect to sign-in', async ({ page }) => {
  await page.goto('/app/accounts')
  await expect(page).toHaveURL(/\/login/)
  await page.goto('/admin/customers')
  await expect(page).toHaveURL(/\/admin\/login/)
})
