// Price formatting, shared by the tablet menu and the admin page (no DOM, Node-importable).

/** 10000 -> "10rb", 12500 -> "12,5rb", 1250 -> "1,25rb". */
export function formatPrice(rupiah: number) {
  const rb = Math.round(rupiah) / 1000
  const text = rb % 1 === 0 ? String(rb) : rb.toFixed(2).replace(/0+$/, '').replace('.', ',')
  return `${text}rb`
}

/** "+3rb" for option chips; "" for free choices. */
export const formatDelta = (rupiah: number) => (rupiah > 0 ? `+${formatPrice(rupiah)}` : '')
