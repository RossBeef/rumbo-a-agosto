import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'

const HIST = 'datos-personales/historial-inicial.json'
test.skip(!existsSync(HIST), 'Falta el historial personal')
const errors: string[] = []
test.beforeEach(({ page }) => {
  errors.length = 0
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
})
test.afterEach(() => expect(errors).toEqual([]))

const at = (d: string) => new Date(`${d}T10:00:00+01:00`)
const goto = async (page: Page, d: string) => { await page.clock.setSystemTime(at(d)); await page.reload() }
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click()
async function start(page: Page, d = '2026-12-28', days = ['martes', 'jueves', 'sábado']) {
  await page.clock.install({ time: at(d) })
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles(HIST)
  for (const x of days) await page.getByRole('button', { name: x }).click()
  await page.getByRole('button', { name: /^Listo/ }).click()
}
const h1 = (page: Page) => page.getByRole('heading', { level: 1 })
const nextCheck = (page: Page) => page.getByRole('button', { name: /^Hecha:/, pressed: false }).first()
async function completeAll(page: Page) {
  let taps = 0
  while (await nextCheck(page).count()) { await nextCheck(page).click(); taps++; await page.clock.runFor(400) }
  return taps
}

test('martes marcado: sesión de hoy rellena, sin tocar nada', async ({ page }) => {
  await start(page)
  await expect(h1(page)).toHaveText('Descanso')
  await expect(page.getByText('Próxima: martes, Torso A')).toBeVisible()
  await goto(page, '2026-12-29')
  await expect(h1(page)).toHaveText('Hoy · Torso A')
  await expect(page.getByText('Última vez: 80 kg · 6-6-6-4')).toBeVisible()
  await expect(page.getByText('Hoy: busca 7-6-6-6')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ajustar Remo con barra, serie 1' })).toContainText('70 kg × 8 rep')
})

test('sesión completa en menos de 25 toques; 4×8 en banca → 82,5 kg', async ({ page }) => {
  await start(page)
  await goto(page, '2026-12-29')
  // Se guarda la sesión tal cual y se comprueba en la siguiente Torso A.
  const taps = await completeAll(page)
  await page.getByRole('button', { name: 'Guardar sesión' }).click()
  expect(taps + 1).toBeLessThan(25)
  await expect(h1(page)).toHaveText('Hecho · Torso A')
  // Corregir: banca a 8-8-8-8
  await page.getByRole('button', { name: 'Corregir esta sesión' }).click()
  await page.getByRole('button', { name: /Press banca/ }).first().click()
  for (let i = 1; i <= 4; i++) {
    const b = page.getByRole('button', { name: `Ajustar Press banca, serie ${i}` })
    await b.click()
    while (!(await b.textContent())!.includes('8 rep')) await page.getByRole('button', { name: 'Más repeticiones' }).click()
  }
  await page.getByRole('button', { name: 'Guardar sesión' }).click()
  await goto(page, '2027-01-04')
  await page.getByRole('button', { name: 'lunes' }).click()
  for (const d of ['martes', 'jueves', 'sábado']) await expect(page.getByRole('button', { name: d })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Listo/ }).click()
  await page.getByRole('button', { name: 'Cambiar sesión' }).click()
  await page.getByRole('button', { name: /^Torso A/ }).click()
  await expect(page.getByRole('button', { name: /Press banca/ }).first()).toContainText('82,5 kg')
})

test('fallo un día: se mueve al siguiente y avisa', async ({ page }) => {
  await start(page, '2026-12-28', ['lunes', 'miércoles', 'viernes'])
  await completeAll(page)
  await page.getByRole('button', { name: 'Guardar sesión' }).click()
  await goto(page, '2026-12-31')
  await expect(page.getByText('Próxima: viernes, Pierna')).toBeVisible()
  await expect(page.getByText(/No cabe esta semana: Torso B/)).toBeVisible()
  await tab(page, 'Semana')
  await expect(page.getByText('No fuiste')).toBeVisible()
  await page.getByRole('button', { name: 'Cambiar días' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'sábado' }).click()
  await page.getByRole('button', { name: /^Listo/ }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'sábado' })).toContainText('Torso B')
})

test('8 días sin entrenar: Reentrada, y se puede rechazar', async ({ page }) => {
  await start(page, '2026-12-30', ['miércoles', 'viernes'])
  await expect(h1(page)).toHaveText('Hoy · Reentrada')
  await expect(page.getByRole('button', { name: 'Ajustar Sentadilla trasera, serie 1' })).toContainText('87,5 kg × 8')
  await page.getByRole('button', { name: 'Prefiero la sesión normal' }).click()
  await expect(h1(page)).toHaveText('Hoy · Cuerpo completo 1')
})

test('Progreso: cuenta atrás, tendencia, fuerza y medidas', async ({ page }) => {
  await start(page)
  await tab(page, 'Progreso')
  await expect(page.getByText('216', { exact: true })).toBeVisible()
  await expect(page.getByText('Fase 1 · Fuerza y recomposición')).toBeVisible()
  await expect(page.getByText(/Faltan pesajes recientes/)).toBeVisible()
  await expect(page.locator('.lift svg')).toHaveCount(4)
  await expect(page.getByText(/Récord: 80 kg × 6/)).toBeVisible()
  await page.getByLabel('Peso (kg)').fill('8,3')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByLabel('Peso (kg)').fill('83,6')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByText('83,6 kg').first()).toBeVisible()
  await page.getByRole('button', { name: 'Excesos ayer' }).click()
  await expect(page.getByText(/no hace falta que te peses/)).toBeVisible()
})

