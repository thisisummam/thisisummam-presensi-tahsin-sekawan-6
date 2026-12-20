import { useCallback, useEffect, useRef, useState } from 'react'
import { parseDocx, TableError, type Attendance } from './lib/parseDocx'

export const REFRESH_MINUTES = 5

const FALLBACK_DOC_URL =
  'https://docs.google.com/document/d/1TGxF21bauV8JJ97UyBUj-ZP4CgQ179Vo/edit?usp=sharing&ouid=100080793838470903286&rtpof=true&sd=true'

const MESSAGES: Record<string, string> = {
  INVALID_LINK: 'Link Google Docs pada konfigurasi tidak valid.',
  NOT_PUBLIC: 'Dokumen belum bisa diakses publik. Atur "Siapa saja yang memiliki link → Pelihat", dan pastikan unduhan tidak dinonaktifkan.',
  NOT_FOUND: 'Dokumen tidak ditemukan. Periksa link-nya.',
  TIMEOUT: 'Google tidak merespons tepat waktu.',
  TOO_LARGE: 'Ukuran dokumen melebihi batas 8 MB.',
  UPSTREAM: 'Google Docs sedang tidak dapat diakses.',
}

export function useAttendance() {
  const [data, setData] = useState<Attendance | null>(null)
  const [docUrl, setDocUrl] = useState<string>(FALLBACK_DOC_URL)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const busy = useRef(false)
  const lastTry = useRef(0)

  const refresh = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    lastTry.current = Date.now()
    setLoading(true)
    try {
      if (!navigator.onLine) throw new Error('Koneksi internet terputus.')
      let res: Response
      let bytes: ArrayBuffer
      try {
        res = await fetch(`/tahsinsekawan6/api/document?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(30000) })
        bytes = await res.arrayBuffer()
      } catch {
        throw new Error('Server tidak dapat dihubungi. Periksa koneksi internet Anda.')
      }
      if (!res.ok) {
        let code = ''
        try { code = JSON.parse(new TextDecoder().decode(bytes)).code } catch { /* bukan JSON */ }
        throw new Error(MESSAGES[code] ?? `Gagal mengambil dokumen (HTTP ${res.status}). Pastikan /api/document sudah aktif.`)
      }
      const head = new Uint8Array(bytes.slice(0, 2))
      if (head[0] !== 0x50 || head[1] !== 0x4b)
        throw new Error('Server tidak mengirim dokumen. Pastikan /api/document sudah aktif di hosting.')
      const parsed = await parseDocx(bytes)
      setData(parsed)
      setDocUrl(res.headers.get('X-Doc-Url') || FALLBACK_DOC_URL)
      setUpdatedAt(new Date())
      setError(null)
    } catch (e) {
      // Struktur gagal dibaca: buang data lama agar tidak dianggap masih sah.
      if (e instanceof TableError) {
        setData(null)
        setUpdatedAt(null)
      }
      setError(e instanceof Error ? e.message : 'Terjadi kesalahan tak terduga.')
    } finally {
      busy.current = false
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    const interval = REFRESH_MINUTES * 60_000
    const tick = () => {
      if (!document.hidden && Date.now() - lastTry.current >= interval) refresh()
    }
    const id = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('online', refresh)
    }
  }, [refresh])

  return { data, docUrl, updatedAt, error, loading, refresh }
}
