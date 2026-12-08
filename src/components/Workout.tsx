import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  Flag,
  History,
  Pause,
  Play,
  Plus,
  Repeat2,
  SkipForward,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import {
  adjustRest,
  clock,
  complete,
  finish,
  latest,
  move,
  newLog,
  newSet,
  range,
  recommendation,
  settle,
  targetText,
  togglePause,
  toggleRest,
  totals,
} from '../model'
import type { DB, ExerciseLog, LoggedSet, Session } from '../schema'
import { update } from '../store'
import { Demo, Modal, NumberField } from './UI'

export function changeSession(id: string, action: (s: Session, d: DB) => void) {
  return update((d) => {
    if (d.active?.id !== id) return
    settle(d.active)
    action(d.active, d)
  })
}
export function Sets({
  log,
  disabled = false,
  edit,
  toggle,
  remove,
}: {
  log: ExerciseLog
  disabled?: boolean
  edit: (id: string, patch: Partial<LoggedSet>) => void
  toggle: (id: string) => void
  remove: (id: string) => void
}) {
  const [expanded, setExpanded] = useState<string | null>(null),
    e = log.config
  return (
    <div className={'sets ' + (!e.weighted ? 'bodyweight' : '')}>
      <div className="set-grid set-label">
        <span>SET</span>
        {e.weighted && <span>KG</span>}
        <span>
          {e.mode === 'reps' ? 'REPS' : e.mode.toUpperCase()}
          {e.perSide ? ' / SIDE' : ''}
        </span>
        <span>DONE</span>
        <span />
      </div>
      {log.sets.map((s, i) => (
        <div className={'set-wrap ' + (s.done ? 'logged' : '')} key={s.id}>
          <div className="set-grid">
            <span className="set-no">{String(i + 1).padStart(2, '0')}</span>
            {e.weighted && (
              <NumberField
                label={'Set ' + (i + 1) + ' weight'}
                min={0}
                max={3000}
                step={0.01}
                value={s.weight}
                disabled={disabled || s.done}
                onSave={(v) => edit(s.id, { weight: v ?? 0 })}
              />
            )}
            <NumberField
              label={'Set ' + (i + 1) + ' ' + e.mode}
              min={1}
              value={s.value}
              disabled={disabled || s.done}
              onSave={(v) => edit(s.id, { value: v ?? 1 })}
            />
            <button
              className={'complete ' + (s.done ? 'on' : '')}
              aria-label={(s.done ? 'Undo' : 'Complete') + ' set ' + (i + 1)}
              aria-pressed={s.done}
              disabled={disabled}
              onClick={() => toggle(s.id)}
            >
              <Check size={19} />
            </button>
            <button
              className="icon-button"
              aria-label={'Options for set ' + (i + 1)}
              aria-expanded={expanded === s.id}
              onClick={() => setExpanded(expanded === s.id ? null : s.id)}
            >
              <ChevronDown size={16} />
            </button>
          </div>
          {expanded === s.id && (
            <div className="set-extra">
              <label>
                Reps in reserve{' '}
                <NumberField
                  label={'Set ' + (i + 1) + ' RIR'}
                  min={0}
                  max={10}
                  value={s.rir}
                  disabled={disabled}
                  onSave={(v) => edit(s.id, { rir: v })}
                />
              </label>
              <label>
                Set notes
                <input
                  aria-label={'Set ' + (i + 1) + ' notes'}
                  disabled={disabled}
                  maxLength={2000}
                  value={s.notes}
                  onChange={(ev) => edit(s.id, { notes: ev.target.value })}
                  placeholder="Optional"
                />
              </label>
              <button
                className="text-link danger"
                disabled={disabled || log.sets.length === 1 || s.done}
                onClick={() => remove(s.id)}
              >
                <Trash2 size={15} />
                Remove set
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
export function Workout({
  db,
  s,
  showSummary,
}: {
  db: DB
  s: Session
  showSummary: (id: string) => void
}) {
  const [modal, setModal] = useState<
      null | 'replace' | 'finish' | 'discard' | 'guide' | 'jump' | 'progression'
    >(null),
    [replacement, setReplacement] = useState(''),
    [confirmed, setConfirmed] = useState(false)
  const log = s.exercises[s.index],
    e = log.config,
    previous = latest(db.history, e.id),
    done = totals(s).sets,
    all = s.exercises.reduce((n, x) => n + x.sets.length, 0),
    last = s.index === s.exercises.length - 1
  const inc = db.settings.increments[e.id] ?? db.settings.increment,
    suggest = recommendation(previous, log.plan, inc)
  const change = (fn: (a: Session, d: DB) => void) => changeSession(s.id, fn)
  const editLog = (fn: (l: ExerciseLog) => void) =>
    change((a) => {
      if (
        !a.paused &&
        a.index === s.index &&
        a.exercises[a.index].config.id === e.id
      )
        fn(a.exercises[a.index])
    })
  const other = db.catalog
    .filter((x) => x.id !== e.id)
    .sort(
      (a, b) => Number(b.muscle === e.muscle) - Number(a.muscle === e.muscle),
    )
  const moveTo = (i: number) => change((a) => move(a, i))
  const finishSession = async () => {
    const id = s.id
    const ok = await change((_, d) => {
      finish(d)
    })
    if (ok) showSummary(id)
  }
  return (
    <div className="workout-layout">
      <div className="main-column">
        <section className="panel session-panel">
          <div className="between">
            <span className="eyebrow">
              <i className="signal" />
              {s.paused ? 'SESSION PAUSED' : 'ACTIVE SESSION'}
            </span>
            <span className="time">
              <Clock3 size={15} />
              {clock(s.checkpoint - s.start)}
            </span>
          </div>
          <h2>{s.name}</h2>
          <div className="progress-bar">
            <span style={{ width: (100 * done) / all + '%' }} />
          </div>
          <div className="between muted small">
            <span>
              {done} of {all} sets logged
            </span>
            <button className="text-link" onClick={() => setModal('jump')}>
              Exercise {s.index + 1} / {s.exercises.length}
              <ChevronDown />
            </button>
          </div>
        </section>
        <section className="panel padded">
          <div className="between">
            <span className="eyebrow">{e.muscle}</span>
            <button
              className="text-link"
              disabled={
                s.paused ||
                (s.exercises.length >= 40 && log.sets.some((t) => t.done))
              }
              onClick={() => {
                setReplacement(other[0].id)
                setModal('replace')
              }}
            >
              <Repeat2 />
              Replace
            </button>
          </div>
          <h2 className="exercise-name">{e.name}</h2>
          <p className="muted">
            {log.plan.sets} sets · {targetText(log.plan, e)} ·{' '}
            {range(log.plan.rest, log.plan.restMax)} sec rest
          </p>
          <div className="exercise-facts">
            <span>
              <Clock3 />
              {clock(log.activeMs)} active
            </span>
            {e.mode === 'reps' && <span>Target 2–3 RIR</span>}
          </div>
          <details className="logging-options">
            <summary>Logging preferences</summary>
            <label>
              Rest after a set (seconds)
              <NumberField
                disabled={s.paused}
                label="Rest after a set"
                min={0}
                max={3600}
                value={log.plan.rest}
                onSave={(v) =>
                  editLog((l) => {
                    l.plan.rest = v ?? 0
                    l.plan.restMax = Math.max(l.plan.rest, l.plan.restMax)
                  })
                }
              />
            </label>
            {e.weighted && (
              <p className="muted small">
                Enter the total external load moved in one repetition. For two
                dumbbells lifted together, add their weights.
              </p>
            )}
          </details>
          <Sets
            log={log}
            disabled={s.paused}
            edit={(id, patch) =>
              editLog((l) =>
                Object.assign(l.sets.find((t) => t.id === id)!, patch),
              )
            }
            toggle={(id) =>
              change((a, d) => complete(a, id, d.settings.between))
            }
            remove={(id) =>
              editLog((l) => {
                l.sets = l.sets.filter((t) => t.id !== id)
              })
            }
          />
          <button
            className="text-link add-set"
            disabled={s.paused || log.sets.length >= 100}
            onClick={() =>
              editLog((l) => l.sets.push(newSet(e, l.plan, l.sets.at(-1))))
            }
          >
            <Plus />
            Add set
          </button>
          <div className="session-actions">
            <button
              className="secondary"
              disabled={s.paused || s.index === 0}
              onClick={() => moveTo(s.index - 1)}
            >
              <ChevronLeft />
              Previous
            </button>
            <button
              className="primary"
              disabled={s.paused}
              onClick={() => (last ? setModal('finish') : moveTo(s.index + 1))}
            >
              {last ? 'Finish workout' : 'Next exercise'}
              <ArrowRight />
            </button>
          </div>
          <button
            className="text-link muted skip"
            disabled={s.paused}
            onClick={() => {
              change((a) => {
                a.exercises[a.index].skipped = true
                if (!last) move(a, a.index + 1)
              })
              if (last) setModal('finish')
            }}
          >
            <SkipForward />
            Skip exercise
          </button>
        </section>
      </div>
      <aside className="side-column">
        <section className="panel padded">
          <div className="between">
            <h2>Exercise guide</h2>
            <Dumbbell size={18} className="accent" />
          </div>
          <Demo ex={e} />
          <p>{e.instruction}</p>
          <details>
            <summary>Common mistakes</summary>
            <p className="muted">{e.mistake}</p>
          </details>
        </section>
        <section className="panel padded">
          <div className="title-icon">
            <History />
            <h2>Last performance</h2>
          </div>
          {previous ? (
            <>
              <p>
                {previous.sets
                  .filter((t) => t.done)
                  .map(
                    (t) =>
                      (e.weighted ? t.weight + ' kg × ' : '') +
                      t.value +
                      (e.mode === 'reps' ? '' : ' ' + e.mode),
                  )
                  .join(' · ')}
              </p>
              {log.sets
                .filter((t) => t.done)
                .map((t, i) => {
                  const prior = previous.sets.filter((t) => t.done)[i]
                  return prior &&
                    (t.weight > prior.weight ||
                      (t.weight === prior.weight && t.value > prior.value)) ? (
                    <p key={t.id} className="positive">
                      Set {i + 1} improved by{' '}
                      {t.weight > prior.weight
                        ? t.weight - prior.weight + ' kg'
                        : t.value - prior.value + ' ' + e.mode}
                      .
                    </p>
                  ) : null
                })}
              {suggest && !log.decision ? (
                <button
                  className="text-link"
                  disabled={s.paused}
                  onClick={() => {
                    setConfirmed(false)
                    setModal('progression')
                  }}
                >
                  <TrendingUp />
                  Review {suggest} kg suggestion
                </button>
              ) : (
                <p className="muted small">
                  {log.decision
                    ? 'Suggestion ' + log.decision + '.'
                    : 'Keep your load until all target sets reach the top of the range with 2 or more RIR.'}
                </p>
              )}
            </>
          ) : (
            <p className="muted">
              Your first logged sets establish a baseline for this exercise.
            </p>
          )}
        </section>
        <div className="session-actions">
          <button
            className="secondary"
            onClick={() => change((a) => togglePause(a))}
          >
            {s.paused ? <Play /> : <Pause />}
            {s.paused ? 'Resume' : 'Pause'} session
          </button>
          <button className="secondary" onClick={() => setModal('finish')}>
            <Flag />
            Finish early
          </button>
        </div>
      </aside>
      {modal === 'jump' && (
        <Modal title="Session exercises" close={() => setModal(null)}>
          {s.exercises.map((l, i) => (
            <button
              className="row-button"
              disabled={s.paused}
              key={i}
              onClick={() => {
                moveTo(i)
                setModal(null)
              }}
            >
              <span className="index">{i + 1}</span>
              <span>
                <b>{l.config.name}</b>
                <small>
                  {l.skipped
                    ? 'Skipped'
                    : l.sets.filter((t) => t.done).length +
                      ' of ' +
                      l.sets.length +
                      ' sets'}
                </small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </Modal>
      )}
      {modal === 'replace' && (
        <Modal title="Replace exercise" close={() => setModal(null)}>
          <p className="muted">
            Choose an alternative for this session. Its own targets and previous
            load will be used. Any completed sets stay in the session log.
          </p>
          <label>
            Alternative exercise
            <select
              value={replacement}
              onChange={(ev) => setReplacement(ev.target.value)}
            >
              {other.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · {x.muscle}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary stretch"
            onClick={() => {
              change((a, d) => {
                if (a.paused) return
                const source = d.templates
                  .flatMap((t) => t.exercises)
                  .find((p) => p.exerciseId === replacement) ?? {
                  ...log.plan,
                  exerciseId: replacement,
                }
                const next = newLog(d, source)
                const prior = a.exercises[a.index]
                if (prior.sets.some((t) => t.done)) {
                  if (a.exercises.length >= 40) return
                  prior.skipped = true
                  a.exercises.splice(a.index + 1, 0, next)
                  a.index++
                } else {
                  next.activeMs = prior.activeMs
                  a.exercises[a.index] = next
                }
              })
              setModal(null)
            }}
          >
            Use alternative
            <Check />
          </button>
        </Modal>
      )}
      {modal === 'progression' && suggest && (
        <Modal title="Weight progression" close={() => setModal(null)}>
          <p>
            All prescribed sets reached the upper target with at least 2 reps in
            reserve last time. Apply {suggest} kg to the remaining sets?
          </p>
          <label className="check-label">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(ev) => setConfirmed(ev.target.checked)}
            />
            I maintained good technique on those sets.
          </label>
          <div className="session-actions">
            <button
              className="secondary"
              onClick={() => {
                editLog((l) => {
                  l.decision = 'rejected'
                })
                setModal(null)
              }}
            >
              Keep weight
            </button>
            <button
              className="primary"
              disabled={!confirmed}
              onClick={() => {
                editLog((l) => {
                  l.sets.forEach((t) => {
                    if (!t.done) t.weight = suggest
                  })
                  l.decision = 'accepted'
                })
                setModal(null)
              }}
            >
              Apply {suggest} kg
            </button>
          </div>
        </Modal>
      )}
      {modal === 'finish' && (
        <Modal title="Finish this workout?" close={() => setModal(null)}>
          <p>
            {done
              ? done + ' completed sets will be saved to your history.'
              : 'Log at least one set to save a workout.'}
          </p>
          <label>
            Session notes
            <textarea
              maxLength={5000}
              value={s.notes}
              onChange={(ev) =>
                change((a) => {
                  a.notes = ev.target.value
                })
              }
              placeholder="How did it feel?"
            />
          </label>
          <div className="session-actions">
            <button className="secondary" onClick={() => setModal(null)}>
              Keep training
            </button>
            <button
              className="primary"
              disabled={!done}
              onClick={finishSession}
            >
              Save workout
              <Check />
            </button>
          </div>
          <button
            className="text-link danger"
            onClick={() => setModal('discard')}
          >
            Discard session
          </button>
        </Modal>
      )}
      {modal === 'discard' && (
        <Modal title="Discard this session?" close={() => setModal(null)}>
          <p>The active workout and its logged sets will be removed.</p>
          <div className="session-actions">
            <button className="secondary" onClick={() => setModal(null)}>
              Keep session
            </button>
            <button
              className="danger-button"
              onClick={() =>
                change((_, d) => {
                  d.active = null
                })
              }
            >
              Discard session
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
export function RestControl({ s }: { s: Session }) {
  const [open, setOpen] = useState(false),
    t = s.timer
  if (!t) return null
  const change = (fn: (a: Session) => void) => changeSession(s.id, fn)
  return (
    <>
      <button className="rest-strip" onClick={() => setOpen(true)}>
        <Clock3 size={18} />
        <b>{t.kind}</b>
        <strong>{clock(Math.ceil(t.remaining / 1000) * 1000)}</strong>
        <span>{s.paused || t.manualPause ? 'Paused' : 'Adjust timer'}</span>
        <ChevronRight size={15} />
      </button>
      {open && (
        <Modal title={t.kind} close={() => setOpen(false)}>
          <div
            className="timer-ring"
            style={{
              background:
                'conic-gradient(var(--accent) ' +
                (t.remaining / t.span) * 360 +
                'deg, #313536 0deg)',
            }}
          >
            <div>
              <strong>{clock(Math.ceil(t.remaining / 1000) * 1000)}</strong>
              <span>
                {s.paused
                  ? 'SESSION PAUSED'
                  : t.manualPause
                    ? 'PAUSED'
                    : 'REMAINING'}
              </span>
            </div>
          </div>
          <div className="timer-add">
            {[-15, 15, 30].map((sec) => (
              <button
                key={sec}
                className="secondary"
                disabled={s.paused}
                onClick={() => change((a) => adjustRest(a, sec))}
              >
                {sec > 0 ? '+' : ''}
                {sec} s
              </button>
            ))}
          </div>
          <div className="session-actions">
            <button
              className="secondary"
              disabled={s.paused}
              onClick={() => change((a) => toggleRest(a))}
            >
              {t.manualPause ? <Play /> : <Pause />}
              {t.manualPause ? 'Resume' : 'Pause'}
            </button>
            <button
              className="primary"
              onClick={() => {
                change((a) => {
                  a.timer = null
                })
                setOpen(false)
              }}
            >
              Skip rest
              <SkipForward />
            </button>
          </div>
          <p className="muted small">
            Alerts depend on browser support. If iOS suspends the app, the timer
            catches up when you return.
          </p>
        </Modal>
      )}
    </>
  )
}
