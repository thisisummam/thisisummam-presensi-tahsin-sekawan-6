import JSZip from 'jszip'

export type Cell = { text: string; colSpan: number; rowSpan: number; col: number }
export type Status = 'hadir' | 'izin' | 'sakit' | 'alpa' | 'kosong' | 'tidakDikenal'
export type Recap = { key: number; name: string; unnamed: boolean } & Record<Status, number>
export type Attendance = {
  titles: string[]
  header: Cell[][]
  body: Cell[][]
  noCol: number | null
  nameCol: number
  recaps: Recap[]
  sessions: number
  warnings: string[]
}

export class TableError extends Error {}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

// ---------- util XML ----------
const kids = (el: Element | undefined | null, name?: string): Element[] =>
  el ? Array.from(el.children).filter((c) => !name || (c.namespaceURI === W && c.localName === name)) : []
const kid = (el: Element | undefined | null, name: string): Element | undefined => kids(el, name)[0]
const attr = (el: Element | undefined, name = 'val'): string | null =>
  el ? el.getAttributeNS(W, name) ?? el.getAttribute('w:' + name) : null
const all = (el: Element | Document, name: string) => Array.from(el.getElementsByTagNameNS(W, name))
const isOn = (el: Element | undefined) => !!el && !['0', 'false', 'off'].includes(attr(el) ?? '')

/** Membuka pembungkus sdt / customXml / ins agar isinya tidak terlewat. */
function unwrap(elements: Element[]): Element[] {
  return elements.flatMap((e) => {
    if (e.localName === 'sdt') return unwrap(kids(kid(e, 'sdtContent')))
    if (e.localName === 'customXml' || e.localName === 'ins') return unwrap(kids(e))
    return [e]
  })
}

