import { expect, test } from '@playwright/test'

test('real product previews respond to keyboard, theme, language, and mobile navigation', async ({ page }, info) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your life, in sync.' })).toBeVisible()
  const footer = page.getByRole('contentinfo')
  await expect(footer.getByText('By Walid Chyboub', { exact: true })).toBeVisible()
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
  await expect(footer.getByText('Par Walid Chyboub', { exact: true })).toBeVisible()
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

test('LifeOS startup and completion motion respect reduced motion settings', async ({ page }) => {
  let releaseSession = () => {}
  const waiting = new Promise<void>(resolve => { releaseSession = resolve })
  await page.route('**/api/v1/me', async route => {
    await waiting
    await route.fulfill({ status: 401, json: { message: 'Unauthenticated.' } })
  }, { times: 1 })

  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/dashboard')
    const startup = page.getByRole('status')
    await expect(startup.getByText('Opening LifeOS…')).toBeVisible()
    const dots = startup.locator('.startup-dots')
    await expect(dots).toHaveAttribute('aria-hidden', 'true')
    await expect(dots.locator('span')).toHaveCount(3)
    await expect(dots.locator('span').first()).toHaveCSS('animation-name', 'startup-beat')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(dots.locator('span').first()).toHaveCSS('animation-name', 'none')
    await expect(startup.getByText('Opening LifeOS…')).toBeVisible()
  } finally { releaseSession() }

  await expect(page).toHaveURL(/\/login$/)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const mark = page.getByRole('banner').getByRole('link', { name: 'LifeOS home' }).locator('.brand-icon path').first()
  await expect(mark).toHaveCSS('animation-name', 'landing-mark-trace')
  const checkIn = page.getByRole('button', { name: 'Check in and reflect' })
  await checkIn.click()
  await expect(checkIn).toHaveAttribute('aria-pressed', 'true')
  const check = checkIn.locator('.success-mark')
  await expect(check).toBeVisible()
  await expect(check).toHaveAttribute('aria-hidden', 'true')
  await expect(check.locator('path')).toHaveCSS('animation-name', 'success-trace')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(mark).toHaveCSS('animation-name', 'none')
  await expect(check.locator('path')).toHaveCSS('animation-name', 'none')
  await expect(check).toBeVisible()
})

test('the sun on the front page moves through a sample day', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const hero = page.locator('.landing-hero')
  const moment = page.locator('.landing-moment')
  const sun = page.getByRole('slider', { name: 'Move the sun through a sample day' })
  await expect(sun).toHaveAttribute('aria-valuetext', '10:40, Focus session')
  await expect(moment).toContainText('50 / 90 min')
  await expect(hero).toHaveAttribute('data-light', 'true')

  await sun.press('End')
  await expect(sun).toHaveAttribute('aria-valuetext', '22:00, A line before sleep')
  await expect(moment).toContainText('The case study finally reads well.')
  await expect(hero).not.toHaveAttribute('data-light')

  const track = (await sun.boundingBox())!
  await page.mouse.move(track.x + track.width * .97, track.y + track.height * .4)
  await page.mouse.down()
  await page.mouse.move(track.x + track.width * .5, track.y + track.height * .4, { steps: 5 })
  await page.mouse.up()
  await expect(sun).toHaveAttribute('aria-valuetext', /^13:[23]\d, Lunch at the medina$/)
  await expect(moment).toContainText('MAD 241')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test('the time above the sun stays on a narrow screen from dawn to night', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/')
  const sun = page.getByRole('slider', { name: 'Move the sun through a sample day' })
  for (const [key, time] of [['Home', '05:00'], ['End', '22:00']]) {
    await sun.press(key)
    const clock = page.locator('.arc-now time')
    await expect(clock).toHaveText(time)
    const box = (await clock.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
  }
})

test('an unknown address shows its code and leads back to the workspace', async ({ page }) => {
  await page.goto('/this/page/does/not/exist')
  await expect(page.getByRole('img', { name: '404' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Open workspace' }).click()
  await expect(page).toHaveURL(/\/login$/)
})
