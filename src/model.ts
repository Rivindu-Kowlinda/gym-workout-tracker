import {
  dbSchema,
  type DB,
  type Exercise,
  type ExerciseLog,
  type LoggedSet,
  type Plan,
  type RecordEntry,
  type Session,
  type Template,
} from './schema.ts'
import { fresh } from './programme.ts'
const uid = () => globalThis.crypto.randomUUID()
export const mondayIndex = (date = new Date()) => (date.getDay() + 6) % 7
export function dayKey(time: number | Date) {
  const date = new Date(time)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function offsetDate(date: Date, days: number) {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}
export function weekStart(date = new Date()) {
  const monday = offsetDate(date, -mondayIndex(date))
  monday.setHours(0, 0, 0, 0)
  return monday
}
export function latest(history: Session[], id: string) {
  for (const s of [...history].sort((a, b) => b.start - a.start)) {
    const ex = s.exercises.find(
      (e) => e.config.id === id && e.sets.some((t) => t.done),
    )
    if (ex) return ex
  }
}
export function newSet(
  ex: Exercise,
  plan: Plan,
  previous?: LoggedSet,
): LoggedSet {
  return {
    id: uid(),
    weight: ex.weighted ? (previous?.weight ?? 0) : 0,
    value: previous?.value ?? plan.min,
    rir: null,
    notes: '',
    done: false,
  }
}
export function newLog(db: DB, plan: Plan): ExerciseLog {
  const config = structuredClone(
    db.catalog.find((e) => e.id === plan.exerciseId)!,
  )
  const last = latest(db.history, config.id)?.sets.filter((s) => s.done) ?? []
  return {
    config,
    plan: { ...plan },
    sets: Array.from({ length: plan.sets }, (_, i) =>
      newSet(config, plan, last[i] ?? last.at(-1)),
    ),
    activeMs: 0,
    skipped: false,
    decision: null,
  }
}
export function start(db: DB, day: number, now = Date.now()) {
  if (db.active) return
  const plan = db.templates[day]
  if (!plan?.exercises.length) return
  db.active = {
    id: uid(),
    day,
    name: plan.name,
    start: now,
    end: null,
    checkpoint: now,
    paused: false,
    activeMs: 0,
    restMs: 0,
    pausedMs: 0,
    index: 0,
    timer: null,
    notes: '',
    exercises: plan.exercises.map((p) => newLog(db, p)),
  }
}
// Reconcile real timestamps before every transition. An expired rest can consume only
// the part of the interval up to its deadline, even after a long background suspension.
export function settle(s: Session, now = Date.now()) {
  if (s.end !== null) return
  const end = Math.max(now, s.checkpoint),
    delta = end - s.checkpoint
  if (s.paused) s.pausedMs += delta
  else {
    const rest = s.timer
      ? s.timer.deadline === null
        ? delta
        : Math.max(0, Math.min(end, s.timer.deadline) - s.checkpoint)
      : 0
    s.restMs += rest
    s.activeMs += delta - rest
    s.exercises[s.index].activeMs += delta - rest
    if (s.timer?.deadline != null) {
      s.timer.remaining = Math.max(0, s.timer.deadline - end)
      if (!s.timer.remaining) s.timer = null
    }
  }
  s.checkpoint = end
}
export function rest(
  s: Session,
  seconds: number,
  kind: 'Set rest' | 'Exercise rest',
  now = Date.now(),
) {
  settle(s, now)
  s.timer =
    seconds > 0
      ? {
          deadline: s.paused ? null : s.checkpoint + seconds * 1000,
          remaining: seconds * 1000,
          span: seconds * 1000,
          manualPause: false,
          kind,
        }
      : null
}
export function togglePause(s: Session, now = Date.now()) {
  settle(s, now)
  s.paused = !s.paused
  if (s.timer)
    s.timer.deadline =
      s.paused || s.timer.manualPause ? null : s.checkpoint + s.timer.remaining
}
export function toggleRest(s: Session, now = Date.now()) {
  settle(s, now)
  if (!s.timer || s.paused) return
  s.timer.manualPause = !s.timer.manualPause
  s.timer.deadline = s.timer.manualPause
    ? null
    : s.checkpoint + s.timer.remaining
}
export function adjustRest(s: Session, seconds: number, now = Date.now()) {
  settle(s, now)
  if (!s.timer) return
  s.timer.remaining = Math.max(0, s.timer.remaining + seconds * 1000)
  s.timer.span = Math.max(s.timer.span, s.timer.remaining)
  if (!s.timer.remaining) s.timer = null
  else if (s.timer.deadline !== null)
    s.timer.deadline = s.checkpoint + s.timer.remaining
}
export function complete(
  s: Session,
  id: string,
  between: number,
  now = Date.now(),
) {
  settle(s, now)
  if (s.paused) return
  const e = s.exercises[s.index],
    set = e.sets.find((t) => t.id === id)
  if (!set || !set.value) return
  set.done = !set.done
  if (!set.done) {
    s.timer = null
    return
  }
  e.skipped = false
  const next = e.sets.every((t) => t.done) && s.index < s.exercises.length - 1
  rest(
    s,
    next ? between : e.plan.rest,
    next ? 'Exercise rest' : 'Set rest',
    now,
  )
}
export function move(s: Session, index: number, now = Date.now()) {
  settle(s, now)
  if (s.paused || !s.exercises[index]) return
  s.index = index
}
export function totals(s: Session) {
  let sets = 0,
    reps = 0,
    volume = 0,
    cardio = 0,
    exercises = 0
  for (const e of s.exercises) {
    if (e.sets.some((t) => t.done)) exercises++
    for (const t of e.sets.filter((t) => t.done)) {
      sets++
      const n = t.value * (e.config.perSide ? 2 : 1)
      if (e.config.mode === 'reps') {
        reps += n
        volume += n * t.weight
      }
      if (e.config.cardio) cardio += n * (e.config.mode === 'min' ? 1 : 1 / 60)
    }
  }
  return { sets, reps, volume, cardio, exercises }
}
export function calculateRecords(history: Session[]) {
  const best = new Map<string, number>(),
    records: RecordEntry[] = []
  for (const s of [...history].sort((a, b) => a.start - b.start)) {
    const candidates = new Map<string, RecordEntry>()
    for (const e of s.exercises)
      for (const t of e.sets.filter((t) => t.done)) {
        const add = (
          type: RecordEntry['type'],
          value: number,
          unit: string,
          key: string,
        ) => {
          if (value > 0 && value > (candidates.get(key)?.value ?? 0))
            candidates.set(key, {
              exerciseId: e.config.id,
              name: e.config.name,
              type,
              value,
              unit,
              sessionId: s.id,
            })
        }
        if (e.config.weighted)
          add('Weight', t.weight, 'kg', e.config.id + '-kg')
        if (e.config.mode === 'reps')
          add(
            'Reps',
            t.value,
            t.weight ? 'reps at ' + t.weight + ' kg' : 'reps',
            e.config.id + '-reps-' + t.weight,
          )
        else add('Duration', t.value, e.config.mode, e.config.id + '-time')
      }
    for (const [key, r] of candidates) {
      const prev = best.get(key)
      if (prev === undefined || r.value > prev) {
        best.set(key, r.value)
        records.push(r)
      }
    }
  }
  return records
}
export function finish(db: DB, now = Date.now()) {
  const s = db.active
  if (!s || !totals(s).sets) return
  settle(s, now)
  s.end = s.checkpoint
  s.timer = null
  s.paused = false
  db.history.push(s)
  db.active = null
  db.records = calculateRecords(db.history)
  return s.id
}
export function recommendation(
  previous: ExerciseLog | undefined,
  plan: Plan,
  increment: number,
) {
  if (!previous || !previous.config.weighted || previous.config.mode !== 'reps')
    return null
  const sets = previous.sets.filter((t) => t.done),
    weight = sets[0]?.weight
  if (
    !weight ||
    sets.length < Math.max(plan.sets, previous.plan.sets) ||
    !sets.every(
      (t) =>
        t.value >= Math.max(plan.max, previous.plan.max) &&
        t.weight === weight &&
        t.rir !== null &&
        t.rir >= 2,
    )
  )
    return null
  return Math.round((weight + increment) * 100) / 100
}
export function weekStats(db: DB, now = new Date()) {
  const monday = weekStart(now),
    next = offsetDate(monday, 7)
  const sessions = db.history.filter(
    (s) => s.start >= +monday && s.start < +next,
  )
  const trained = new Set(db.history.map((s) => dayKey(s.start)))
  let streak = 0,
    cursor = now
  if (!trained.has(dayKey(now))) cursor = offsetDate(now, -1)
  while (true) {
    if (trained.has(dayKey(cursor))) streak++
    else if (mondayIndex(cursor) !== 6) break
    cursor = offsetDate(cursor, -1)
  }
  const trainedDays = new Set(sessions.map((s) => s.day)).size
  return {
    sessions,
    streak,
    trainedDays,
    percent: Math.round((trainedDays / 6) * 100),
    minutes: Math.round(
      sessions.reduce((n, s) => n + s.activeMs + s.restMs, 0) / 60000,
    ),
  }
}
export function estimated(t: Template, db: DB) {
  const seconds =
    t.exercises.reduce((v, p) => {
      const e = db.catalog.find((x) => x.id === p.exerciseId)!
      const working =
        ((p.max + p.min) / 2) *
        (e.mode === 'min' ? 60 : e.mode === 'sec' ? 1 : 3) *
        (e.perSide ? 2 : 1)
      return v + p.sets * working + ((p.sets - 1) * (p.rest + p.restMax)) / 2
    }, 0) +
    Math.max(0, t.exercises.length - 1) * db.settings.between
  return Math.max(5, Math.round(seconds / 300) * 5)
}
export const range = (a: number, b: number) =>
  a === b ? String(a) : a + '–' + b
export function targetText(p: Plan, e: Exercise) {
  return (
    range(p.min, p.max) +
    ' ' +
    (e.mode === 'reps' ? 'reps' : e.mode) +
    (e.perSide ? ' / side' : '')
  )
}
export function clock(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(sec / 3600)
  return (
    (h ? h + ':' : '') +
    String(Math.floor(sec / 60) % 60).padStart(h ? 2 : 1, '0') +
    ':' +
    String(sec % 60).padStart(2, '0')
  )
}
export function parseData(data: unknown): DB {
  let value = data
  if (
    value &&
    typeof value === 'object' &&
    'version' in value &&
    value.version === 1
  ) {
    const old = value as Partial<DB>
    value = {
      ...old,
      version: 2,
      revision: old.revision ?? 0,
      defaults: old.defaults ?? fresh().defaults,
      records: [],
      settings: { ...fresh().settings, ...old.settings },
    }
  }
  const result = dbSchema.safeParse(value)
  if (!result.success)
    throw Error('This file does not contain a valid supported Formset backup.')
  const db = result.data
  db.records = calculateRecords(db.history)
  return db
}
export function toCSV(db: DB) {
  const rows: (number | string)[][] = [
    [
      'Session ID',
      'Date',
      'Workout',
      'Exercise',
      'Set',
      'Completed',
      'Weight (kg)',
      'Result',
      'Unit',
      'Per side',
      'RIR',
      'Set notes',
      'Exercise active (s)',
      'Elapsed (s)',
      'Rest (s)',
      'Session notes',
    ],
  ]
  for (const s of db.history)
    for (const e of s.exercises)
      e.sets.forEach((t, i) =>
        rows.push([
          s.id,
          new Date(s.start).toISOString(),
          s.name,
          e.config.name,
          i + 1,
          t.done ? 'Yes' : 'No',
          e.config.weighted ? t.weight : '',
          t.value,
          e.config.mode,
          e.config.perSide ? 'Yes' : 'No',
          t.rir ?? '',
          t.notes,
          Math.round(e.activeMs / 1000),
          Math.round(((s.end ?? s.checkpoint) - s.start) / 1000),
          Math.round(s.restMs / 1000),
          s.notes,
        ]),
      )
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((cell) => {
            let str = String(cell)
            if (typeof cell === 'string' && /^[\s]*[=+@\-]/.test(str))
              str = "'" + str
            return '"' + str.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n')
  )
}
