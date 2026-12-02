// Small building blocks for the admin page (phone-first, Indonesian).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { formatPrice } from '../data/format.ts'
import type { Product } from '../data/types.ts'
import { photoUrl } from './supabase.ts'

// ------------------------------------------------------------------ icons

const paths: Record<string, ReactNode> = {
  back: <path d="M15 5l-7 7 7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  right: <path d="M9 5l7 7-7 7" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  box: <path d="M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10" />,
  tag: (
    <>
      <path d="M3 12V4h8l10 10-8 8z" />
      <circle cx="7.5" cy="8.5" r="1.5" />
    </>
  ),
  send: <path d="M4 12l16-8-6 16-3-7zM11 13l9-9" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  alert: <path d="M12 4l9 16H3zM12 10v4.5M12 17.3v.2" />,
  image: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M4 17l5-4.5 4 3.5 3-2.5 4.5 4" />
    </>
  ),
  cloud: <path d="M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z" />,
  sort: <path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4" />,
  logout: <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />,
  open: <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M16 7l3 3" />
    </>
  ),
  broom: <path d="M14 3l-4 9M6 13h8l3 8H3zM9 17v4M12 17v4" />,
  undo: <path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V4H4v12h4" />
    </>
  ),
  pencil: <path d="M4 20l4-1 11-11-3-3L5 16zM14 6l3 3" />,
  flame: <path d="M12 21c4 0 6.5-2.7 6.5-6.3 0-4-3.5-6.2-4.3-10.2-2.7 1.8-4.2 4.6-3.7 7.4-1.3-.6-2-1.8-2.2-3C6.5 10.5 5.5 12.5 5.5 14.7 5.5 18.3 8 21 12 21z" />,
}

export function Icon({ name, size = 22 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg className="a-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}

// ------------------------------------------------------------------ buttons

type BtnProps = {
  children?: ReactNode
  onClick?: () => void
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger'
  icon?: string
  disabled?: boolean
  busy?: boolean
  type?: 'button' | 'submit'
  small?: boolean
  block?: boolean
  label?: string
  className?: string
}
export function Button({ children, onClick, kind = 'secondary', icon, disabled, busy, type = 'button', small, block, label, className = '' }: BtnProps) {
  return (
    <button
      type={type}
      className={`btn btn--${kind}${small ? ' btn--small' : ''}${block ? ' btn--block' : ''}${!children ? ' btn--icon' : ''} ${className}`}
      onClick={onClick}
      disabled={disabled || busy}
      aria-label={label}
      aria-busy={busy || undefined}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={small ? 18 : 20} /> : null}
      {children}
    </button>
  )
}

// ------------------------------------------------------------------ fields

export function Field({ label, hint, error, children, count }: { label: string; hint?: ReactNode; error?: string; children: (id: string) => ReactNode; count?: [number, number] }) {
  const id = useId()
  return (
    <div className={`field${error ? ' field--error' : ''}`}>
      <div className="field__top">
        <label htmlFor={id} className="field__label">
          {label}
        </label>
        {count ? <span className={`field__count${count[0] > count[1] ? ' is-over' : ''}`}>{`${count[0]}/${count[1]}`}</span> : null}
      </div>
      {children(id)}
      {error ? <p className="field__error">{error}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  )
}

/** Rupiah input: digits only ("18.000" and "18000" both work), shows "18rb" next to it. */
export function PriceInput({ id, value, onChange, placeholder = '18000', label }: { id?: string; value: number | undefined; onChange: (v: number) => void; placeholder?: string; label?: string }) {
  const [text, setText] = useState(value ? String(value) : '')
  const last = useRef(value)
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setText(value ? String(value) : '')
    }
  }, [value])
  return (
    <div className="price-input">
      <span className="price-input__rp" aria-hidden="true">
        Rp
      </span>
      <input
        id={id}
        className="input"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        aria-label={label}
        value={text}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, 9)
          setText(digits)
          const n = digits ? parseInt(digits, 10) : 0
          last.current = n
          onChange(n)
        }}
      />
      <span className="price-input__rb">{value ? formatPrice(value) : ''}</span>
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle">
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        {hint ? <span className="toggle__hint">{hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle__track" aria-hidden="true">
        <span className="toggle__thumb" />
      </span>
    </label>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'is-on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ dialog

export function Dialog({ title, children, onClose, actions, wide }: { title: string; children: ReactNode; onClose: () => void; actions?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const first = ref.current && ref.current.querySelector<HTMLElement>('input, textarea, select, button.btn--primary')
    if (first) first.focus()
    document.body.classList.add('has-dialog')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('has-dialog')
    }
  }, [onClose])
  return (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog${wide ? ' dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="dialog__head">
          <h2>{title}</h2>
          <Button kind="ghost" icon="x" label="Tutup" onClick={onClose} />
        </div>
        <div className="dialog__body">{children}</div>
        {actions ? <div className="dialog__actions">{actions}</div> : null}
      </div>
    </div>
  )
}

/** Confirm dialog with a cancel and a confirm button. */
export function Confirm({ title, children, confirmLabel, danger, busy, onConfirm, onClose }: { title: string; children: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button kind="ghost" onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button kind={danger ? 'danger' : 'primary'} onClick={onConfirm} busy={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  )
}

// ------------------------------------------------------------------ product bits

export function Thumb({ product, size = 52, src }: { product: Pick<Product, 'image' | 'thumb' | 'imageType' | 'tint'>; size?: number; src?: string }) {
  const url = src || photoUrl(product.thumb || product.image)
  const tint = product.tint
  return (
    <span
      className={`thumb thumb--${product.imageType === 'cutout' ? 'cutout' : 'photo'}`}
      style={{ width: size, height: size, ['--tint-l' as string]: tint ? tint.light : undefined, ['--tint-d' as string]: tint ? tint.dark : undefined }}
    >
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : <Icon name="image" size={Math.round(size * 0.45)} />}
    </span>
  )
}

export function PriceTag({ product }: { product: Pick<Product, 'price' | 'promo'> }) {
  if (!product.price) return <span className="price-tag is-missing">belum ada harga</span>
  return product.promo ? (
    <span className="price-tag">
      <s>{formatPrice(product.price)}</s> <span className="price-tag__promo">{formatPrice(product.promo.price)}</span>
    </span>
  ) : (
    <span className="price-tag">{formatPrice(product.price)}</span>
  )
}

/** "2 Des 2026, 14.05" in Indonesian. */
export function formatDate(iso: string | null | undefined) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Status banner (info / success / error). */
export function Notice({ kind = 'info', children, onClose }: { kind?: 'info' | 'success' | 'error' | 'warning'; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`notice notice--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon name={kind === 'success' ? 'check' : kind === 'info' ? 'cloud' : 'alert'} size={20} />
      <div className="notice__text">{children}</div>
      {onClose ? <Button kind="ghost" small icon="x" label="Tutup" onClick={onClose} /> : null}
    </div>
  )
}
