import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  Database,
  Download,
  Dumbbell,
  FileSpreadsheet,
  HardDrive,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react'
import type { DB, Exercise, Template } from '../schema'
import { exerciseSchema, templateSchema } from '../schema'
import { days, fresh } from '../programme'
import { dayKey, mondayIndex, parseData, toCSV } from '../model'
import { download, eraseAll, recovery, restore, update } from '../store'
import { Modal, NumberField, RowButton } from './UI'

function PlanEditor({ db, close }: { db: DB; close: () => void }) {
  const [day, setDay] = useState(Math.min(mondayIndex(), 5)),
    [plans, setPlans] = useState(() => structuredClone(db.templates)),
    [add, setAdd] = useState(db.catalog[0].id),
    [error, setError] = useState('')
  const initialPlans = useRef(db.templates)
  const plan = plans[day]
  const edit = (fn: (p: Template) => void) =>
    setPlans((old) => {
      const next = structuredClone(old)
      fn(next[day])
      return next
    })
  const move = (i: number, dir: number) =>
    edit((p) => {
      ;[p.exercises[i], p.exercises[i + dir]] = [
        p.exercises[i + dir],
        p.exercises[i],
      ]
    })
  return (
    <Modal wide title="Edit weekly programme" close={close}>
      <label>
        Training day
        <select value={day} onChange={(e) => setDay(+e.target.value)}>
          {days.slice(0, 6).map((n, i) => (
            <option key={n} value={i}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        Workout name
        <input
          value={plan.name}
          maxLength={200}
          onChange={(e) =>
            edit((p) => {
              p.name = e.target.value
            })
          }
        />
      </label>
      <div className="template-list">
        {plan.exercises.map((p, i) => (
          <details className="template-exercise" key={i + '-' + p.exerciseId}>
            <summary>
              <span className="index">{i + 1}</span>
              <b>{db.catalog.find((e) => e.id === p.exerciseId)?.name}</b>
              <ChevronDown size={16} />
            </summary>
            <label>
              Exercise
              <select
                value={p.exerciseId}
                onChange={(e) =>
                  edit((t) => {
                    const id = e.target.value
                    const original = db.defaults
                      .flatMap((x) => x.exercises)
                      .find((x) => x.exerciseId === id)
                    t.exercises[i] = original
                      ? { ...original }
                      : { ...p, exerciseId: id }
                  })
                }
              >
                {db.catalog.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="field-grid">
              {(
                [
                  ['sets', 'Sets', 1, 100],
                  ['min', 'Target min', 1, 86400],
                  ['max', 'Target max', 1, 86400],
                  ['rest', 'Rest default (sec)', 0, 3600],
                  ['restMax', 'Rest max (sec)', 0, 3600],
                ] as const
              ).map(([key, label, min, max]) => (
                <label key={key}>
                  {label}
                  <NumberField
                    label={label}
                    min={min}
                    max={max}
                    value={p[key]}
                    onSave={(v) =>
                      edit((t) => {
                        t.exercises[i][key] = v ?? min
                        if (key === 'rest')
                          t.exercises[i].restMax = Math.max(
                            v ?? 0,
                            t.exercises[i].restMax,
                          )
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="inline-actions">
              <button
                className="secondary"
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
                Up
              </button>
              <button
                className="secondary"
                disabled={i === plan.exercises.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
                Down
              </button>
              <button
                className="text-link danger"
                disabled={plan.exercises.length === 1}
                onClick={() => edit((t) => t.exercises.splice(i, 1))}
              >
                <Trash2 />
                Remove
              </button>
            </div>
          </details>
        ))}
      </div>
      <label>
        Add exercise
        <select value={add} onChange={(e) => setAdd(e.target.value)}>
          {db.catalog.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="secondary"
        disabled={plan.exercises.length >= 40}
        onClick={() =>
          edit((t) => {
            const source = db.defaults
              .flatMap((w) => w.exercises)
              .find((p) => p.exerciseId === add)
            t.exercises.push(
              source
                ? { ...source }
                : {
                    exerciseId: add,
                    sets: 2,
                    min: 8,
                    max: 12,
                    rest: 60,
                    restMax: 90,
                  },
            )
          })
        }
      >
        <Plus />
        Add to {days[day]}
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button
        className="primary stretch"
        onClick={async () => {
          if (!plans.every((p) => templateSchema.safeParse(p).success)) {
            setError(
              'Enter a workout name and a maximum at least as large as each minimum.',
            )
            return
          }
          if (
            await update((d) => {
              plans.forEach((plan, index) => {
                const before = JSON.stringify(initialPlans.current[index])
                if (JSON.stringify(plan) === before) return
                if (JSON.stringify(d.templates[index]) !== before)
                  throw Error(
                    days[index] +
                      ' changed in another tab. Reopen the programme to edit the latest version.',
                  )
                d.templates[index] = plan
              })
            })
          )
            close()
        }}
      >
        <Save />
        Save programme
      </button>
    </Modal>
  )
}
function Library({ db, close }: { db: DB; close: () => void }) {
  const [id, setId] = useState(db.catalog[0].id),
    [draft, setDraft] = useState<Exercise>({ ...db.catalog[0] }),
    [increment, setIncrement] = useState(
      db.settings.increments[id] ?? db.settings.increment,
    ),
    [error, setError] = useState('')
  const choose = (key: string) => {
    setId(key)
    setError('')
    setIncrement(db.settings.increments[key] ?? db.settings.increment)
    setDraft(
      key === 'new'
        ? {
            ...db.catalog[0],
            id: crypto.randomUUID(),
            name: '',
            muscle: '',
            equipment: '',
            instruction: '',
            mistake: '',
            media: [],
          }
        : structuredClone(db.catalog.find((e) => e.id === key)!),
    )
  }
  const set = (patch: Partial<Exercise>) =>
    setDraft((x) => ({ ...x, ...patch }))
  return (
    <Modal title="Exercise library" close={close}>
      <label>
        Exercise
        <select value={id} onChange={(e) => choose(e.target.value)}>
          {db.catalog.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
          <option value="new">+ Create custom exercise</option>
        </select>
      </label>
      {(
        [
          ['name', 'Exercise name'],
          ['muscle', 'Primary muscle group'],
          ['equipment', 'Equipment'],
          ['instruction', 'Technique'],
          ['mistake', 'Common mistakes'],
        ] as const
      ).map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            value={draft[key]}
            maxLength={
              key === 'instruction' ? 1800 : key === 'mistake' ? 1000 : 200
            }
            onChange={(e) => set({ [key]: e.target.value })}
          />
        </label>
      ))}
      <div className="field-grid">
        <label>
          Log as
          <select
            value={draft.mode}
            onChange={(e) => set({ mode: e.target.value as Exercise['mode'] })}
          >
            <option value="reps">Repetitions</option>
            <option value="sec">Seconds</option>
            <option value="min">Minutes</option>
          </select>
        </label>
        <label>
          Weight increment (kg)
          <NumberField
            value={increment}
            label="Exercise increment"
            min={0.1}
            max={100}
            step={0.1}
            onSave={(n) => setIncrement(n ?? 2.5)}
          />
        </label>
      </div>
      {(
        [
          ['perSide', 'Target applies to each side'],
          ['weighted', 'Record weight'],
          ['cardio', 'Count towards cardio minutes'],
        ] as const
      ).map(([key, label]) => (
        <label className="check-label" key={key}>
          <input
            type="checkbox"
            checked={draft[key]}
            onChange={(e) => set({ [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      {error && <p className="error">{error}</p>}
      <button
        className="primary stretch"
        onClick={async () => {
          if (
            !exerciseSchema.safeParse(draft).success ||
            (draft.cardio && draft.mode === 'reps')
          ) {
            setError(
              'Enter a name, muscle and equipment. Cardio exercises need a timed unit.',
            )
            return
          }
          const original = db.catalog.find((e) => e.id === id)
          const changed = { ...draft }
          if (
            original &&
            (draft.name !== original.name ||
              draft.equipment !== original.equipment ||
              draft.mode !== original.mode)
          )
            changed.media = []
          if (
            await update((d) => {
              const i = d.catalog.findIndex((e) => e.id === id)
              if (i < 0) d.catalog.push(changed)
              else d.catalog[i] = changed
              d.settings.increments[changed.id] = increment
            })
          )
            close()
        }}
      >
        <Save />
        Save exercise
      </button>
    </Modal>
  )
}
export default function Settings({
  db,
  offline,
}: {
  db: DB
  offline: boolean
}) {
  const [modal, setModal] = useState(''),
    [pending, setPending] = useState<DB | null>(null),
    [message, setMessage] = useState(''),
    [typed, setTyped] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const exportJSON = () =>
    download(
      'formset-backup-' + dayKey(Date.now()) + '.json',
      JSON.stringify(db, null, 2),
      'application/json',
    )
  return (
    <div className="settings-grid">
      <div className="main-column">
        <section className="panel padded">
          <div className="title-icon">
            <SlidersHorizontal />
            <h2>Training preferences</h2>
          </div>
          <div className="setting">
            <span>
              <b>Rest timer sound</b>
              <small>Play a tone when rest ends.</small>
            </span>
            <button
              className={'switch ' + (db.settings.sound ? 'on' : '')}
              role="switch"
              aria-label="Rest timer sound"
              aria-checked={db.settings.sound}
              onClick={() =>
                update((d) => {
                  d.settings.sound = !d.settings.sound
                })
              }
            >
              <i />
            </button>
          </div>
          <div className="setting">
            <span>
              <b>Vibration</b>
              <small>On supported devices.</small>
            </span>
            <button
              className={'switch ' + (db.settings.vibration ? 'on' : '')}
              role="switch"
              aria-label="Vibration"
              aria-checked={db.settings.vibration}
              onClick={() =>
                update((d) => {
                  d.settings.vibration = !d.settings.vibration
                })
              }
            >
              <i />
            </button>
          </div>
          <label className="setting">
            <span>
              <b>Between exercises</b>
              <small>Rest in seconds.</small>
            </span>
            <NumberField
              label="Between-exercise rest"
              min={0}
              max={3600}
              value={db.settings.between}
              onSave={(v) =>
                update((d) => {
                  d.settings.between = v ?? 0
                })
              }
            />
          </label>
          <label className="setting">
            <span>
              <b>Weight increment</b>
              <small>Default suggestion in kilograms.</small>
            </span>
            <NumberField
              label="Weight increment"
              min={0.1}
              max={100}
              step={0.1}
              value={db.settings.increment}
              onSave={(v) =>
                update((d) => {
                  d.settings.increment = v ?? 2.5
                })
              }
            />
          </label>
        </section>
        <section className="panel padded">
          <div className="title-icon">
            <Dumbbell />
            <h2>Programme</h2>
          </div>
          <RowButton
            icon={<CalendarDays />}
            title="Edit weekly programme"
            detail="Days, exercise order, sets, targets and rest"
            onClick={() => setModal('plan')}
          />
          <RowButton
            icon={<Dumbbell />}
            title="Exercise library"
            detail="Movements, technique and weight increments"
            onClick={() => setModal('library')}
          />
          <RowButton
            icon={<RotateCcw />}
            title="Reset default programme"
            detail="Restore the original weekly split"
            onClick={() => setModal('reset')}
          />
        </section>
      </div>
      <div className="side-column">
        <section className="panel padded">
          <div className="title-icon">
            <Database />
            <h2>Local data</h2>
          </div>
          <p className="muted">
            Your browser can clear or evict device storage. Export a JSON backup
            regularly to keep a reliable copy.
          </p>
          <RowButton
            icon={<Download />}
            title="Export JSON backup"
            onClick={exportJSON}
          />
          <RowButton
            icon={<Upload />}
            title="Restore JSON backup"
            onClick={() => input.current?.click()}
          />
          <input
            ref={input}
            className="sr-only"
            type="file"
            accept=".json,application/json"
            aria-label="Import JSON backup"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                if (f.size > 30e6)
                  throw Error('This file exceeds the 30 MB import limit.')
                setPending(parseData(JSON.parse(await f.text())))
                setModal('import')
                setMessage('')
              } catch (err) {
                setMessage(
                  err instanceof Error ? err.message : 'Could not read backup.',
                )
              }
            }}
          />
          <RowButton
            icon={<FileSpreadsheet />}
            title="Export history as CSV"
            onClick={() =>
              download(
                'formset-history-' + dayKey(Date.now()) + '.csv',
                toCSV(db),
                'text/csv;charset=utf-8',
              )
            }
          />
          {recovery() && (
            <RowButton
              icon={<HardDrive />}
              title="Download recovery file"
              onClick={() =>
                download('formset-recovery.txt', recovery()!, 'text/plain')
              }
            />
          )}
          <RowButton
            icon={<Trash2 />}
            title="Delete all local data"
            onClick={() => {
              setTyped('')
              setModal('erase')
            }}
          />
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
        </section>
        <section className="panel padded">
          <div className="title-icon">
            <Smartphone />
            <h2>iPhone & offline use</h2>
          </div>
          <p className="status-line">
            <i className={'signal ' + (offline ? '' : 'dim')} />
            {offline ? 'Offline resources cached' : 'Offline cache pending'}
          </p>
          <p className="muted">
            In Safari, open Share and choose Add to Home Screen. Offline
            installation requires a secure connection on the iPhone and one
            complete initial load.
          </p>
          <p className="muted small">
            Rest deadlines survive screen lock. Sound and vibration may wait
            until iOS resumes the app.
          </p>
          <details>
            <summary>Exercise media credits</summary>
            <p className="muted small">
              Locally bundled demonstration frames from Free Exercise DB,
              distributed under the Unlicense. Original movement diagrams are
              included for selected variations.
            </p>
            <a href="/media/LICENSE.txt" target="_blank" rel="noreferrer">
              View licence
            </a>
          </details>
        </section>
      </div>
      {modal === 'plan' && <PlanEditor db={db} close={() => setModal('')} />}
      {modal === 'library' && <Library db={db} close={() => setModal('')} />}
      {['erase', 'import', 'reset'].includes(modal) && (
        <Modal
          title={
            modal === 'erase'
              ? 'Delete all local data?'
              : modal === 'import'
                ? 'Restore this backup?'
                : 'Reset weekly programme?'
          }
          close={() => setModal('')}
        >
          {modal === 'erase' ? (
            <>
              <p>
                This removes all saved sessions, the active workout, programme
                changes and recovery copies from this browser.
              </p>
              <label>
                Type DELETE to confirm
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  autoComplete="off"
                />
              </label>
            </>
          ) : modal === 'import' ? (
            <>
              <p>
                Replace this device’s data with {pending?.history.length}{' '}
                completed sessions
                {pending?.active ? ' and an active workout' : ''} from the
                selected backup.
              </p>
              <button className="text-link" onClick={exportJSON}>
                Download current backup first
              </button>
            </>
          ) : (
            <p>
              Restore the original weekly templates and built-in exercises. Your
              logged workouts and active session retain their saved
              prescriptions.
            </p>
          )}
          <div className="session-actions">
            <button className="secondary" onClick={() => setModal('')}>
              Cancel
            </button>
            <button
              className={modal === 'erase' ? 'danger-button' : 'primary'}
              disabled={modal === 'erase' && typed !== 'DELETE'}
              onClick={async () => {
                const ok =
                  modal === 'erase'
                    ? await eraseAll()
                    : modal === 'import'
                      ? await restore(pending!)
                      : await update((d) => {
                          const builtin = fresh()
                          d.defaults = builtin.defaults
                          d.templates = builtin.templates
                          d.catalog = [
                            ...builtin.catalog,
                            ...d.catalog.filter(
                              (e) =>
                                !builtin.catalog.some((x) => x.id === e.id),
                            ),
                          ]
                        })
                if (ok) {
                  setMessage(
                    modal === 'erase'
                      ? 'Local data cleared.'
                      : modal === 'import'
                        ? 'Backup restored.'
                        : 'Default programme restored.',
                  )
                  setPending(null)
                  setModal('')
                }
              }}
            >
              {modal === 'erase'
                ? 'Delete all data'
                : modal === 'import'
                  ? 'Restore backup'
                  : 'Reset programme'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
