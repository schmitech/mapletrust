import { expect, test } from '@playwright/test'

const OBS_URL = process.env.OBS_URL ?? 'http://127.0.0.1:3001'

test('presenter dashboard requires its password and shows live metrics', async ({ page, request }) => {
  const password = process.env.OBSERVABILITY_PASSWORD ?? ''
  expect(password, 'OBSERVABILITY_PASSWORD must be set').not.toBe('')
  expect((await request.get(`${OBS_URL}/obs/api/snapshot`)).status()).toBe(401)

  await page.goto(OBS_URL)
  await page.getByLabel('Presenter password').fill('wrong-password')
  await page.getByRole('button', { name: /sign in|enter|open/i }).click()
  await expect(page.getByRole('alert').first()).toBeVisible()

  await page.getByLabel('Presenter password').fill(password)
  await page.getByRole('button', { name: /sign in|enter|open/i }).click()
  await expect(page.getByText('Total requests')).toBeVisible()
  await expect(page.getByText('Live', { exact: true })).toBeVisible({ timeout: 15_000 })
})