async function readXml(zip: JSZip, path: string): Promise<Document | null> {
  const file = zip.file(path)
  if (!file) return null
  const doc = new DOMParser().parseFromString(await file.async('string'), 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new TableError('Isi dokumen rusak dan tidak bisa dibaca.')
  return doc
}

// ---------- simbol (w:sym / Wingdings) ----------
const SYMBOLS: Record<string, Record<string, string>> = {
  wingdings: { FC: '✓', FE: '☑', FB: '✗', FD: '☒' },
  'wingdings 2': { '50': '✓', '52': '☑', '4F': '✗', '53': '☒' },
}
function symbol(font: string, code: string): string {
  const n = parseInt(code, 16)
  const low = (n >= 0xf000 ? n - 0xf000 : n).toString(16).toUpperCase().padStart(2, '0')
  const map = SYMBOLS[font.toLowerCase()]
  if (map) return map[low] ?? '�'
  return n >= 0xf000 ? '�' : String.fromCodePoint(n)
}

// ---------- penomoran otomatis ----------
type Label = { text: string; bullet: boolean }

function letters(n: number) {
  return String.fromCharCode(96 + ((n - 1) % 26) + 1).repeat(Math.floor((n - 1) / 26) + 1)
}

function buildLabels(body: Element, numbering: Document | null, styles: Document | null) {
  const labels = new Map<Element, Label>()
  if (!numbering) return labels
  const abstracts = new Map(all(numbering, 'abstractNum').map((a) => [attr(a, 'abstractNumId'), a]))
  const nums = new Map(all(numbering, 'num').map((n) => [attr(n, 'numId'), n]))
  const styleNum = new Map<string | null, Element>()
  if (styles)
    all(styles, 'style').forEach((s) => {
      const np = kid(kid(s, 'pPr'), 'numPr')
      if (np) styleNum.set(attr(s, 'styleId'), np)
    })
  const counters = new Map<string, number[]>()
  const overridden = new Set<string>()

  for (const p of all(body, 'p')) {
    const pPr = kid(p, 'pPr')
    const own = kid(pPr, 'numPr')
    const inherited = styleNum.get(attr(kid(pPr, 'pStyle')))
    const numId = attr(kid(own, 'numId') ?? kid(inherited, 'numId'))
    if (!numId || numId === '0') continue
    const ilvl = Number(attr(kid(own, 'ilvl') ?? kid(inherited, 'ilvl')) ?? 0)
    const num = nums.get(numId)
    const absId = attr(kid(num, 'abstractNumId'))
    const levels = kids(abstracts.get(absId), 'lvl')
    const level = levels.find((l) => Number(attr(l, 'ilvl')) === ilvl)
    if (!level) continue

    const startOf = (i: number) =>
      Number(attr(kid(levels.find((l) => Number(attr(l, 'ilvl')) === i), 'start')) ?? 1)
    const count = counters.get(absId!) ?? []
    const override = kids(num, 'lvlOverride').find((o) => Number(attr(o, 'ilvl')) === ilvl)
    const restart = attr(kid(override, 'startOverride'))
    if (restart !== null && !overridden.has(numId + ':' + ilvl)) {
      count[ilvl] = Number(restart) - 1
      overridden.add(numId + ':' + ilvl)
    }
    count[ilvl] = (count[ilvl] ?? startOf(ilvl) - 1) + 1
    count.length = ilvl + 1
    counters.set(absId!, count)

    const format = attr(kid(level, 'numFmt'))
    const template = attr(kid(level, 'lvlText')) ?? ''
    if (format === 'bullet') {
      const font = attr(kid(kid(level, 'rPr'), 'rFonts'), 'ascii') ?? ''
      const text = template ? symbol(font, template.charCodeAt(0).toString(16)) : ''
      labels.set(p, { text, bullet: true })
    } else if (format !== 'none') {
      const text = template.replace(/%(\d)/g, (_, d) => {
        const i = Number(d) - 1
        const v = count[i] ?? startOf(i)
        const f = attr(kid(levels.find((l) => Number(attr(l, 'ilvl')) === i), 'numFmt'))
        return f === 'lowerLetter' ? letters(v) : f === 'upperLetter' ? letters(v).toUpperCase() : String(v)
      })
      labels.set(p, { text, bullet: false })
    }
  }
  return labels
}

// ---------- teks ----------
function inline(el: Element): string {
  switch (el.localName) {
    case 't': return el.textContent ?? ''
    case 'sym': return symbol(attr(el, 'font') ?? '', attr(el, 'char') ?? '0')
    case 'tab': return ' '
    case 'br': return attr(el, 'type') === 'page' ? '' : '\n'
    case 'cr': return '\n'
    case 'noBreakHyphen': return '-'
    case 'del': case 'moveFrom': case 'instrText': case 'delText': case 'pPr': case 'rPr': return ''
    case 'drawing': case 'pict': case 'object': return '�'
    case 'r': if (isOn(kid(kid(el, 'rPr'), 'vanish'))) return ''; break
    case 'AlternateContent': {
      const parts = Array.from(el.children)
      const pick = parts.find((c) => c.localName === 'Fallback') ?? parts[0]
      return pick ? Array.from(pick.children).map(inline).join('') : ''
    }
  }
  return Array.from(el.children).map(inline).join('')
}

// ---------- pemilihan tabel halaman pertama ----------
function hasPageBreak(el: Element) {
  return (
    all(el, 'lastRenderedPageBreak').length > 0 ||
    all(el, 'br').some((b) => attr(b, 'type') === 'page') ||
    all(el, 'pageBreakBefore').some(isOn)
  )
}

const clean = (s: string) => s.replace(/[\s​-‍﻿︎️]+/g, '')
const NAME_HEADER = /^nama(peserta|santri|mahasiswa|lengkap)?$/i
const isNameTable = (tbl: Element) =>
  all(tbl, 'tc').some((tc) => NAME_HEADER.test(clean(all(tc, 't').map((t) => t.textContent).join(''))))

function findTable(body: Element, warnings: string[]) {
  const blocks = unwrap(kids(body))
  const titles: string[] = []
  let table: Element | undefined
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    if (block.localName === 'p') {
      if (hasPageBreak(block)) break
      const text = inline(block).replace(/�/g, '').trim()
      if (!table && text) titles.push(text)
      // Pemisah section yang memulai halaman baru
      if (kid(kid(block, 'pPr'), 'sectPr')) {
        const next = blocks.slice(i + 1).map((b) => (b.localName === 'sectPr' ? b : kid(kid(b, 'pPr'), 'sectPr'))).find(Boolean)
        if (next && attr(kid(next, 'type')) !== 'continuous') break
      }
    } else if (block.localName === 'tbl') {
      if (table) {
        if (isNameTable(block)) warnings.push('Ada tabel presensi lain di halaman pertama. Hanya tabel pertama yang diproses.')
      } else if (isNameTable(block)) {
        table = block
        if (hasPageBreak(block))
          warnings.push('Tabel tampaknya berlanjut melewati batas halaman. Seluruh baris tabel tersebut tetap diproses.')
      } else if (hasPageBreak(block)) break
    }
  }
  if (!table) throw new TableError('Tabel presensi (dengan kolom "Nama") tidak ditemukan pada halaman pertama.')
  return { table, titles }
}

