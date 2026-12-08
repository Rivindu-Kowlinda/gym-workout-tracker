import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Circle,
  CircleDashed,
  Clock3,
  Dumbbell,
  Flame,
  Layers3,
  Leaf,
  ListOrdered,
  Play,
  Target,
  Timer,
} from 'lucide-react'
import type { DB, Plan, Session } from '../schema'
import { days } from '../programme'
import {
  clock,
  dayKey,
  estimated,
  mondayIndex,
  offsetDate,
  range,
  targetText,
  totals,
  weekStart,
  weekStats,
} from '../model'
import { Demo, Modal } from './UI'

export function SessionHero({
  db,
  day,
  startWorkout,
  onNext,
}: {
  db: DB
  day: number
  startWorkout: () => void
  onNext: () => void
}) {
  const plan = db.templates[day],
    isRest = !plan.exercises.length,
    active = db.active,
    today = mondayIndex(),
    n = plan.exercises.length
  const group = [
    ...new Set(
      plan.exercises.map(
        (p) => db.catalog.find((e) => e.id === p.exerciseId)!.muscle,
      ),
    ),
  ]
  const description = isRest
    ? 'Recover today. ' + db.templates[0].name + ' is next on Monday.'
    : group.slice(0, 3).join('  ·  ')
  return (
    <section
      className={'hero ' + (isRest ? 'recovery' : '')}
      aria-label="Scheduled workout"
    >
      <div className="hero-content">
        <span className="hero-tag">
          <span className="signal" />
          {day === today ? 'TODAY’S' : days[day].toUpperCase() + '’S'}{' '}
          {isRest ? 'RECOVERY' : 'WORKOUT'}
        </span>
        <h2>{plan.name}</h2>
        <p className="hero-muscles">{description}</p>
        {!isRest && (
          <div className="hero-meta">
            <span>
              <Dumbbell />
              {n} exercises
            </span>
            <i />
            <span>
              <Layers3 />
              {plan.exercises.reduce((sum, p) => sum + p.sets, 0)} sets
            </span>
            <i />
            <span>
              <Clock3 />~{estimated(plan, db)} min
            </span>
          </div>
        )}
        <button
          className="primary hero-cta"
          onClick={isRest && !active ? onNext : startWorkout}
        >
          {isRest && !active ? (
            <CalendarDays size={16} />
          ) : (
            <Play size={16} fill="currentColor" />
          )}
          {active
            ? 'Resume workout'
            : isRest
              ? 'View next workout'
              : 'Start workout'}
          <ArrowRight size={17} />
        </button>
      </div>
    </section>
  )
}
export function Home({
  db,
  day,
  setDay,
  startWorkout,
  openHistory,
  openSession,
  openProgress,
}: {
  db: DB
  day: number
  setDay: (n: number) => void
  startWorkout: () => void
  openHistory: () => void
  openSession: (s: Session) => void
  openProgress: () => void
}) {
  const [detail, setDetail] = useState<Plan | null>(null)
  const now = new Date(),
    today = mondayIndex(now),
    monday = weekStart(now),
    sunday = offsetDate(monday, 6),
    stats = weekStats(db, now),
    template = db.templates[day]
  const previous = [...db.history].sort((a, b) => b.start - a.start)[0],
    ex = detail && db.catalog.find((e) => e.id === detail.exerciseId)
  const shortDate = (d: Date) =>
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return (
    <div className="dashboard-grid">
      <div className="main-column">
        <SessionHero
          db={db}
          day={day}
          startWorkout={startWorkout}
          onNext={() => setDay(0)}
        />
        <section>
          <div className="section-head">
            <h2>Weekly snapshot</h2>
            <button className="text-link" onClick={openProgress}>
              View progress <ArrowUpRight />
            </button>
          </div>
          <div className="stats-grid">
            <div className="stat-card">
              <span className="stat-symbol warm">
                <Flame />
              </span>
              <strong>
                {stats.streak}
                <small> days</small>
              </strong>
              <span>Current streak</span>
            </div>
            <div className="stat-card">
              <span className="stat-symbol green">
                <Target />
              </span>
              <strong>
                {stats.percent}
                <small>%</small>
              </strong>
              <span>Consistency</span>
            </div>
            <div className="stat-card">
              <span className="stat-symbol blue">
                <Timer />
              </span>
              <strong>
                {stats.minutes}
                <small> min</small>
              </strong>
              <span>Training time</span>
            </div>
          </div>
        </section>
        {day !== 6 && (
          <section className="panel lineup">
            <div className="panel-head">
              <div className="title-icon">
                <ListOrdered />
                <h2>Workout lineup</h2>
              </div>
              <span className="counter">
                {template.exercises.length} EXERCISES
              </span>
            </div>
            {template.exercises.map((p, i) => {
              const e = db.catalog.find((x) => x.id === p.exerciseId)!
              return (
                <button
                  key={i}
                  className="lineup-row"
                  onClick={() => setDetail(p)}
                >
                  <span className="index">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="lineup-name">
                    <b>{e.name}</b>
                    <small>{e.muscle}</small>
                  </span>
                  <span className="dose">
                    {p.sets} × {range(p.min, p.max)}
                    {e.mode !== 'reps' ? ' ' + e.mode : ''}
                    {e.perSide ? ' / side' : ''}
                  </span>
                  <ChevronRight size={15} />
                </button>
              )
            })}
          </section>
        )}
        {day === 6 && (
          <section className="panel padded">
            <Leaf className="accent" />
            <h2>Recovery day</h2>
            <p className="muted">
              You trained {stats.sessions.length}{' '}
              {stats.sessions.length === 1 ? 'time' : 'times'} this week. Your
              next scheduled workout is {db.templates[0].name} on Monday.
            </p>
          </section>
        )}
      </div>
      <aside className="side-column">
        <section className="panel weekly">
          <div className="panel-head">
            <div className="title-icon">
              <CalendarDays />
              <h2>Weekly split</h2>
            </div>
          </div>
          <div className="week-date">
            {shortDate(monday)} – {shortDate(sunday)}
            <span>{stats.trainedDays}/6 completed</span>
          </div>
          <div className="week-list">
            {db.templates.map((t, i) => {
              const d = offsetDate(monday, i),
                done = stats.sessions.some((s) => s.day === i),
                past = i < today,
                status = done
                  ? 'Completed'
                  : i === 6
                    ? 'Recovery'
                    : past
                      ? 'Missed'
                      : i === today
                        ? 'Today'
                        : 'Upcoming'
              return (
                <button
                  key={i}
                  aria-pressed={i === day}
                  aria-label={days[i] + ', ' + t.name + ', ' + status}
                  className={
                    'week-row ' +
                    (i === day ? 'selected ' : '') +
                    (i === today ? 'today' : '')
                  }
                  onClick={() => setDay(i)}
                >
                  <span className="day-box">
                    <small>{days[i].slice(0, 3)}</small>
                    <strong>{String(d.getDate()).padStart(2, '0')}</strong>
                  </span>
                  <span className="week-name">
                    <b>{t.name}</b>
                    <small>
                      {i === today
                        ? 'Today'
                        : i === 6
                          ? 'Recovery'
                          : t.exercises.some(
                                (p) =>
                                  db.catalog.find((e) => e.id === p.exerciseId)
                                    ?.cardio,
                              )
                            ? 'Conditioning'
                            : 'Strength'}
                    </small>
                  </span>
                  <span
                    className={'week-status ' + (done ? 'done' : '')}
                    title={status}
                  >
                    {done ? (
                      <Check />
                    ) : i === 6 ? (
                      <Leaf />
                    ) : i === day ? (
                      <span className="selection-dot" />
                    ) : past ? (
                      <CircleDashed />
                    ) : (
                      <Circle />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="week-legend">
            <span>
              <Check />
              Done
            </span>
            <span>
              <CircleDashed />
              Missed
            </span>
            <span>
              <Circle />
              Upcoming
            </span>
          </div>
        </section>
        <section className="panel previous">
          <div className="panel-head">
            <div className="title-icon">
              <Clock3 />
              <h2>Last session</h2>
            </div>
            <button
              className="icon-link"
              aria-label="View workout history"
              onClick={openHistory}
            >
              <ArrowUpRight />
            </button>
          </div>
          {previous ? (
            <button
              className="previous-entry"
              onClick={() => openSession(previous)}
            >
              <b>{previous.name}</b>
              <small>
                {dayKey(previous.start)} · {totals(previous).sets} sets ·{' '}
                {clock(previous.end! - previous.start)}
              </small>
            </button>
          ) : (
            <div className="first-session">
              <span className="last-icon">
                <Dumbbell />
              </span>
              <div>
                <b>No sessions logged yet</b>
                <small>Your first workout will appear here.</small>
              </div>
            </div>
          )}
        </section>
      </aside>
      {detail && ex && (
        <Modal title={ex.name} close={() => setDetail(null)}>
          <Demo ex={ex} />
          <p className="eyebrow">
            {ex.muscle} · {ex.equipment}
          </p>
          <h3>
            {detail.sets} sets × {targetText(detail, ex)}
          </h3>
          <p className="muted">
            {detail.rest
              ? 'Rest ' + range(detail.rest, detail.restMax) + ' sec'
              : 'Rest as needed'}
          </p>
          <h4>Technique</h4>
          <p>{ex.instruction}</p>
          <h4>Common mistakes</h4>
          <p>{ex.mistake}</p>
        </Modal>
      )}
    </div>
  )
}
