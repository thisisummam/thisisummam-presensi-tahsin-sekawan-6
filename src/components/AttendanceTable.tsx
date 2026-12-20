import type { Attendance, Cell } from '../lib/parseDocx'

export function AttendanceTable({ data }: { data: Attendance }) {
  const { noCol, nameCol } = data
  // Kolom Nama "menempel" saat digeser; No ikut menempel bila berada tepat sebelum Nama
  const stickNo = noCol === 0 && nameCol === 1
  const className = (c: Cell) => {
    if (c.col === nameCol && c.colSpan === 1) return stickNo ? 'name-col after-no' : 'name-col'
    if (stickNo && c.col === 0 && c.colSpan === 1) return 'no-col'
    return undefined
  }
  const row = (cells: Cell[], i: number, Tag: 'th' | 'td') => (
    <tr key={i}>
      {cells.map((c) => (
        <Tag key={c.col} colSpan={c.colSpan} rowSpan={c.rowSpan} className={className(c)}>
          {c.text}
        </Tag>
      ))}
    </tr>
  )
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel presensi, geser ke samping bila perlu">
      <table>
        <thead>{data.header.map((r, i) => row(r, i, 'th'))}</thead>
        <tbody>{data.body.map((r, i) => row(r, i, 'td'))}</tbody>
      </table>
    </div>
  )
}
