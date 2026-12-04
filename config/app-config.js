export const APP_CONFIG = {
  appName: 'BelajarKuy',
  shortLogo: 'BKUY!',
  tagline: 'No One Is Left Behind',
  domain: 'belajarkuy.id',
  contactEmail: 'halo@belajarkuy.id',
  developerHandle: 'bukhrrhndi',
  brandRepHandle: 'ndii4me',
  ceoGreetingName: 'Handi (CEO BKUY!)',
  instagramHandles: [
    { handle: '@bukhrrhndi', url: 'https://www.instagram.com/bukhrrhndi/' },
    { handle: '@belajarkuy.id', url: 'https://www.instagram.com/belajarkuy.id/' },
  ],
  themes: [
    { id: 'dark-blue', label: 'Dark Blue', swatch: '#0b214d' },
    { id: 'red', label: 'Crimson Red', swatch: '#7f1d1d' },
    { id: 'dark', label: 'Dark Charcoal', swatch: '#1e293b' },
    { id: 'light', label: 'Light Mode', swatch: '#f8fafc' },
  ],
  educationLevels: ['SD', 'SMP', 'SMA', 'SMK', 'Perguruan Tinggi', 'Umum / Mandiri'],
  sessionCookieName: 'bkuy_session',
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 hari jika Remember Me aktif
  sessionShortTtlMs: 24 * 60 * 60 * 1000, // 24 jam sesi standar
  maxUploadBytes: 10 * 1024 * 1024, // 10 MB
  certificateEligibility: {
    minStreakDays: 30,
    minXp: 1500,
    minActivities: 5,
  },
  defaultCommunityRooms: [
    { id: 'matematika', slug: 'matematika', name: 'Matematika', subject: 'Matematika', description: 'Aljabar, geometri, kalkulus, dan pemecahan soal cerita.', isPublic: true },
    { id: 'ipa', slug: 'ipa', name: 'IPA Terpadu', subject: 'IPA', description: 'Sains dasar untuk SD dan SMP dengan eksperimen konsep.', isPublic: true },
    { id: 'ips', slug: 'ips', name: 'IPS & Sosial', subject: 'IPS', description: 'Sejarah, geografi, sosiologi, dan dinamika masyarakat.', isPublic: true },
    { id: 'bahasa-indonesia', slug: 'bahasa-indonesia', name: 'Bahasa Indonesia', subject: 'Bahasa Indonesia', description: 'Tata bahasa, literasi bacaan, dan penulisan karya.', isPublic: true },
    { id: 'bahasa-inggris', slug: 'bahasa-inggris', name: 'Bahasa Inggris', subject: 'Bahasa Inggris', description: 'Grammar, reading comprehension, dan academic writing.', isPublic: true },
    { id: 'informatika', slug: 'informatika', name: 'Informatika & Coding', subject: 'Informatika', description: 'Algoritma, struktur data, dan logika komputasi.', isPublic: true },
    { id: 'ekonomi', slug: 'ekonomi', name: 'Ekonomi & Akuntansi', subject: 'Ekonomi', description: 'Mikroekonomi, makroekonomi, dan literasi keuangan.', isPublic: true },
    { id: 'fisika', slug: 'fisika', name: 'Fisika', subject: 'Fisika', description: 'Mekanika, termodinamika, optik, dan listrik magnet.', isPublic: true },
    { id: 'kimia', slug: 'kimia', name: 'Kimia', subject: 'Kimia', description: 'Stoikiometri, ikatan kimia, reaksi, dan kimia organik.', isPublic: true },
    { id: 'biologi', slug: 'biologi', name: 'Biologi', subject: 'Biologi', description: 'Sel, genetika, fisiologi, dan ekosistem.', isPublic: true },
    { id: 'perguruan-tinggi', slug: 'perguruan-tinggi', name: 'Perguruan Tinggi', subject: 'Perguruan Tinggi', description: 'Diskusi mata kuliah kampus lintas jurusan.', isPublic: true },
    { id: 'skripsi-penelitian', slug: 'skripsi-penelitian', name: 'Skripsi & Penelitian', subject: 'Skripsi & Penelitian', description: 'Metodologi, rumusan masalah, dan olah data riset.', isPublic: true },
  ],
};
