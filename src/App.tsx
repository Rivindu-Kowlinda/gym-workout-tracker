import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Dumbbell,
  History,
  House,
  Settings2,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useDB, useNotice, dismissNotice, update } from './store'
import { dayKey, mondayIndex, settle, start } from './model'
import { days } from './programme'
import { Brand } from './components/UI'
import { Home, SessionHero } from './components/Home'
import { RestControl, Workout } from './components/Workout'
import { HistoryPage, SessionDetail } from './components/History'
import Settings from './components/Settings'
const Progress = lazy(() => import('./components/Progress'))
const tabs = [
  ['Home', House],
  ['Workout', Dumbbell],
  ['History', History],
  ['Progress', ChartNoAxesColumnIncreasing],
  ['Settings', Settings2],
] as const
type Tab = (typeof tabs)[number][0]
const fromHash = (): Tab =>
  tabs.find(([name]) => name.toLowerCase() === location.hash.slice(1))?.[0] ??
  'Home'
let audioContext: AudioContext | undefined
function unlockAudio() {
  try {
    audioContext ??= new AudioContext()
    void audioContext.resume().catch(() => {})
  } catch {
    /* Audio is optional on this device. */
  }
}
export default function App() {
  const db = useDB(),
    notice = useNotice(),
    [tab, setTab] = useState<Tab>(fromHash),
    [dayOverride, setDayOverride] = useState<{
      date: string
      day: number
    } | null>(null),
    [now, setNow] = useState(Date.now()),
    [detail, setDetail] = useState<string | null>(null),
    [offline, setOffline] = useState(false)
  const today = dayKey(now),
    day =
      dayOverride?.date === today
        ? dayOverride.day
        : mondayIndex(new Date(now)),
    setDay = (n: number) => setDayOverride({ date: today, day: n })
  const navigate = (t: Tab) => {
    location.hash = t.toLowerCase()
    setTab(t)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  useEffect(() => {
    const fn = () => {
      setTab(fromHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', fn)
    return () => window.removeEventListener('hashchange', fn)
  }, [])
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const timer = setInterval(refresh, db.active ? 500 : 30000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [!!db.active])
  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(() => setOffline(true))
        .catch(() => setOffline(false))
    }
  }, [])
  const s = db.active ? structuredClone(db.active) : null
  if (s) settle(s, now)
  const alerted = useRef('')
  useEffect(() => {
    const active = db.active,
      end = active?.timer?.deadline
    if (!active || !end || active.paused || now < end) return
    const key = active.id + end
    if (alerted.current === key) return
    alerted.current = key
    if (db.settings.vibration) navigator.vibrate?.([140, 80, 140])
    if (db.settings.sound && audioContext?.state === 'running') {
      const osc = audioContext.createOscillator(),
        gain = audioContext.createGain()
      osc.frequency.value = 740
      gain.gain.setValueAtTime(0.08, audioContext.currentTime)
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioContext.currentTime + 0.35,
      )
      osc.connect(gain)
      gain.connect(audioContext.destination)
      osc.start()
      osc.stop(audioContext.currentTime + 0.36)
    }
    void update((d) => {
      if (d.active?.id === active.id) settle(d.active)
    })
  }, [db.active, now, db.settings])
  const begin = async () => {
    if (db.settings.sound) unlockAudio()
    if (await update((d) => start(d, day))) {
      setNow(Date.now())
      navigate('Workout')
    }
  }
  const titles = {
    Home: 'Training dashboard',
    Workout: s ? 'Active workout' : 'Workout',
    History: 'Workout history',
    Progress: 'Training progress',
    Settings: 'Settings',
  }
  return (
    <>
      <header className="topbar">
        <div className="shell mast">
          <button
            className="brand-button"
            aria-label="Formset home"
            onClick={() => navigate('Home')}
          >
            <Brand />
          </button>
          <span className="brand-divider" />
          <span className="brand-caption">Training journal</span>
          <span className="local-pill">
            <i className="signal" />
            Local only
          </span>
          <button
            className="header-lock"
            aria-label="Local data settings"
            onClick={() => navigate('Settings')}
          >
            <ShieldCheck size={18} />
          </button>
        </div>
      </header>
      <main className={'shell app-main ' + (s?.timer ? 'has-rest' : '')}>
        <div className="page-heading">
          <div>
            <div className="eyebrow page-kicker">
              <span className="kicker-line" />
              {tab === 'Home'
                ? 'OVERVIEW'
                : tab === 'Workout'
                  ? 'TRAINING'
                  : tab === 'History'
                    ? 'JOURNAL'
                    : tab === 'Progress'
                      ? 'ANALYTICS'
                      : 'PREFERENCES'}
            </div>
            <h1>{titles[tab]}</h1>
          </div>
          <div className="date-chip">
            <CalendarDays size={15} />
            {new Date(now).toLocaleDateString('en-GB', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </div>
        </div>
        {notice && (
          <div role="alert" className="notice">
            {notice}
            <button aria-label="Dismiss notice" onClick={dismissNotice}>
              <X size={16} />
            </button>
          </div>
        )}
        {tab === 'Home' && (
          <Home
            db={db}
            day={day}
            setDay={setDay}
            startWorkout={begin}
            openHistory={() => navigate('History')}
            openProgress={() => navigate('Progress')}
            openSession={(s) => setDetail(s.id)}
          />
        )}
        {tab === 'Workout' &&
          (s ? (
            <Workout
              db={db}
              s={s}
              showSummary={(id) => {
                navigate('History')
                setDetail(id)
              }}
            />
          ) : (
            <div className="workout-picker">
              <label>
                Scheduled workout
                <select value={day} onChange={(e) => setDay(+e.target.value)}>
                  {db.templates.map((t) => (
                    <option value={t.day} key={t.day}>
                      {days[t.day]} · {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <SessionHero
                db={db}
                day={day}
                startWorkout={begin}
                onNext={() => setDay(0)}
              />
            </div>
          ))}
        {tab === 'History' && <HistoryPage db={db} open={setDetail} />}
        {tab === 'Progress' && (
          <Suspense fallback={<p className="muted">Loading charts…</p>}>
            <Progress db={db} />
          </Suspense>
        )}
        {tab === 'Settings' && <Settings db={db} offline={offline} />}
      </main>
      {s?.timer && <RestControl s={s} />}
      <nav className="bottom-nav" aria-label="Main navigation">
        <div>
          {tabs.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={tab === name ? 'page' : undefined}
              onClick={() => navigate(name)}
            >
              <Icon strokeWidth={tab === name ? 2.3 : 1.8} />
              <span>{name}</span>
              {name === 'Workout' && s && <i className="nav-signal" />}
            </button>
          ))}
        </div>
      </nav>
      {detail && (
        <SessionDetail
          key={detail}
          db={db}
          id={detail}
          close={() => setDetail(null)}
        />
      )}
    </>
  )
}
