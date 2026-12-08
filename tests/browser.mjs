import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
const origin = process.env.FORMSET_TEST_URL ?? 'http://127.0.0.1:5173'
const profile = await mkdtemp(join(tmpdir(), 'formset-browser-'))
const out = await mkdtemp(join(tmpdir(), 'formset-checks-'))
console.log('Test captures:', out)
const options = {
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  viewport: { width: 1440, height: 1000 },
  timezoneId: 'Europe/London',
  acceptDownloads: true,
}
let ctx, page
const failures = [],
  outside = []
function observe(p) {
  p.on('pageerror', (e) => failures.push(e.message))
  p.on('request', (r) => {
    if (
      !r.url().startsWith(origin) &&
      !r.url().startsWith('blob:') &&
      !r.url().startsWith('data:')
    )
      outside.push(r.url())
  })
}
async function boot() {
  ctx = await chromium.launchPersistentContext(profile, options)
  page = ctx.pages()[0] ?? (await ctx.newPage())
  observe(page)
  page.setDefaultTimeout(8000)
  await page.goto(origin)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
}
const nav = async (name) => {
  await page
    .getByRole('navigation')
    .getByRole('button', { name, exact: true })
    .click()
}
const btn = (name) => page.getByRole('button', { name, exact: true })
const db = () =>
  page.evaluate(() =>
    navigator.locks.request('formset.training.v2', () =>
      JSON.parse(localStorage.getItem('formset.training.v2')),
    ),
  )
