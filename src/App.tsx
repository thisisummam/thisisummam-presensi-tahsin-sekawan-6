import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { REFRESH_MINUTES, useAttendance } from './useAttendance'
import { AttendanceTable } from './components/AttendanceTable'
import { RecapGrid } from './components/RecapGrid'

const formatTime = (d: Date) =>
  d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' })

type ViewTransitionResult = {
  ready: Promise<void>
  finished: Promise<void>
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionResult
}

function useTheme() {
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'))
  const fallbackTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current)
      }
    }
  }, [])

  const applyTheme = (value: boolean) => {
    document.documentElement.classList.toggle('light', value)
    try { localStorage.setItem('theme', value ? 'light' : 'dark') } catch { /* diblokir */ }
    setLight(value)
  }

  const set = (value: boolean, event?: MouseEvent<HTMLButtonElement>) => {
    if (value === light) return

    const root = document.documentElement
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReducedMotion) {
      applyTheme(value)
      return
    }

    const rect = event?.currentTarget.getBoundingClientRect()
    const originX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2
    const originY = rect ? rect.top + rect.height / 2 : window.innerHeight / 2

    const maxRadius = Math.hypot(
      Math.max(originX, window.innerWidth - originX),
      Math.max(originY, window.innerHeight - originY),
    )
    const feather = Math.max(180, Math.min(280, maxRadius * 0.22))
    const endRadius = maxRadius + feather

    root.style.setProperty('--theme-x', `${originX}px`)
    root.style.setProperty('--theme-y', `${originY}px`)
    root.style.setProperty('--theme-r', `${endRadius}px`)
    root.style.setProperty('--theme-feather', `${feather}px`)

    const doc = document as ViewTransitionDocument
    const direction = value ? 'to-light' : 'to-dark'

    if (typeof doc.startViewTransition === 'function') {
      root.dataset.themeTransition = direction
      root.classList.add('is-theme-transitioning')

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          applyTheme(value)
        })
      })

      transition.finished.finally(() => {
        root.classList.remove('is-theme-transitioning')
        delete root.dataset.themeTransition
      })
      return
    }

    // Fallback halus untuk browser yang belum mendukung View Transitions API
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current)
    }

    root.dataset.themeTransition = direction
    root.classList.remove('is-theme-fallback')
    void root.offsetWidth
    root.classList.add('is-theme-fallback')
    applyTheme(value)

    fallbackTimerRef.current = window.setTimeout(() => {
      root.classList.remove('is-theme-fallback')
      delete root.dataset.themeTransition
      fallbackTimerRef.current = null
    }, 760)
  }

  return [light, set] as const
}

export default function App() {
  const { data, docUrl, updatedAt, error, loading, refresh } = useAttendance()
  const [light, setLight] = useTheme()

  return (
    <main className="app">
      <div className="theme-wave" aria-hidden="true" />
      <header className="topbar">
        <div>
          <h1 className="brand-name">Presensi Tahsin Sekawan 6</h1>
          <p className="brand-sub" role="status">
            {updatedAt ? `Terakhir diperbarui: ${formatTime(updatedAt)}` : 'Belum ada data yang berhasil dimuat'}
          </p>
        </div>
        <div className="controls">
          <button className="format-btn" onClick={refresh} disabled={loading}>
            <span className={loading ? 'spin' : undefined} aria-hidden="true">↻</span>
            <span>{loading ? 'Memuat…' : 'Refresh'}</span>
          </button>
          <div className={`theme-switch ${light ? 'is-light' : 'is-dark'}`} role="group" aria-label="Tema">
            <span className="theme-thumb" aria-hidden="true" />
            <button
              type="button"
              className={`theme-btn ${!light ? 'is-active' : ''}`}
              onClick={(e) => setLight(false, e)}
              aria-pressed={!light}
              aria-label="Mode gelap"
            >
              <svg className="theme-icon theme-icon-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            </button>
            <button
              type="button"
              className={`theme-btn ${light ? 'is-active' : ''}`}
              onClick={(e) => setLight(true, e)}
              aria-pressed={light}
              aria-label="Mode terang"
            >
              <svg className="theme-icon theme-icon-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {error && (
        <section className="panel notice is-error" role="alert">
          <h2>{data ? 'Data belum berhasil diperbarui' : 'Data tidak dapat ditampilkan'}</h2>
          <p>{error}</p>
          {data && updatedAt && <p>Yang tampil di bawah adalah data lama per {formatTime(updatedAt)}.</p>}
          <button className="action" onClick={refresh} disabled={loading}>Coba lagi</button>
        </section>
      )}

      {!data && loading && !error && <section className="panel notice">Mengambil dokumen…</section>}

      {data && (
        <>
          <section className="panel">
            {data.titles.map((t, i) => <p className="doc-title" key={i}>{t}</p>)}
            <AttendanceTable data={data} />
          </section>
          <section>
            <h2 className="section-title">Rekapitulasi Kehadiran</h2>
            <p className="hint">
              {data.recaps.length} peserta · {data.sessions} kolom presensi per peserta · setiap kolom dihitung satu kali
            </p>
            <RecapGrid recaps={data.recaps} />
          </section>
        </>
      )}

      <footer className="hint">
        <p style={{ margin: '0 0 4px' }}>
          Sumber data: Google Docs (hanya baca). Diperiksa otomatis tiap {REFRESH_MINUTES} menit; perubahan di dokumen bisa memerlukan waktu untuk muncul.
        </p>
        {docUrl && (
          <p style={{ margin: 0 }}>
            Sumber dokumen{' '}
            <a
              href={docUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="doc-link"
            >
              klik di sini
            </a>
          </p>
        )}
      </footer>
    </main>
  )
}