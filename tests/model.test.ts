import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh } from '../src/programme.ts'
import {
  adjustRest,
  calculateRecords,
  complete,
  dayKey,
  finish,
  latest,
  mondayIndex,
  move,
  parseData,
  recommendation,
  rest,
  settle,
  start,
  togglePause,
  toggleRest,
  totals,
  toCSV,
  weekStats,
} from '../src/model.ts'
import type { DB } from '../src/schema.ts'
const time = +new Date(2026, 11, 7, 12)
for (let day = 0; day < 6; day++)
  test('complete training day ' + (day + 1) + ' with actual results', () => {
    const db = fresh()
    start(db, day, time)
    const s = db.active!
    let now = time,
      sets = 0,
      reps = 0,
      volume = 0,
      cardio = 0
    for (let i = 0; i < s.exercises.length; i++) {
      move(s, i, now)
      const e = s.exercises[i]
      for (const t of e.sets) {
        now += 18000
        t.weight = e.config.weighted ? 42.5 : 0
        t.value = e.plan.max
        t.rir = 2
        t.notes = 'Controlled'
        complete(s, t.id, 90, now)
        sets++
        if (e.config.mode === 'reps') {
          const n = t.value * (e.config.perSide ? 2 : 1)
          reps += n
          volume += n * t.weight
        }
        if (e.config.cardio) cardio += t.value
        now += 10000
      }
    }
    finish(db, now)
    assert.equal(db.active, null)
    assert.deepEqual(totals(s), {
      sets,
      reps,
      volume,
      cardio,
      exercises: s.exercises.length,
    })
    assert.equal(s.activeMs + s.pausedMs + s.restMs, s.end! - s.start)
    assert.equal(
      s.activeMs,
      s.exercises.reduce((n, e) => n + e.activeMs, 0),
    )
    const original = JSON.stringify(s)
    db.templates[day].exercises[0].sets = 7
    assert.equal(JSON.stringify(s), original)
    const copy = parseData(JSON.parse(JSON.stringify(db)))
    assert.deepEqual(copy, db)
    assert.ok(db.records.length)
  })
test('rest day and existing session cannot start a second workout', () => {
  const d = fresh()
  start(d, 6, time)
  assert.equal(d.active, null)
  start(d, 0, time)
  const id = d.active!.id
  start(d, 1, time)
  assert.equal(d.active!.id, id)
})
test('deadline arithmetic across pause, adjustment, reload and sleep', () => {
  const db = fresh()
  start(db, 0, time)
  let s = db.active!
  rest(s, 120, 'Set rest', time + 10000)
  adjustRest(s, 15, time + 20000)
  assert.equal(s.timer!.remaining, 125000)
  toggleRest(s, time + 30000)
  assert.equal(s.timer!.remaining, 115000)
  assert.equal(s.timer!.deadline, null)
  togglePause(s, time + 40000)
  togglePause(s, time + 90000)
  assert.equal(s.timer!.manualPause, true)
  assert.equal(s.timer!.deadline, null)
  toggleRest(s, time + 100000)
  adjustRest(s, -15, time + 100000)
  assert.equal(s.timer!.deadline, time + 200000)
  const copy = parseData(JSON.parse(JSON.stringify(db)))
  s = copy.active!
  settle(s, time + 250000)
  assert.equal(s.timer, null)
  assert.equal(s.pausedMs, 50000)
  assert.equal(s.restMs, 140000)
  assert.equal(s.activeMs, 60000)
  rest(s, 30, 'Exercise rest', time + 250000)
  togglePause(s, time + 260000)
  togglePause(s, time + 280000)
  assert.equal(s.timer!.deadline, time + 300000)
})
test('set undo, previous loads and conservative progression', () => {
  const d = fresh()
  start(d, 0, time)
  const s = d.active!,
    e = s.exercises[0]
  for (const [i, t] of e.sets.entries()) {
    t.weight = 40
    t.value = i === 0 ? 8 : 10
    t.rir = 2
    complete(s, t.id, 90, time + 1000)
  }
  assert.equal(recommendation(e, e.plan, 2.5), null)
  e.sets[0].value = 10
  e.sets[0].rir = null
  assert.equal(recommendation(e, e.plan, 2.5), null)
  e.sets[0].rir = 2
  assert.equal(recommendation(e, e.plan, 2.5), 42.5)
  complete(s, e.sets[0].id, 90, time + 2000)
  assert.equal(s.timer, null)
  assert.equal(recommendation(e, e.plan, 2.5), null)
  complete(s, e.sets[0].id, 90, time + 3000)
  finish(d, time + 8000)
  start(d, 0, time + 9000)
  assert.deepEqual(
    d.active!.exercises[0].sets.map((t) => t.weight),
    [40, 40, 40],
  )
  assert.equal(latest(d.history, 'chest')!.sets[0].value, 10)
})
test('corruption, incompatible versions and broken references are rejected; v1 migrated', () => {
  const d = fresh()
  assert.throws(() => parseData({}))
  assert.throws(() => parseData({ ...d, version: 99 }))
  d.templates[0].exercises[0].exerciseId = 'missing'
  assert.throws(() => parseData(d))
  const old = {
    ...fresh(),
    version: 1,
    records: undefined,
    defaults: undefined,
    revision: undefined,
  }
  assert.equal(parseData(old).version, 2)
})
test('CSV safely handles commas, quotes, newlines and spreadsheet formula text', () => {
  const d = fresh()
  start(d, 1, time)
  const s = d.active!,
    e = s.exercises[0]
  e.sets[0].notes = '=SUM(1,2)'
  s.notes = 'A "quote"\nand newline'
  complete(s, e.sets[0].id, 90, time)
  finish(d, time + 72000)
  const csv = toCSV(d)
  assert.ok(csv.includes("'=SUM(1,2)"))
  assert.ok(csv.includes('A ""quote""\nand newline'))
  assert.ok(csv.includes('"72"'))
})
test('weekly consistency and records update after history changes', () => {
  const d = fresh()
  for (let i = 0; i < 2; i++) {
    start(d, i, time + i * 86400000)
    const s = d.active!,
      e = s.exercises[0]
    e.sets[0].weight = 40
    complete(s, e.sets[0].id, 90, s.start)
    finish(d, s.start + 4000)
  }
  const result = weekStats(d, new Date(time + 86400000))
  assert.equal(result.streak, 2)
  assert.equal(result.percent, 33)
  assert.equal(result.trainedDays, 2)
  assert.equal(mondayIndex(new Date(time)), 0)
  assert.equal(dayKey(time), '2026-12-07')
  d.history = []
  assert.deepEqual(calculateRecords(d.history), [])
})