// ---------- grid ----------
type Raw = Cell & { merged: boolean; name: string }

function readGrid(table: Element, labels: Map<Element, Label>) {
  const grid: Raw[][] = [] // grid[baris][kolom] -> sel asal
  const rows: Raw[][] = [] // sel yang benar-benar dirender
  const trs = unwrap(kids(table)).filter((e) => e.localName === 'tr')

  trs.forEach((tr, r) => {
    const trPr = kid(tr, 'trPr')
    if (kid(trPr, 'del')) return
    grid[r] = []
    rows[r] = []
    let col = 0
    const filler = (n: number) => {
      for (let i = 0; i < n; i++, col++) {
        const c: Raw = { text: '', name: '', col, colSpan: 1, rowSpan: 1, merged: false }
        grid[r][col] = c
        rows[r].push(c)
      }
    }
    filler(Number(attr(kid(trPr, 'gridBefore')) ?? 0))
    for (const tc of unwrap(kids(tr)).filter((e) => e.localName === 'tc')) {
      const tcPr = kid(tc, 'tcPr')
      const span = Number(attr(kid(tcPr, 'gridSpan')) ?? 1)
      const vMerge = kid(tcPr, 'vMerge')
      const paragraphs = all(tc, 'p')
      const plain: string[] = []
      const shown: string[] = []
      for (const p of paragraphs) {
        let text = inline(p)
        const label = labels.get(p)
        if (label?.bullet && !text.trim() && /[✓✔☑✗☒]/.test(label.text)) text = label.text
        plain.push(text)
        shown.push(label && !label.bullet ? `${label.text} ${text}`.trim() : text)
      }
      const above = grid[r - 1]?.[col]
      if (vMerge && attr(vMerge) !== 'restart' && above) {
        above.rowSpan++
        for (let i = 0; i < span; i++) grid[r][col + i] = above
      } else {
        const c: Raw = {
          text: shown.join('\n').trim(),
          name: plain.join(' ').replace(/\s+/g, ' ').trim(),
          col, colSpan: span, rowSpan: 1, merged: false,
        }
        for (let i = 0; i < span; i++) grid[r][col + i] = c
        rows[r].push(c)
      }
      col += span
    }
    filler(Number(attr(kid(trPr, 'gridAfter')) ?? 0))
  })

  const g = grid.filter(Boolean)
  const width = g[0]?.length ?? 0
  if (!width || g.some((row) => row.length !== width))
    throw new TableError('Jumlah kolom antar-baris tidak konsisten. Struktur tabel tidak dapat dipastikan.')
  return { grid: g, rows: rows.filter(Boolean), width }
}

// ---------- klasifikasi ----------
export function classify(text: string): Status {
  const v = clean(text)
  if (!v) return 'kosong'
  if (/^[✓✔√]$/.test(v)) return 'hadir'
  if (/^i$/i.test(v)) return 'izin'
  if (/^s$/i.test(v)) return 'sakit'
  if (/^a$/i.test(v)) return 'alpa'
  return 'tidakDikenal'
}

const DATE = /\b\d{1,2}\s*[\/.\-]\s*\d{1,2}\b|\b\d{1,2}\s+(jan|feb|mar|apr|mei|jun|jul|agu|sep|okt|nov|des)/i
const SUMMARY = /^(jumlah|total|ket|keterangan|catatan|hadir|izin|sakit|alpa|rekap|paraf|ttd)/i

