import { useState } from 'react'
import { REFRESH_MINUTES, useAttendance } from './useAttendance'
import { AttendanceTable } from './components/AttendanceTable'
import { RecapGrid } from './components/RecapGrid'

const formatTime = (d: Date) =>
  d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' })

function useTheme() {
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'))
  const set = (value: boolean) => {
    document.documentElement.classList.toggle('light', value)
    try { localStorage.setItem('theme', value ? 'light' : 'dark') } catch { /* diblokir */ }
    setLight(value)
  }
  return [light, set] as const
}

export default function App() {
  const { data, docUrl, updatedAt, error, loading, refresh } = useAttendance()
  const [light, setLight] = useTheme()

  return (
    <main className="app">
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
          <div className="theme-switch" role="group" aria-label="Tema">
            <button
              type="button"
              className={`theme-btn ${!light ? 'is-active' : ''}`}
              onClick={() => setLight(false)}
              aria-pressed={!light}
              aria-label="Mode gelap"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            </button>
            <button
              type="button"
              className={`theme-btn ${light ? 'is-active' : ''}`}
              onClick={() => setLight(true)}
              aria-pressed={light}
              aria-label="Mode terang"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
