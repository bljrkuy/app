# BelajarKuy (BKUY!) — Vanilla HTML5 / CSS3 / JS + Local Node.js API

Rekonstruksi penuh dengan **100% kesetaraan fitur & visual (feature parity)** dari ekosistem pembelajaran AI **BelajarKuy (`belajarkuy.id`) — No One Is Left Behind** menggunakan teknologi web murni tanpa framework frontend:

- **Frontend Murni**: HTML5, CSS3 (Custom Properties 4 Tema), Vanilla ES6+ Modules.
- **Backend & API Lokal**: Node.js + Express (`server.js` + `api/*.js`), penyimpanan JSON persisten (`data/db.json`), autentikasi email/username + Google OAuth, Gemini AI, ekstraksi dokumen OCR/PDF/DOCX/PPTX/XLSX, QR Sertifikat, dan WebSocket real-time untuk Komunitas (`/ws/community`).

## Struktur Direktori

- `index.html` — Onboarding & Landing Page (FAQ, AI Tutor showcase, Knowledge Vault, ulasan publik, verifikasi sertifikat `?verifyCert=...`)
- `login.html` — Halaman Masuk (Email atau Username + Password, Remember Me, Lupa Kata Sandi, Google Sign-In)
- `register.html` — Halaman Daftar Akun (Nama Lengkap, Username unik, Email, Kata Sandi, Validasi duplikat, Verifikasi email, Daftar Google)
- `app.html` — Aplikasi Utama BelajarKuy (Diagnostik Awal + 15 rute penuh termasuk Beranda, Pusat Belajar + Quick Study + Papan Tulis Realistis, AI Tutor 4 Persona + Live Voice + Visual Concept Canvas, Knowledge Vault + Knowledge Graph + Semantic Search, Kuis Adaptif Anti-Trigger + Evaluasi AI, Jadwal Belajar + Spaced Repetition, AI Socratic Debate Arena, Analisis Mapel Terpadu + Kanvas Evaluasi Rubrik, Komunitas Real-time + Polling + Papan Tulis, Leaderboard Daerah & Staf, Sertifikat Digital + QR + PNG/PDF/Print, Review & Surat Rahasia Admin, Profil + BKUY! Student Card + Toko Tema 17 Karya Kanvas, Pengaturan, dan Admin Dashboard 9 Tab).

## Cara Menjalankan Secara Lokal

1. Masuk ke folder proyek:
   ```bash
   cd belajarkuy-vanilla
   ```
2. Salin konfigurasi lingkungan:
   ```bash
   cp .env.example .env
   ```
   Isi `GEMINI_API_KEY` dan (opsional) `GOOGLE_CLIENT_ID` / `RESEND_API_KEY` di `.env`.
3. Pasang dependensi backend:
   ```bash
   npm install
   ```
4. Jalankan server lokal:
   ```bash
   npm start
   ```
5. Buka browser ke `http://localhost:3000`.

> **Catatan Hosting**: Seluruh path CSS, aset gambar, ikon, halaman HTML, dan ES Module menggunakan path relatif (`./css/...`, `./js/...`, `./assets/...`) sehingga tampilan CSS & desain tetap termuat sempurna baik di `http://localhost:3000` maupun di subpath hosting (seperti GitHub Pages). Untuk menjalankan endpoint API lokal (`api/*.js`), login/register, database JSON, dan Gemini AI, pastikan server Node.js (`npm start`) aktif.

