import type { Recap } from '../lib/parseDocx'

const ITEMS = [
  ['Hadir', 'hadir'],
  ['Izin', 'izin'],
  ['Sakit', 'sakit'],
  ['Alpa', 'alpa'],
] as const

export function RecapGrid({ recaps }: { recaps: Recap[] }) {
  return (
    <div className="recap-grid">
      {recaps.map((r) => (
        <article className="panel recap" key={r.key}>
          <h3>Nama: {r.name}</h3>
          <dl>
            {ITEMS.map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{r[key]}</dd>
              </div>
            ))}
          </dl>
          <p>
            Belum terisi: {r.kosong}
            {r.tidakDikenal > 0 && <span className="warn-text"> · Tidak dikenal: {r.tidakDikenal}</span>}
          </p>
        </article>
      ))}
    </div>
  )
}