export async function parseDocx(data: ArrayBuffer): Promise<Attendance> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(data)
  } catch {
    throw new TableError('File yang diterima bukan dokumen Word yang valid.')
  }
  const doc = await readXml(zip, 'word/document.xml')
  const body = doc && all(doc, 'body')[0]
  if (!body) throw new TableError('Isi dokumen tidak ditemukan.')

  const warnings: string[] = []
  const labels = buildLabels(body, await readXml(zip, 'word/numbering.xml'), await readXml(zip, 'word/styles.xml'))
  const { table, titles } = findTable(body, warnings)
  const { grid, rows, width } = readGrid(table, labels)

  const headerStart = grid.findIndex((row) => row.some((c) => NAME_HEADER.test(clean(c.text))))
  const nameCell = grid[headerStart]?.find((c) => NAME_HEADER.test(clean(c.text)))
  if (!nameCell) throw new TableError('Kolom "Nama" tidak ditemukan.')
  const nameCol = nameCell.col
  const noIndex = grid[headerStart].findIndex((c) => /^no\.?$|^nomor$/i.test(clean(c.text)))
  const noCol = noIndex < 0 ? null : noIndex

  // Baris header lanjutan (tanggal, sesi M/S, dst.)
  let end = headerStart + 1
  for (; end < grid.length; end++) {
    const row = grid[end]
    if (row[nameCol] === grid[end - 1][nameCol]) continue // gabungan vertikal dengan "Nama"
    if (row[nameCol].name || (noCol !== null && row[noCol].text)) break
    const values = row.filter((c) => c.col !== nameCol && c.col !== noCol).map((c) => c.text.trim())
    const filled = values.filter(Boolean)
    const looksHeader =
      filled.length > 0 &&
      !filled.some((v) => /[✓✔√]/.test(v)) &&
      (filled.some((v) => DATE.test(v)) || filled.length === values.length)
    if (!looksHeader) break
  }

  const columns: number[] = []
  for (let col = 0; col < width; col++) {
    if (col === nameCol || col === noCol) continue
    const heads = [...new Set(grid.slice(0, end).map((row) => row[col]))].map((c) => c.text.trim())
    if (heads.some((h) => SUMMARY.test(clean(h)))) continue
    if (heads.some((h) => DATE.test(h) || /^tanggal/i.test(h))) columns.push(col)
  }
  if (!columns.length) throw new TableError('Kolom tanggal presensi tidak dikenali.')

  const recaps: Recap[] = []
  let unknown = 0
  const unknownSamples = new Set<string>()
  for (let r = end; r < grid.length; r++) {
    const row = grid[r]
    const name = row[nameCol].name
    const recap: Recap = {
      key: r, name, unnamed: !name,
      hadir: 0, izin: 0, sakit: 0, alpa: 0, kosong: 0, tidakDikenal: 0,
    }
    const seen = new Set<Raw>()
    const merged = columns.some((col) => row[col].colSpan > 1 || row[col].rowSpan > 1)
    for (const col of columns) {
      const cell = row[col]
      if (seen.has(cell)) continue // satu sel hanya dihitung sekali
      seen.add(cell)
      const status = classify(cell.text)
      recap[status]++
      if (status === 'tidakDikenal') unknownSamples.add(cell.text.slice(0, 12))
    }
    const marked = recap.hadir + recap.izin + recap.sakit + recap.alpa + recap.tidakDikenal
    if (!name) {
      if (!marked) continue // baris cadangan kosong
      recap.name = `Tanpa nama (baris data ke-${r - end + 1})`
      warnings.push(`${recap.name} memiliki isian presensi. Lengkapi namanya di dokumen.`)
    }
    if (merged) warnings.push(`${recap.name}: ada sel presensi yang digabung; sel gabungan dihitung satu kali.`)
    unknown += recap.tidakDikenal
    recaps.push(recap)
  }
  if (!recaps.length) throw new TableError('Tidak ada baris peserta di bawah header tabel.')
  if (unknown)
    warnings.push(
      `${unknown} sel berisi simbol tidak dikenal dan tidak dihitung: ${[...unknownSamples].map((s) => `"${s}"`).join(', ')}.`,
    )
  const names = recaps.filter((r) => !r.unnamed).map((r) => r.name.toLowerCase())
  if (new Set(names).size !== names.length)
    warnings.push('Ada nama peserta yang sama. Masing-masing baris tetap dihitung terpisah.')

  return {
    titles,
    header: rows.slice(0, end),
    body: rows.slice(end),
    noCol, nameCol, recaps,
    sessions: columns.length,
    warnings,
  }
}
