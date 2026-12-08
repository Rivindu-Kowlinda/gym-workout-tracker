import { z } from 'zod'
const text = z.string().trim().min(1).max(200)
const count = z.number().int().min(1).max(100)
const duration = z.number().finite().nonnegative().max(9e15)
const target = z.number().int().min(1).max(86400)
const day = z.number().int().min(0).max(6)
const stamp = z.number().int().nonnegative().max(8640000000000000)
export const exerciseSchema = z.object({
  id: text,
  name: text,
  muscle: text,
  equipment: text,
  mode: z.enum(['reps', 'sec', 'min']),
  perSide: z.boolean(),
  weighted: z.boolean(),
  cardio: z.boolean(),
  instruction: z.string().max(1800),
  mistake: z.string().max(1000),
  media: z.array(z.string().regex(/^[\w-]+$/)).max(10),
})
export const prescriptionSchema = z
  .object({
    exerciseId: text,
    sets: count,
    min: target,
    max: target,
    rest: z.number().int().min(0).max(3600),
    restMax: z.number().int().min(0).max(3600),
  })
  .refine(
    (p) => p.min <= p.max && p.rest <= p.restMax,
    'Check the target or rest range.',
  )
export const templateSchema = z.object({
  day,
  name: text,
  exercises: z.array(prescriptionSchema).max(40),
})
const setSchema = z
  .object({
    id: text,
    weight: z.number().min(0).max(3000),
    value: z.number().int().min(0).max(86400),
    rir: z.number().int().min(0).max(10).nullable(),
    notes: z.string().max(2000),
    done: z.boolean(),
  })
  .refine(
    (s) => !s.done || s.value > 0,
    'Completed sets need a positive result.',
  )
const logSchema = z.object({
  config: exerciseSchema,
  plan: prescriptionSchema,
  sets: z.array(setSchema).min(1).max(100),
  activeMs: duration,
  skipped: z.boolean(),
  decision: z.enum(['accepted', 'rejected']).nullable(),
})
const timerSchema = z.object({
  deadline: stamp.nullable(),
  remaining: duration,
  span: duration,
  manualPause: z.boolean(),
  kind: z.enum(['Set rest', 'Exercise rest']),
})
export const sessionSchema = z
  .object({
    id: text,
    day,
    name: text,
    start: stamp,
    end: stamp.nullable(),
    checkpoint: stamp,
    paused: z.boolean(),
    activeMs: duration,
    restMs: duration,
    pausedMs: duration,
    index: z.number().int().min(0),
    exercises: z.array(logSchema).min(1).max(40),
    timer: timerSchema.nullable(),
    notes: z.string().max(5000),
  })
  .refine(
    (s) =>
      s.index < s.exercises.length &&
      s.checkpoint >= s.start &&
      (s.end === null || s.end >= s.start),
    'Invalid session clock or exercise.',
  )
const settingsSchema = z.object({
  sound: z.boolean(),
  vibration: z.boolean(),
  between: z.number().int().min(0).max(3600),
  increment: z.number().min(0.1).max(100),
  increments: z.record(z.number().min(0.1).max(100)),
})
export const recordSchema = z.object({
  exerciseId: text,
  name: text,
  type: z.enum(['Weight', 'Reps', 'Duration']),
  value: z.number().nonnegative(),
  unit: text,
  sessionId: text,
})
export const dbSchema = z
  .object({
    version: z.literal(2),
    revision: z.number().int().nonnegative(),
    catalog: z.array(exerciseSchema).min(1).max(2000),
    defaults: z.array(templateSchema).length(7),
    templates: z.array(templateSchema).length(7),
    history: z.array(sessionSchema).max(50000),
    active: sessionSchema.nullable(),
    settings: settingsSchema,
    records: z.array(recordSchema),
  })
  .superRefine((db, ctx) => {
    const ids = new Set(db.catalog.map((e) => e.id))
    const sessions = new Set(db.history.map((s) => s.id))
    if (
      ids.size !== db.catalog.length ||
      sessions.size !== db.history.length ||
      db.history.some((s) => s.end === null) ||
      (db.active && (db.active.end !== null || sessions.has(db.active.id)))
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Duplicate IDs or invalid session state.',
      })
    for (const days of [db.defaults, db.templates])
      if (
        days.some(
          (t, i) =>
            t.day !== i ||
            (i < 6 && !t.exercises.length) ||
            (i === 6 && t.exercises.length) ||
            t.exercises.some((p) => !ids.has(p.exerciseId)),
        )
      )
        ctx.addIssue({
          code: 'custom',
          message: 'Invalid weekly plan or exercise reference.',
        })
  })
export type Exercise = z.infer<typeof exerciseSchema>
export type Plan = z.infer<typeof prescriptionSchema>
export type Template = z.infer<typeof templateSchema>
export type LoggedSet = z.infer<typeof setSchema>
export type ExerciseLog = z.infer<typeof logSchema>
export type Session = z.infer<typeof sessionSchema>
export type DB = z.infer<typeof dbSchema>
export type RecordEntry = z.infer<typeof recordSchema>