test('ajustes de serie, temporizador, flojo, me molesta y recarga', async ({ page }) => {
  await page.addInitScript(() => { (window as any).vib = 0; Object.defineProperty(navigator, 'vibrate', { value: () => { (window as any).vib++; return true } }) })
  await start(page, '2026-12-29', ['martes', 'jueves', 'sábado'])
  await page.getByRole('button', { name: 'Más peso' }).click()
  await expect(page.getByRole('button', { name: 'Ajustar Remo con barra, serie 3' })).toContainText('72,5 kg')
  // Doble toque: solo cuenta una serie
  const box = (await nextCheck(page).boundingBox())!
  await page.mouse.click(box.x + 20, box.y + 20); await page.mouse.click(box.x + 20, box.y + 20)
  await expect(page.getByText('1 de 20 series')).toBeVisible()
  await expect(page.getByRole('timer')).toContainText('2:')
  await page.getByRole('button', { name: '+30 s' }).click()
  await page.reload()
  await expect(page.getByText('1 de 20 series')).toBeVisible()
  await expect(page.getByRole('timer')).toBeVisible()
  await page.clock.runFor(181000)
  await expect(page.getByText('¡A por la serie!')).toBeVisible()
  expect(await page.evaluate(() => (window as any).vib)).toBe(1)
  await page.getByRole('button', { name: 'Voy flojo' }).click()
  await expect(page.getByText('1 de 14 series')).toBeVisible()
  await page.getByRole('button', { name: 'Voy flojo' }).click()
  await page.getByRole('button', { name: 'Me molesta' }).click()
  await expect(page.getByText('Remo en máquina con apoyo de pecho', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByText('Remo en máquina con apoyo de pecho', { exact: true })).toHaveCount(0)
})

test('editar rutina y copia de seguridad', async ({ page }) => {
  await start(page)
  await tab(page, 'Ajustes')
  await page.getByRole('button', { name: /^Pierna/ }).click()
  await page.locator('dialog summary').filter({ hasText: 'Prensa de piernas' }).click()
  await page.locator('details[open]').getByRole('button', { name: 'Más series' }).click()
  await expect(page.locator('details[open] summary')).toContainText('4 × 10-12')
  await page.locator('details[open]').getByRole('button', { name: 'Peso y descanso' }).click()
  await page.getByLabel('Peso actual (kg)').fill('130')
  await page.getByLabel('Peso actual (kg)').press('Enter')
  await page.getByRole('dialog', { name: 'Prensa de piernas' }).getByRole('button', { name: 'Cerrar' }).click()
  await page.getByRole('dialog', { name: 'Pierna' }).getByRole('button', { name: 'Cerrar' }).click()
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar' }).click()])
  const copy = readFileSync(await dl.path(), 'utf8')
  const data = JSON.parse(copy)
  expect(data.sessions).toHaveLength(10)
  expect(data.exercises.prensa.manualWeight).toBe(130)
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByText('Este archivo no es una copia de esta app.')).toBeVisible()
  page.once('dialog', d => d.accept())
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(copy) })
  await expect(page.getByText('Importado: 10 sesiones.')).toBeVisible()
  await page.getByRole('button', { name: /^Pierna/ }).click()
  await expect(page.getByRole('dialog')).toContainText('4 × 10-12')
})

test('funciona sin conexión y es instalable', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const m = await (await page.request.get('/manifest.webmanifest')).json()
  expect(m.display).toBe('standalone')
  for (const i of m.icons) expect((await page.request.get('/' + i.src)).status()).toBe(200)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Empezar sin historial' }).click()
  await page.reload()
  await expect(h1(page)).toHaveText('¿Qué días puedes ir?')
})

for (const [width, scheme] of [[360, 'light'], [412, 'dark']] as const)
  test(`pantallas a ${width} px: sin desbordes y botones de 48 px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await page.emulateMedia({ colorScheme: scheme })
    const audit = async (name: string) => {
      await page.screenshot({ path: `test-results/shots/${width}-${name}.png`, fullPage: true })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0)
      expect(await page.evaluate(() => [...document.querySelectorAll('button,input,select,summary')].filter(e => (e as HTMLElement).offsetParent)
        .map(e => ({ t: e.getAttribute('aria-label') ?? e.textContent, r: e.getBoundingClientRect() })).filter(x => x.r.height < 47.5 || x.r.width < 40).map(x => `${x.t} ${x.r.width}x${x.r.height}`)), name).toEqual([])
    }
    await start(page, '2026-12-29', ['martes', 'jueves', 'sábado'])
    await nextCheck(page).click()
    await audit('hoy')
    await page.getByRole('button', { name: /Superserie/ }).click()
    await audit('superserie')
    await tab(page, 'Semana'); await audit('semana')
    await page.getByRole('button', { name: 'Cambiar días' }).click(); await audit('dias')
    await page.getByRole('button', { name: 'Cerrar' }).click()
    await tab(page, 'Progreso'); await audit('progreso')
    await tab(page, 'Ajustes'); await audit('ajustes')
    await page.getByRole('button', { name: /^Torso B/ }).click()
    await page.locator('dialog summary').first().click(); await audit('rutina')
  })
