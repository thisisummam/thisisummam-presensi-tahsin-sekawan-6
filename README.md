# Presensi Tahsin Sekawan 6

Website publik, hanya baca. Data diambil dari satu dokumen Google ([Presensi Tahsin Mentor Ummam Des - Jan.docx](https://docs.google.com/document/d/1TGxF21bauV8JJ97UyBUj-ZP4CgQ179Vo/edit?usp=sharing&ouid=100080793838470903286&rtpof=true&sd=true)), tanpa database dan tanpa login.

## Preview Tabel Halaman Pertama

**ABSEN TAHFIZH & TAHSIN AL-QUR’AN**  
ASRAMA PUTRA AL-MUNAWWARAH — UNIVERSITAS ISLAM RIAU  
DESEMBER 2026 | Mentor: Khairul Ummam

*Sumber: Presensi Tahsin Mentor Ummam.docx (https://docs.google.com/document/d/1TGxF21bauV8JJ97UyBUj-ZP4CgQ179Vo/edit?usp=sharing&ouid=100080793838470903286&rtpof=true&sd=true) (M = Malam, S = Subuh/Siang).*

## Struktur

    index.html                  halaman + pemulih tema
    server/document.js          proxy (LINK DOKUMEN ADA DI SINI)
    api/document.js             adapter Vercel
    functions/api/document.js   adapter Cloudflare Pages
    vite.config.ts              proxy untuk dev/preview lokal
    src/lib/parseDocx.ts        pembaca tabel dan kalkulasi
    src/useAttendance.ts        ambil data, refresh, pesan error
    src/components/             tabel dan kotak rekap
    src/App.tsx, styles.css     tampilan

## Konfigurasi link dokumen

1. Di Drive: Bagikan → "Siapa saja yang memiliki link" → Pelihat. Jangan nonaktifkan unduhan.
2. Ganti `DEFAULT_DOC_URL` di `server/document.js`, atau isi environment variable `DOC_URL` di hosting.
3. File .docx di Drive maupun Google Docs asli sama-sama dicoba. Jika Anda mengonversi file ke Google Docs, link-nya berubah, jadi perbarui konfigurasi.

## Aturan pembacaan

- Yang diproses: tabel pertama berkolom "Nama" sebelum pemisah halaman pertama.
- Kolom presensi: kolom bertanggal atau di bawah header "Tanggal". Kolom No, Nama, Jumlah/Ket tidak dihitung.
- Jika satu tanggal punya dua sub-kolom (mis. M dan S), masing-masing dihitung sendiri.
- ✓ ✔ √ = Hadir, I = Izin, S = Sakit, A = Alpa (huruf kecil juga diterima).
- Isi lain (mis. "✓✓", "H", "-") tidak dihitung dan diberi peringatan.
- Baris tanpa nama dan tanpa isian ditampilkan di tabel, tanpa kotak rekap.

## Batasan

- Dokumen Word tidak menyimpan posisi halaman secara pasti. Pemisah halaman/section eksplisit dipatuhi.
  Letakkan tabel presensi di halaman 1 dan beri page break sebelum konten halaman berikutnya.
- Simbol yang dibuat sebagai gambar atau bentuk (shape) tidak dihitung dan ditandai tidak dikenal.
- Warna sel, lebar kolom, dan jenis huruf asli tidak ditiru.
- Seluruh isi file .docx terkirim ke browser melalui `/api/document`, termasuk halaman lain. Jangan taruh data rahasia di dokumen itu.