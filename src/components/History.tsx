import { useRef, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  List,
  Medal,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react'
import {
  calculateRecords,
  clock,
  dayKey,
  mondayIndex,
  newSet,
  totals,
} from '../model'
import type { DB, Session } from '../schema'
import { update } from '../store'
import { Empty, Modal } from './UI'
import { Sets } from './Workout'
const historyViews = [
  ['List', List],
  ['Calendar', CalendarDays],
] as const
const formatDate = (n: number) =>
  new Date(n).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export function HistoryPage({
  db,
  open,
}: {
  db: DB
  open: (id: string) => void
}) {
  const [view, setView] = useState('List'),
    [month, setMonth] = useState(new Date()),
    [date, setDate] = useState(''),
    [filter, setFilter] = useState(''),
    [exercise, setExercise] = useState('')
  const list = [...db.history]
    .sort((a, b) => b.start - a.start)
    .filter(
      (s) =>
        (!filter || s.name === filter) &&
        (!exercise ||
          s.exercises.some(
            (e) => e.config.id === exercise && e.sets.some((t) => t.done),
          )),
    )
  const result = list.filter(
    (s) =>
      view !== 'Calendar' ||
      (date
        ? dayKey(s.start) === date
        : new Date(s.start).getMonth() === month.getMonth() &&
          new Date(s.start).getFullYear() === month.getFullYear()),
  )
  const first = new Date(month.getFullYear(), month.getMonth(), 1),
    length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  return (
    <section className="panel padded">
      <div className="filters">
        <div className="segmented">
          {historyViews.map(([name, Icon]) => (
            <button
              key={name}
              className={view === name ? 'active' : ''}
              onClick={() => setView(name)}
            >
              <Icon size={16} />
              {name}
            </button>
          ))}
        </div>
        <label>
          Workout
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All workouts</option>
            {[...new Set(db.history.map((s) => s.name))].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Exercise
          <select
            value={exercise}
            onChange={(e) => setExercise(e.target.value)}
          >
            <option value="">All exercises</option>
            {[
              ...new Map(
                db.history
                  .flatMap((s) => s.exercises)
                  .map((e) => [e.config.id, e.config.name]),
              ).entries(),
            ].map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {view === 'Calendar' && (
        <div className="calendar">
          <div className="between">
            <button
              className="icon-button"
              aria-label="Previous month"
              onClick={() => {
                setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
                setDate('')
              }}
            >
              <ChevronLeft />
            </button>
            <h3>
              {month.toLocaleDateString('en-GB', {
                month: 'long',
                year: 'numeric',
              })}
            </h3>
            <button
              className="icon-button"
              aria-label="Next month"
              onClick={() => {
                setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
                setDate('')
              }}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="calendar-grid">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((n, i) => (
              <small key={i}>{n}</small>
            ))}
            {Array.from({ length: mondayIndex(first) }, (_, i) => (
              <span key={'empty' + i} />
            ))}
            {Array.from({ length }, (_, i) => {
              const key = dayKey(
                  new Date(month.getFullYear(), month.getMonth(), i + 1),
                ),
                count = list.filter((s) => dayKey(s.start) === key).length
              return (
                <button
                  key={key}
                  aria-label={key + ', ' + count + ' workouts'}
                  className={
                    (date === key ? 'selected ' : '') +
                    (count ? 'has-session' : '')
                  }
                  onClick={() => setDate(date === key ? '' : key)}
                >
                  {i + 1}
                  {count > 0 && <i />}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div className="section-head">
        <h2>{date && view === 'Calendar' ? date : 'Sessions'}</h2>
        <span className="counter">{result.length} TOTAL</span>
      </div>
      {result.length ? (
        result.map((s) => (
          <button key={s.id} className="row-button" onClick={() => open(s.id)}>
            <span className="row-icon">
              <Dumbbell />
            </span>
            <span>
              <b>{s.name}</b>
              <small>
                {formatDate(s.start)} · {totals(s).sets} sets ·{' '}
                {clock(s.end! - s.start)}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))
      ) : (
        <Empty
          icon={<ClipboardList />}
          heading={
            db.history.length
              ? 'No matching sessions'
              : 'Your history starts here'
          }
        >
          {db.history.length
            ? 'Try a different date or filter.'
            : 'Finish a workout to see your session, set details and records.'}
        </Empty>
      )}
    </section>
  )
}
export function SessionDetail({
  db,
  id,
  close,
}: {
  db: DB
  id: string
  close: () => void
}) {
  const s = db.history.find((x) => x.id === id),
    [draft, setDraft] = useState<Session | null>(null),
    [deleting, setDeleting] = useState(false),
    [confirmEdit, setConfirmEdit] = useState(false)
  const editBase = useRef('')
  if (!s) return null
  const t = totals(s),
    last = db.history
      .filter((x) => x.day === s.day && x.start < s.start)
      .sort((a, b) => b.start - a.start)[0],
    records = db.records.filter((r) => r.sessionId === id)
  const edit = (fn: (j: Session) => void) =>
    setDraft((old) => {
      const next = structuredClone(old!)
      fn(next)
      return next
    })
  const save = async () => {
    if (!draft) return
    const ok = await update((d) => {
      const i = d.history.findIndex((x) => x.id === id)
      if (i < 0) throw Error('This workout was deleted in another tab.')
      if (JSON.stringify(d.history[i]) !== editBase.current)
        throw Error(
          'This session changed in another tab. Reopen it to edit the latest version.',
        )
      d.history[i] = draft
      d.records = calculateRecords(d.history)
    })
    if (ok) setDraft(null)
  }
  return (
    <Modal
      wide
      title={draft ? 'Edit session' : s.name}
      close={() => (draft ? setConfirmEdit(true) : close())}
    >
      {deleting ? (
        <>
          <p>
            Delete this workout and remove its contributions to your records and
            analytics?
          </p>
          <div className="session-actions">
            <button className="secondary" onClick={() => setDeleting(false)}>
              Cancel
            </button>
            <button
              className="danger-button"
              onClick={async () => {
                if (
                  await update((d) => {
                    d.history = d.history.filter((x) => x.id !== id)
                    d.records = calculateRecords(d.history)
                  })
                )
                  close()
              }}
            >
              Delete workout
            </button>
          </div>
        </>
      ) : draft ? (
        <>
          <label>
            Workout name
            <input
              value={draft.name}
              maxLength={200}
              onChange={(ev) =>
                edit((d) => {
                  d.name = ev.target.value
                })
              }
            />
          </label>
          <label>
            Start date and time
            <input
              type="datetime-local"
              step="1"
              value={new Date(
                draft.start - new Date(draft.start).getTimezoneOffset() * 60000,
              )
                .toISOString()
                .slice(0, 19)}
              onChange={(ev) => {
                const start = new Date(ev.target.value).getTime()
                if (Number.isFinite(start) && start >= 0)
                  edit((d) => {
                    const shift = start - d.start
                    d.start = start
                    d.checkpoint += shift
                    d.end = d.end! + shift
                  })
              }}
            />
          </label>
          <label>
            Session notes
            <textarea
              value={draft.notes}
              maxLength={5000}
              onChange={(ev) =>
                edit((d) => {
                  d.notes = ev.target.value
                })
              }
            />
          </label>
          {draft.exercises.map((e, i) => (
            <section className="edit-exercise" key={i}>
              <h3>{e.config.name}</h3>
              <Sets
                log={e}
                edit={(id, patch) =>
                  edit((d) =>
                    Object.assign(
                      d.exercises[i].sets.find((t) => t.id === id)!,
                      patch,
                    ),
                  )
                }
                toggle={(id) =>
                  edit((d) => {
                    const t = d.exercises[i].sets.find((x) => x.id === id)!
                    t.done = !t.done
                  })
                }
                remove={(id) =>
                  edit((d) => {
                    d.exercises[i].sets = d.exercises[i].sets.filter(
                      (t) => t.id !== id,
                    )
                  })
                }
              />
              <button
                className="text-link"
                disabled={e.sets.length >= 100}
                onClick={() =>
                  edit((d) =>
                    d.exercises[i].sets.push(newSet(e.config, e.plan)),
                  )
                }
              >
                <Plus />
                Add set
              </button>
            </section>
          ))}
          <button
            className="primary stretch"
            disabled={!draft.name.trim() || !totals(draft).sets}
            onClick={save}
          >
            <Save />
            Save changes
          </button>
          {confirmEdit && (
            <div className="notice">
              Discard unsaved edits?
              <div className="session-actions">
                <button
                  className="secondary"
                  onClick={() => setConfirmEdit(false)}
                >
                  Keep editing
                </button>
                <button
                  className="danger-button"
                  onClick={() => {
                    setDraft(null)
                    setConfirmEdit(false)
                  }}
                >
                  Discard edits
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="muted">{formatDate(s.start)}</p>
          <div className="summary-grid">
            {[
              ['Elapsed', clock(s.end! - s.start)],
              ['Active', clock(s.activeMs)],
              ['Rest', clock(s.restMs)],
              ['Paused', clock(s.pausedMs)],
              [
                'Exercises completed',
                s.exercises.filter((e) => e.sets.every((t) => t.done)).length +
                  ' / ' +
                  s.exercises.length,
              ],
              ['Sets logged', t.sets],
              ['Total reps', t.reps],
              ['Lifting volume', t.volume.toLocaleString() + ' kg'],
              ['Cardio', t.cardio + ' min'],
            ].map(([name, v]) => (
              <div key={name}>
                <small>{name}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <h3>Previous equivalent workout</h3>
          <p className="muted">
            {last
              ? 'Compared with ' +
                formatDate(last.start) +
                ', lifting volume changed by ' +
                (t.volume - totals(last).volume).toLocaleString('en-GB', {
                  signDisplay: 'always',
                }) +
                ' kg and completed sets by ' +
                (t.sets - totals(last).sets).toLocaleString('en-GB', {
                  signDisplay: 'always',
                }) +
                '.'
              : 'This is your first recorded session for this training day.'}
          </p>
          <h3>Personal records</h3>
          {records.length ? (
            <div className="record-list">
              {records.map((r, i) => (
                <p key={i}>
                  <Medal size={15} />
                  {r.name} · {r.value} {r.unit}
                </p>
              ))}
            </div>
          ) : (
            <p className="muted">No new records this session.</p>
          )}
          <h3>Exercise log</h3>
          {s.exercises.map((e, i) => (
            <details className="history-exercise" key={i}>
              <summary>
                <b>{e.config.name}</b>
                <small>
                  {e.sets.filter((t) => t.done).length} sets ·{' '}
                  {clock(e.activeMs)}
                </small>
              </summary>
              {e.sets.map((t, j) => (
                <p className="small" key={t.id}>
                  Set {j + 1} · {t.done ? 'Logged' : 'Unlogged'} ·{' '}
                  {e.config.weighted ? t.weight + ' kg × ' : ''}
                  {t.value} {e.config.mode}
                  {e.config.perSide ? ' per side' : ''}
                  {t.rir !== null ? ' · ' + t.rir + ' RIR' : ''}
                  {t.notes ? ' · ' + t.notes : ''}
                </p>
              ))}
              {e.skipped && <small>Skipped remaining sets</small>}
            </details>
          ))}
          <h3>Session notes</h3>
          <p className="muted">{s.notes || 'No notes recorded.'}</p>
          <div className="session-actions">
            <button
              className="secondary"
              onClick={() => {
                editBase.current = JSON.stringify(s)
                setDraft(structuredClone(s))
              }}
            >
              <Pencil />
              Edit session
            </button>
            <button
              className="text-link danger"
              onClick={() => setDeleting(true)}
            >
              <Trash2 />
              Delete
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
