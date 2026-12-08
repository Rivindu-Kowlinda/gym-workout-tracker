import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X, Expand, Play, Pause, VideoOff, ChevronRight } from 'lucide-react'
import { useNotice } from '../store'
import { Movement } from './Movement'
import type { Exercise } from '../schema'
export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 38 31" aria-hidden="true">
        <path
          fill="currentColor"
          d="M10 2h27l-5 7H15l-3 4h15l-5 7H7L1 29H0L6 8z"
        />
        <path fill="currentColor" opacity=".55" d="M14 24h7l-4 5h-7z" />
      </svg>
      <b>FORMSET</b>
    </span>
  )
}
export function Modal({
  title,
  children,
  close,
  wide = false,
  full = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
  full?: boolean
}) {
  const notice = useNotice()
  const ref = useRef<HTMLDialogElement>(null),
    id = useId()
  useEffect(() => {
    const el = ref.current!
    const before = document.activeElement as HTMLElement
    el.showModal()
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = prior
      before?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={'modal ' + (wide ? 'wide ' : '') + (full ? 'fullscreen' : '')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const box = ref.current.getBoundingClientRect()
          if (
            e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top ||
            e.clientY > box.bottom
          )
            close()
        }
      }}
    >
      <header className="modal-header">
        <h2 id={id}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      {notice && (
        <p className="notice" role="alert">
          {notice}
        </p>
      )}
      {children}
    </dialog>
  )
}
export function Empty({
  icon,
  heading,
  children,
}: {
  icon: ReactNode
  heading: string
  children: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
      <h3>{heading}</h3>
      <p>{children}</p>
    </div>
  )
}
export function RowButton({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: ReactNode
  title: string
  detail?: string
  onClick: () => void
}) {
  return (
    <button className="row-button" onClick={onClick}>
      <span className="row-icon">{icon}</span>
      <span>
        <b>{title}</b>
        {detail && <small>{detail}</small>}
      </span>
      <ChevronRight size={17} />
    </button>
  )
}
export function NumberField({
  value,
  onSave,
  label,
  min = 0,
  max = 86400,
  step = 1,
  disabled = false,
}: {
  value: number | null
  onSave: (n: number | null) => void
  label: string
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}) {
  const [draft, setDraft] = useState(value === null ? '' : String(value))
  useEffect(() => setDraft(value === null ? '' : String(value)), [value])
  return (
    <input
      type="number"
      aria-label={label}
      inputMode={step < 1 ? 'decimal' : 'numeric'}
      value={draft}
      disabled={disabled}
      min={min}
      max={max}
      step={step}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const v = e.target.value
        setDraft(v)
        if (v !== '' && e.target.validity.valid) onSave(Number(v))
        else if (v === '' && value === null) onSave(null)
      }}
      onBlur={() => {
        if (draft === '' && label.includes('RIR')) onSave(null)
        else setDraft(value === null ? '' : String(value))
      }}
    />
  )
}
export function Demo({ ex, large = false }: { ex: Exercise; large?: boolean }) {
  const [full, setFull] = useState(false),
    [bad, setBad] = useState(false),
    [frame, setFrame] = useState(0),
    [play, setPlay] = useState(
      !matchMedia('(prefers-reduced-motion: reduce)').matches,
    )
  useEffect(() => {
    setFrame(0)
    setBad(false)
  }, [ex.id])
  useEffect(() => {
    if (!play || !ex.media.length) return
    const t = setInterval(() => setFrame((f) => f + 1), 1300)
    return () => clearInterval(t)
  }, [play, ex.id, ex.media.length])
  const media = ex.media[Math.floor(frame / 4) % ex.media.length]
  return (
    <>
      {media && !bad ? (
        <figure className={'demo ' + (large ? 'demo-large' : '')}>
          {media.startsWith('diagram-') ? (
            <Movement type={media} playing={play} />
          ) : (
            <img
              onError={() => setBad(true)}
              src={'/media/' + media + '-' + (frame % 2) + '.jpg'}
              alt={ex.name + ' demonstration, position ' + ((frame % 2) + 1)}
            />
          )}
          <figcaption>
            {media.startsWith('diagram-')
              ? media === 'diagram-converge'
                ? 'Movement diagram · top view'
                : 'Movement diagram'
              : ex.media.length > 1
                ? media.replaceAll('_', ' ')
                : 'Exercise demonstration'}
            <span>
              <button
                aria-label={play ? 'Pause demonstration' : 'Play demonstration'}
                onClick={() => setPlay(!play)}
              >
                {play ? <Pause /> : <Play />}
              </button>
              {!large && (
                <button
                  aria-label="Full-screen demonstration"
                  onClick={() => setFull(true)}
                >
                  <Expand />
                </button>
              )}
            </span>
          </figcaption>
        </figure>
      ) : (
        <div className="missing">
          <VideoOff size={23} />
          <p>Verified demonstration unavailable for this variation.</p>
        </div>
      )}
      {full && (
        <Modal title={ex.name} full close={() => setFull(false)}>
          <Demo ex={ex} large />
          <p className="muted">{ex.instruction}</p>
        </Modal>
      )}
    </>
  )
}
