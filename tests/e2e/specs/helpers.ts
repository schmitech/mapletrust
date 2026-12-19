import { expect, type Page } from '@playwright/test'

export const CUSTOMER = { email: 'alex.morgan@example.com', password: process.env.DEMO_CUSTOMER_PASSWORD ?? '' }
export const ADMIN = { email: 'jordan.ellis@mapletrust.example', password: process.env.DEMO_ADMIN_PASSWORD ?? '' }

export async function signIn(page: Page, path: '/login' | '/admin/login', user: { email: string; password: string }) {
  expect(user.password, 'demo password env var must be set').not.toBe('')
  await page.goto(path)
  await page.getByLabel('Email address').fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}