const check = async (fn) => page.waitForFunction(fn)
const close = () => btn('Close dialog').click()
try {
  await boot()
  await page.screenshot({ path: join(out, 'desktop.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: join(out, 'iphone.png') })
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  )
  const manifest = await page.evaluate(
    async () => await (await fetch('/manifest.webmanifest')).json(),
  )
  assert.equal(manifest.display, 'standalone')
  const offlineAssets = await page.evaluate(async () => {
    const c = await caches.open(
      (await caches.keys()).find((k) => k.startsWith('formset-shell-')),
    )
    return (await c.keys()).map((r) => new URL(r.url).pathname)
  })
  assert.ok(offlineAssets.includes('/icons/apple-touch-icon.png'))
  assert.ok(offlineAssets.includes('/media/Pallof_Press-1.jpg'))
  assert.ok(offlineAssets.some((f) => f.includes('Progress-')))
  console.log('PASS install metadata, offline cache and mobile layout')
  await page.getByRole('button', { name: /Sunday, Rest Day/ }).click()
  await btn('View next workout').click()
  await btn('Start workout').click()
  await page.getByLabel('Set 1 weight', { exact: true }).fill('40')
  await page.getByLabel('Set 1 reps', { exact: true }).fill('10')
  await btn('Options for set 1').click()
  await page.getByLabel('Set 1 RIR', { exact: true }).fill('2')
  await page.getByLabel('Set 1 notes', { exact: true }).fill('Steady tempo')
  await btn('Complete set 1').click()
  await page.locator('.rest-strip').click()
  await btn('+15 s').click()
  await btn('+30 s').click()
  await btn('-15 s').click()
  await btn('Pause').click()
  let state = await db()
  assert.equal(state.active.timer.manualPause, true)
  const remaining = state.active.timer.remaining
  await close()
  await btn('Pause session').click()
  await page.reload()
  await btn('Resume session').waitFor()
  assert.equal((await db()).active.timer.remaining, remaining)
  await btn('Resume session').click()
  await ctx.close()
  await boot()
  await nav('Workout')
  state = await db()
  assert.equal(state.active.exercises[0].sets[0].weight, 40)
  assert.equal(state.active.exercises[0].sets[0].notes, 'Steady tempo')
  await ctx.setOffline(true)
  await page.reload()
  await page.locator('.rest-strip').click()
  await btn('Resume').click()
  await btn('Skip rest').click()
  await page.getByRole('button', { name: 'Full-screen demonstration' }).click()
  assert.ok(
    await page
      .locator('dialog img')
      .evaluate((i) => i.complete && i.naturalWidth > 0),
  )
  await close()
  await nav('Progress')
  await page.getByRole('heading', { name: 'Strength progression' }).waitFor()
  await nav('Workout')
  console.log(
    'PASS rest adjustments, session pause, refresh, browser restart, offline lazy charts and demonstration',
  )
  await btn('Undo set 1').click()
  await btn('Complete set 1').click()
  for (const n of [2, 3]) {
    await page.getByLabel('Set ' + n + ' weight', { exact: true }).fill('40')
    await page.getByLabel('Set ' + n + ' reps', { exact: true }).fill('10')
    await btn('Options for set ' + n).click()
    await page.getByLabel('Set ' + n + ' RIR', { exact: true }).fill('2')
    await btn('Complete set ' + n).click()
  }
  await btn('Next exercise').click()
  await btn('Replace').click()
  await page.getByLabel('Alternative exercise').selectOption('row')
  await btn('Use alternative').click()
  await btn('Add set').click()
  const lastIndex = (await db()).active.exercises[1].sets.length
  await btn('Options for set ' + lastIndex).click()
  await btn('Remove set').click()
  await btn('Skip exercise').click()
  await btn('Previous').click()
  await btn('Finish early').click()
  await page.getByLabel('Session notes', { exact: true }).fill('First session')
  await btn('Save workout').click()
  await page.getByRole('heading', { name: 'Personal records' }).waitFor()
  await close()
  await ctx.setOffline(false)
  await nav('Home')
  await page.getByRole('button', { name: /Monday, Upper Body A/ }).click()
  await btn('Start workout').click()
  assert.equal((await db()).active.exercises[0].sets[0].weight, 40)
  await page.getByRole('button', { name: /Review 42.5 kg/ }).click()
  await page.getByLabel('I maintained good technique on those sets.').check()
  await btn('Apply 42.5 kg').click()
  assert.equal((await db()).active.exercises[0].sets[0].weight, 42.5)
  for (let day = 0; day < 6; day++) {
    if (day) {
      await nav('Workout')
      await page
        .getByRole('combobox', { name: /Scheduled workout/ })
        .selectOption(String(day))
      await btn('Start workout').click()
    }
    const s = (await db()).active
    for (const [i, e] of s.exercises.entries()) {
      for (let j = 0; j < e.sets.length; j++)
        await btn('Complete set ' + (j + 1)).click()
      if (i < s.exercises.length - 1) await btn('Next exercise').click()
    }
    await btn('Finish workout').click()
    await btn('Save workout').click()
    await page
      .getByRole('heading', { name: 'Exercise log', exact: true })
      .waitFor()
    await close()
    assert.equal((await db()).active, null)
    console.log('PASS completed ' + s.name + ' (day ' + (day + 1) + ')')
  }
  await nav('Settings')
  await btn(
    'Edit weekly programme Days, exercise order, sets, targets and rest',
  ).click()
  await page.getByLabel('Training day').selectOption('0')
  await page.getByLabel('Workout name', { exact: true }).fill('Upper custom')
  await page.locator('dialog .template-exercise summary').first().click()
  await page.getByRole('spinbutton', { name: 'Sets', exact: true }).fill('4')
  await btn('Down').click()
  await btn('Save programme').click()
  state = await db()
  assert.equal(state.templates[0].name, 'Upper custom')
  assert.equal(state.templates[0].exercises[1].sets, 4)
  assert.equal(state.history[0].name, 'Upper Body A')
  assert.equal(state.history[0].exercises[0].plan.sets, 3)
  const [json] = await Promise.all([
    page.waitForEvent('download'),
    btn('Export JSON backup').click(),
  ])
  const jsonText = await readFile(await json.path(), 'utf8'),
    backed = JSON.parse(jsonText)
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    btn('Export history as CSV').click(),
  ])
  assert.ok((await readFile(await csv.path(), 'utf8')).includes('Steady tempo'))
  await btn('Delete all local data').click()
  assert.ok(await btn('Delete all data').isDisabled())
  await page.getByLabel('Type DELETE to confirm').fill('DELETE')
  await btn('Delete all data').click()
  assert.equal((await db()).history.length, 0)
  await page.getByLabel('Import JSON backup').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(jsonText),
  })
  await btn('Restore backup').click()
  assert.deepEqual((await db()).history, backed.history)
  await page.getByLabel('Import JSON backup').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"a":1}'),
  })
  await page.getByRole('status').waitFor()
  assert.deepEqual((await db()).history, backed.history)
  await btn('Reset default programme Restore the original weekly split').click()
  await btn('Reset programme').click()
  assert.equal((await db()).history.length, 7)
  await nav('History')
  await btn('Calendar').click()
  await page.locator('.calendar-grid button.has-session').first().click()
  await btn('List').click()
  await page.locator('.row-button').first().click()
  await btn('Edit session').click()
  await page.getByLabel('Session notes', { exact: true }).fill('Edited session')
  await btn('Save changes').click()
  await page.getByText('Edited session', { exact: true }).waitFor()
  await close()
  await nav('Progress')
  await page.getByLabel('Time range').selectOption('0')
  await page.getByLabel('Exercise', { exact: true }).selectOption('chest')
  await page
    .getByLabel('Strength measure', { exact: true })
    .selectOption('Estimated 1RM')
  assert.ok(await page.locator('.recharts-wrapper').count())
  await page.screenshot({ path: join(out, 'progress.png') })
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  )
  await nav('History')
  await page.locator('.row-button').first().click()
  await btn('Delete').click()
  await btn('Delete workout').click()
  assert.equal((await db()).history.length, 6)
  // Force a damaged primary save in this temporary test profile. The previous
  // snapshot must remain recoverable, and the damaged bytes must be exportable.
  const recoveryExpected = await page.evaluate(() => {
    const key = 'formset.training.v2'
    const backup = JSON.parse(localStorage.getItem(key + '.previous'))
    localStorage.setItem(key, 'corrupt test fixture')
    return backup.history.length
  })
  await page.reload()
  await page.getByRole('alert').waitFor()
  assert.equal((await db()).history.length, recoveryExpected)
  assert.equal(
    await page.evaluate(() =>
      localStorage.getItem('formset.training.v2.recovery'),
    ),
    'corrupt test fixture',
  )
  await nav('Settings')
  const second = await ctx.newPage()
  await second.goto(origin + '/#settings')
  const before = (await db()).settings
  await Promise.all([
    page.getByRole('switch', { name: 'Vibration' }).click(),
    second.getByRole('switch', { name: 'Rest timer sound' }).click(),
  ])
  const after = (await db()).settings
  assert.notEqual(before.sound, after.sound)
  assert.notEqual(before.vibration, after.vibration)
  await second.close()
  console.log(
    'PASS history deletion, damaged-storage recovery and concurrent edits',
  )
  assert.deepEqual(failures, [])
  assert.deepEqual(outside, [])
  console.log(
    'PASS template edits, historical snapshots, progression approval, JSON restore, CSV, history editing and charts; zero external app requests',
  )
} catch (error) {
  console.log('Failure location', page.url())
  console.log(
    'Page text:',
    (await page.locator('body').innerText()).slice(0, 1800),
  )
  console.log('Client exceptions:', failures)
  const d = await db()
  console.log(
    'Active state:',
    d?.active?.paused,
    d?.active?.name,
    d?.active?.timer,
  )
  throw error
} finally {
  await ctx?.close()
}
