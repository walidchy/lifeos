import { expect, test } from '@playwright/test'

test('real product previews respond to keyboard, theme, language, and mobile navigation', async ({ page }, info) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your life, in sync.' })).toBeVisible()
  const hero = page.locator('.landing-window img')
  const heroWidth = info.project.name === 'mobile' ? 390 : 1280
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(heroWidth)

  if (info.project.name === 'mobile') {
    await page.locator('.landing-menu summary').press('Enter')
    await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Features' }).click()
    await expect(page.locator('.landing-menu')).not.toHaveAttribute('open')
  } else {
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Features' }).click()
  }
  await expect(page).toHaveURL(/#features$/)

  const productivity = page.getByRole('radio', { name: 'Productivity' })
  await productivity.focus()
  await productivity.press('ArrowDown')
  await expect(page.getByRole('radio', { name: 'Finance' })).toBeChecked()
  const showcase = page.locator('.showcase-image')
  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await expect(showcase).toHaveAttribute('src', '/showcase/finance-dark.jpg')
  await expect.poll(() => showcase.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1280)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  await page.getByLabel('Language').selectOption('fr')
  await expect(page.getByRole('heading', { name: 'Votre vie, en harmonie.' })).toBeVisible()
  await page.getByRole('button', { name: 'Mode sombre' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const heroSource = info.project.name === 'mobile' ? 'dashboard-mobile-dark.jpg' : 'productivity-dark.jpg'
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.currentSrc)).toContain(heroSource)
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(heroWidth)
  await page.getByLabel('Langue').selectOption('en')
  await page.getByRole('link', { name: 'Create an account' }).first().click()
  const password = page.getByLabel('Password', { exact: true })
  await expect(password).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(password).toHaveAttribute('type', 'password')
})
