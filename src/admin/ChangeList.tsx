import type { Change } from './lib/diff.ts'

const kindLabel: Record<Change['kind'], string> = { added: 'Baru', removed: 'Dihapus', changed: 'Diubah', order: 'Urutan' }

/** The "what changes for guests" list (Terbitkan, Riwayat). */
export default function ChangeList({ changes, empty }: { changes: Change[]; empty: string }) {
  if (!changes.length) return <p className="muted">{empty}</p>
  return (
    <ul className="changes">
      {changes.map((c, i) => (
        <li key={i} className={`changes__item changes__item--${c.kind}`}>
          <span className="changes__kind">{kindLabel[c.kind]}</span>
          <span className="changes__text">
            {c.productId && c.kind !== 'removed' ? (
              <a href={`#/produk/${encodeURIComponent(c.productId)}`} className="changes__title">
                {c.title}
              </a>
            ) : (
              <span className="changes__title">{c.title}</span>
            )}
            <span className="changes__details">{c.details.join(' · ')}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
