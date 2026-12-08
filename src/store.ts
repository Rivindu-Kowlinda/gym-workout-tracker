import { useSyncExternalStore } from 'react'
import { fresh } from './programme.ts'
import { parseData } from './model.ts'
import { dbSchema, type DB } from './schema.ts'

export const KEY = 'formset.training.v2'
const BACKUP = KEY + '.previous',
  RECOVERY = KEY + '.recovery'
let db = fresh(),
  raw: string | null = null,
  notice = '',
  blocked = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())
function read() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === raw && !blocked) return
    if (saved === null) {
      db = fresh()
      raw = null
      blocked = false
      return
    }
    try {
      const parsed = JSON.parse(saved)
      if (typeof parsed?.version === 'number' && parsed.version > 2) {
        blocked = true
        notice =
          'This device contains a newer data format. Download the recovery file in Settings before replacing it.'
        localStorage.setItem(RECOVERY, saved)
        return
      }
      db = parseData(parsed)
      raw = saved
      blocked = false
    } catch {
      localStorage.setItem(RECOVERY, saved)
      const backup = localStorage.getItem(BACKUP)
      if (!backup)
        throw Error(
          'Local data could not be read. Download the recovery file in Settings, then restore a JSON backup or explicitly clear local data.',
        )
      db = parseData(JSON.parse(backup))
      raw = JSON.stringify(db)
      localStorage.setItem(KEY, raw)
      notice =
        'Recovered the previous saved version. A copy of the unreadable data is available in Settings.'
      blocked = false
    }
  } catch (error) {
    blocked = true
    notice =
      error instanceof Error ? error.message : 'Device storage is unavailable.'
  }
}
read()
window.addEventListener('storage', (event) => {
  if (event.key === KEY || event.key === null) {
    read()
    emit()
  }
})
export function useDB() {
  return useSyncExternalStore(subscribe, () => db)
}
export function useNotice() {
  return useSyncExternalStore(subscribe, () => notice)
}
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function save(action: (state: DB) => void, replacing = false, erase = false) {
  read()
  if (blocked && !replacing) throw Error(notice)
  const candidate = structuredClone(db)
  action(candidate)
  candidate.revision = db.revision + 1
  if (!dbSchema.safeParse(candidate).success)
    throw Error('Check the entered values. Your previous data is safe.')
  const serialized = JSON.stringify(candidate)
  if (raw !== null && !erase && !blocked) localStorage.setItem(BACKUP, raw)
  localStorage.setItem(KEY, serialized)
  if (erase) {
    localStorage.removeItem(BACKUP)
    localStorage.removeItem(RECOVERY)
  }
  raw = serialized
  db = candidate
  blocked = false
}
// Stage changes synchronously before requesting the cross-tab write lock. A reload
// between the input event and lock acquisition can replay the verified snapshot.
const JOURNAL = KEY + '.pending.'
const journalKey = JOURNAL + crypto.randomUUID()
let staged: DB | null = null
let queued: { action: (d: DB) => void; replacing: boolean; erase: boolean }[] =
  []
function recoverStaged() {
  const keys = Object.keys(localStorage).filter((k) => k.startsWith(JOURNAL))
  for (const key of keys) {
    const item = localStorage.getItem(key)
    if (!item) continue
    try {
      read()
      const entry = JSON.parse(item),
        candidate = parseData(entry.candidate)
      if (db.revision === entry.base && !blocked) {
        save(
          (d) => Object.assign(d, candidate),
          entry.replacing === true,
          entry.erase === true,
        )
      } else {
        localStorage.setItem(RECOVERY, JSON.stringify(candidate))
        notice =
          'A pending change overlaps a newer save. Its recovery file is available in Settings.'
      }
      localStorage.removeItem(key)
    } catch {
      localStorage.setItem(RECOVERY, item)
      localStorage.removeItem(key)
      notice =
        'A pending save could not be recovered. Its original file is available in Settings.'
    }
  }
  emit()
}
try {
  if (Object.keys(localStorage).some((k) => k.startsWith(JOURNAL))) {
    if (navigator.locks) void navigator.locks.request(KEY, recoverStaged)
    else recoverStaged()
  }
} catch {
  notice = 'Device storage is unavailable.'
}
async function transaction(
  action: (s: DB) => void,
  replacing = false,
  erase = false,
) {
  try {
    read()
    if (blocked && !replacing) throw Error(notice)
    const base = staged && localStorage.getItem(journalKey) ? staged : db
    if (base === db) queued = []
    const candidate = structuredClone(base)
    action(candidate)
    candidate.revision = base.revision
    if (!dbSchema.safeParse(candidate).success)
      throw Error('Check the entered values. Your previous data is safe.')
    queued.push({ action, replacing, erase })
    localStorage.setItem(
      journalKey,
      JSON.stringify({ base: base.revision, candidate, replacing, erase }),
    )
    staged = candidate
    const run = () => {
      if (!staged) return true
      const current = staged,
        changes = queued
      staged = null
      queued = []
      if (!localStorage.getItem(journalKey)) return true
      read()
      save(
        (d) => {
          if (d.revision === current.revision) Object.assign(d, current)
          else for (const change of changes) change.action(d)
        },
        changes.some((c) => c.replacing),
        changes.some((c) => c.erase),
      )
      localStorage.removeItem(journalKey)
      emit()
      return true
    }
    return navigator.locks ? await navigator.locks.request(KEY, run) : run()
  } catch (error) {
    notice =
      error instanceof Error
        ? error.message
        : 'Could not save. Export a backup from Settings.'
    emit()
    return false
  }
}
export const update = (fn: (db: DB) => void) => transaction(fn)
export const restore = (replacement: DB) =>
  transaction((d) => Object.assign(d, replacement), true)
export const eraseAll = () =>
  transaction((d) => Object.assign(d, fresh()), true, true)
export function recovery() {
  try {
    return localStorage.getItem(RECOVERY)
  } catch {
    return null
  }
}
export function dismissNotice() {
  notice = ''
  emit()
}
export function download(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
