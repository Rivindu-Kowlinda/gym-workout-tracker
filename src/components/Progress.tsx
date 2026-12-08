import { useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, BarChart3, Medal, TrendingUp } from 'lucide-react'
import type { DB } from '../schema'
import { clock, dayKey, offsetDate, totals, weekStart } from '../model'
import { Empty } from './UI'
const dateLabel = (time: number) =>
  new Date(time).toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })
type Point = { date: string; value: number | null }
function Chart({
  data,
  unit,
  bars = false,
}: {
  data: Point[]
  unit: string
  bars?: boolean
}) {
  if (!data.some((p) => p.value !== null))
    return (
      <Empty icon={<BarChart3 />} heading="No recorded values">
        Log a matching session to see this chart.
      </Empty>
    )
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="#323431" strokeDasharray="3 5" />
      <XAxis
        dataKey="date"
        tick={{ fill: '#aaa', fontSize: 11 }}
        tickLine={false}
        axisLine={false}
        minTickGap={20}
      />
      <YAxis
        width={48}
        tick={{ fill: '#aaa', fontSize: 11 }}
        tickLine={false}
        axisLine={false}
      />
      <Tooltip
        contentStyle={{
          background: '#252824',
          border: '1px solid #43463e',
          borderRadius: 8,
        }}
        formatter={(v) => [String(v) + ' ' + unit, 'Value']}
      />
    </>
  )
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        {bars ? (
          <BarChart data={data}>
            {axes}
            <Bar dataKey="value" fill="#bcf379" radius={[4, 4, 0, 0]} />
          </BarChart>
        ) : (
          <AreaChart data={data}>
            {axes}
            <Area
              dataKey="value"
              type="linear"
              fill="#95c361"
              fillOpacity={0.14}
              stroke="#b6ed77"
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#b6ed77' }}
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
export default function Progress({ db }: { db: DB }) {
  const [period, setPeriod] = useState(30),
    [id, setId] = useState(''),
    [metric, setMetric] = useState('Volume'),
    [weeklyMetric, setWeeklyMetric] = useState('Frequency')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const cutoff = period ? +offsetDate(today, 1 - period) : 0
  const all = [...db.history].sort((a, b) => a.start - b.start)
  const sessions = all.filter(
    (s) =>
      s.start >= cutoff &&
      (!id ||
        s.exercises.some(
          (e) => e.config.id === id && e.sets.some((t) => t.done),
        )),
  )
  const exercises = [
    ...new Map([
      ...db.catalog.map((e) => [e.id, e.name] as const),
      ...all.flatMap((s) =>
        s.exercises.map((e) => [e.config.id, e.config.name] as const),
      ),
    ]),
  ]
  const groups = new Map<string, number>(),
    weeks = new Map<
      string,
      { count: number; cardio: number; days: Set<number> }
    >()
  const first = weekStart(
    new Date(period ? cutoff : (sessions[0]?.start ?? +today)),
  )
  for (let date = first; date <= today; date = offsetDate(date, 7))
    weeks.set(dayKey(date), { count: 0, cardio: 0, days: new Set() })
  let volume = 0,
    elapsed = 0
  const data = sessions.map((s) => {
    const items = s.exercises.filter((e) => !id || e.config.id === id)
    const total = totals({ ...s, exercises: items })
    volume += total.volume
    elapsed += s.end! - s.start
    const key = dayKey(weekStart(new Date(s.start))),
      bucket = weeks.get(key) ?? {
        count: 0,
        cardio: 0,
        days: new Set<number>(),
      }
    bucket.count++
    bucket.cardio += total.cardio
    bucket.days.add(s.day)
    weeks.set(key, bucket)
    items.forEach((e) =>
      groups.set(
        e.config.muscle,
        (groups.get(e.config.muscle) ?? 0) +
          totals({ ...s, exercises: [e] }).volume,
      ),
    )
    const sets = items.flatMap((e) =>
      e.sets.filter((t) => t.done).map((t) => ({ ...t, config: e.config })),
    )
    const values =
      metric === 'Weight'
        ? sets.filter((t) => t.config.weighted).map((t) => t.weight)
        : metric === 'Repetitions'
          ? sets.filter((t) => t.config.mode === 'reps').map((t) => t.value)
          : sets
              .filter(
                (t) =>
                  t.config.weighted &&
                  t.value <= 10 &&
                  t.weight > 0 &&
                  t.config.mode === 'reps',
              )
              .map((t) =>
                t.value === 1
                  ? t.weight
                  : Math.round(t.weight * (1 + t.value / 30) * 10) / 10,
              )
    return {
      date: dateLabel(s.start),
      value:
        metric === 'Volume'
          ? total.volume
          : values.length
            ? Math.max(...values)
            : null,
    }
  })
  const ids = new Set(sessions.map((s) => s.id)),
    records = db.records
      .filter((r) => ids.has(r.sessionId) && (!id || id === r.exerciseId))
      .reverse()
  const weekly = [...weeks.entries()].map(([date, v]) => ({
    date: dateLabel(+new Date(date + 'T12:00:00')),
    value:
      weeklyMetric === 'Frequency'
        ? v.count
        : weeklyMetric === 'Cardio'
          ? v.cardio
          : Math.round((v.days.size / 6) * 100),
  }))
  return (
    <div className="main-column">
      <div className="filters panel padded">
        <label>
          Time range
          <select value={period} onChange={(e) => setPeriod(+e.target.value)}>
            {[7, 30, 90, 0].map((n) => (
              <option key={n} value={n}>
                {n ? 'Last ' + n + ' days' : 'All time'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Exercise
          <select
            aria-label="Exercise"
            value={id}
            onChange={(e) => setId(e.target.value)}
          >
            <option value="">All exercises</option>
            {exercises.map(([v, n]) => (
              <option value={v} key={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="summary-grid analytics-summary">
        {[
          ['Workouts', sessions.length],
          ['Lifting volume', volume.toLocaleString() + ' kg'],
          [
            'Average duration',
            sessions.length ? clock(elapsed / sessions.length) : '0:00',
          ],
        ].map(([n, v]) => (
          <div key={n}>
            <small>{n}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="analytics-grid">
        <section className="panel padded">
          <div className="title-icon">
            <TrendingUp />
            <h2>Strength progression</h2>
          </div>
          <label className="chart-select">
            Measure
            <select
              aria-label="Strength measure"
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
            >
              {['Volume', 'Weight', 'Repetitions', 'Estimated 1RM'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <Chart data={data} unit={metric === 'Repetitions' ? 'reps' : 'kg'} />
          <p className="muted small">
            {metric === 'Estimated 1RM'
              ? 'Calculated with the Epley formula from sets of 1–10 reps.'
              : metric === 'Volume'
                ? 'Calculated from recorded load × repetitions. Per-side movements count both sides.'
                : 'Highest recorded ' +
                  metric.toLowerCase() +
                  ' in a completed set per session.'}
          </p>
        </section>
        <section className="panel padded">
          <div className="title-icon">
            <Activity />
            <h2>Weekly activity</h2>
          </div>
          <label className="chart-select">
            Measure
            <select
              aria-label="Weekly measure"
              value={weeklyMetric}
              onChange={(e) => setWeeklyMetric(e.target.value)}
            >
              {['Frequency', 'Consistency', 'Cardio'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <Chart
            data={weekly}
            bars
            unit={
              weeklyMetric === 'Frequency'
                ? 'workouts'
                : weeklyMetric === 'Cardio'
                  ? 'min'
                  : '%'
            }
          />
          <p className="muted small">
            {weeklyMetric === 'Frequency'
              ? 'Completed sessions per Monday–Sunday week.'
              : weeklyMetric === 'Cardio'
                ? 'Actual logged cardio minutes per week.'
                : 'Completed training days as a percentage of six scheduled days.'}
          </p>
        </section>
        <section className="panel padded">
          <h2>Volume by muscle group</h2>
          {[...groups].some(([, n]) => n > 0) ? (
            [...groups]
              .filter(([, n]) => n > 0)
              .sort((a, b) => b[1] - a[1])
              .map(([muscle, n]) => (
                <div className="muscle-row" key={muscle}>
                  <div className="between">
                    <b>{muscle}</b>
                    <small>{n.toLocaleString()} kg</small>
                  </div>
                  <div className="progress-bar">
                    <span
                      style={{
                        width: (n / Math.max(...groups.values())) * 100 + '%',
                      }}
                    />
                  </div>
                </div>
              ))
          ) : (
            <Empty icon={<BarChart3 />} heading="No lifting volume yet">
              Log weighted sets to see volume by primary muscle group.
            </Empty>
          )}
        </section>
        <section className="panel padded">
          <div className="title-icon">
            <Medal />
            <h2>Personal records</h2>
          </div>
          {records.length ? (
            <div className="all-records">
              {records.map((r, i) => (
                <div className="pr-row" key={i}>
                  <div>
                    <b>{r.name}</b>
                    <small>
                      {dateLabel(
                        sessions.find((s) => s.id === r.sessionId)!.start,
                      )}{' '}
                      · {r.type}
                    </small>
                  </div>
                  <strong>
                    {r.value} {r.unit}
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <Empty icon={<Medal />} heading="Your records will appear here">
              Your first logged performance establishes your personal best.
            </Empty>
          )}
        </section>
      </div>
    </div>
  )
}
