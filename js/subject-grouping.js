/* Subject Unification Grouping Engine (keeps Biologi under IPA, Pythagoras/PLSV/PTLSV under Matematika, etc.) */

const SUBJECT_RULES = [
  {
    key: 'ipa',
    parentSubject: 'IPA',
    keywords: [
      'ipa', 'ilmu pengetahuan alam', 'biologi', 'fisika', 'kimia',
      'ekosistem', 'fotosintesis', 'sel makhluk', 'organel', 'genetika',
      'pewarisan sifat', 'metabolisme', 'hukum newton', 'kinematika', 'dinamika',
      'listrik', 'magnet', 'optik', 'gelombang', 'termodinamika', 'stoikiometri',
      'larutan', 'asam basa', 'ikatan kimia', 'sistem pencernaan',
      'sistem pernapasan', 'peredaran darah', 'tata surya', 'sains',
    ],
  },
  {
    key: 'matematika',
    parentSubject: 'Matematika',
    keywords: [
      'matematika', 'mtk', 'math', 'pythagoras', 'teorema pythagoras',
      'plsv', 'ptlsv', 'persamaan linear', 'pertidaksamaan', 'aljabar',
      'geometri', 'trigonometri', 'kalkulus', 'statistika', 'peluang',
      'probabilitas', 'pecahan', 'aritmatika', 'bangun datar', 'bangun ruang',
      'fungsi kuadrat', 'persamaan kuadrat', 'logaritma', 'eksponen',
      'matriks', 'vektor', 'integral', 'turunan', 'diferensial',
      'limit fungsi', 'barisan dan deret', 'himpunan', 'bilangan bulat',
    ],
  },
  {
    key: 'b-indonesia',
    parentSubject: 'B. Indonesia',
    keywords: [
      'b. indonesia', 'b indonesia', 'bahasa indonesia', 'b.indo', 'bindo',
      'ide pokok', 'kalimat efektif', 'teks eksposisi', 'teks narasi',
      'teks deskripsi', 'teks argumentasi', 'teks laporan', 'teks prosedur',
      'puisi', 'cerpen', 'sastra indonesia', 'paragraf', 'puebi', 'eyd',
      'majas', 'imbuhan',
    ],
  },
  {
    key: 'b-inggris',
    parentSubject: 'B. Inggris',
    keywords: [
      'b. inggris', 'b inggris', 'bahasa inggris', 'english', 'tenses',
      'grammar', 'narrative text', 'recount text', 'procedure text',
      'descriptive text', 'analytical exposition', 'vocabulary',
      'reading comprehension', 'passive voice', 'conditional sentence',
    ],
  },
  {
    key: 'ips',
    parentSubject: 'IPS',
    keywords: [
      'ips', 'ilmu pengetahuan sosial', 'sejarah', 'geografi', 'ekonomi',
      'sosiologi', 'interaksi sosial', 'lembaga sosial', 'proklamasi',
      'kemerdekaan indonesia', 'permintaan', 'penawaran', 'keseimbangan pasar',
      'kerajaan', 'kolonialisme', 'globalisasi', 'mobilitas sosial',
      'peta dan lokasi', 'kependudukan',
    ],
  },
  {
    key: 'ppkn',
    parentSubject: 'PPKn',
    keywords: [
      'ppkn', 'pkn', 'pancasila', 'kewarganegaraan', 'uud 1945',
      'konstitusi', 'hak dan kewajiban', 'demokrasi', 'nkri',
    ],
  },
  {
    key: 'informatika',
    parentSubject: 'Informatika',
    keywords: [
      'informatika', 'tik', 'pemrograman', 'algoritma', 'coding',
      'basis data', 'database', 'jaringan komputer', 'struktur data',
      'python', 'javascript', 'html', 'css',
    ],
  },
  {
    key: 'pendidikan-agama',
    parentSubject: 'Pendidikan Agama',
    keywords: ['pai', 'pendidikan agama', 'fiqih', 'akidah', 'akhlak', 'sejarah islam'],
  },
];

function cleanSpace(input) {
  return String(input || '').trim().replace(/\s+/g, ' ');
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKeyword(haystack, keyword) {
  if (!haystack || !keyword) return false;
  if (keyword.includes(' ') || keyword.includes('.')) {
    return haystack.includes(keyword);
  }
  const re = new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i');
  return re.test(haystack);
}

export function resolveUnifiedSubject(rawSubject, title) {
  const cleanSubject = cleanSpace(rawSubject);
  const cleanTitle = cleanSpace(title);
  const lowerSubject = cleanSubject.toLowerCase();
  const lowerCombined = `${cleanSubject} ${cleanTitle}`.toLowerCase().trim();

  for (const rule of SUBJECT_RULES) {
    if (rule.keywords.some((kw) => matchesKeyword(lowerSubject, kw))) {
      const isSameAsParent =
        lowerSubject === rule.parentSubject.toLowerCase() ||
        lowerSubject === rule.key ||
        lowerSubject === 'mtk' ||
        !cleanSubject;
      const subTopic = !isSameAsParent
        ? cleanTitle && !cleanTitle.toLowerCase().includes(lowerSubject)
          ? `${cleanSubject} · ${cleanTitle}`
          : cleanSubject
        : cleanTitle || rule.parentSubject;
      return {
        key: rule.key,
        parentSubject: rule.parentSubject,
        subTopic,
      };
    }
  }

  for (const rule of SUBJECT_RULES) {
    if (rule.keywords.some((kw) => matchesKeyword(lowerCombined, kw))) {
      const subTopic = cleanTitle || cleanSubject || rule.parentSubject;
      return {
        key: rule.key,
        parentSubject: rule.parentSubject,
        subTopic,
      };
    }
  }

  const fallbackName = cleanSubject || cleanTitle || 'Umum';
  return {
    key: fallbackName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'umum',
    parentSubject: fallbackName,
    subTopic: cleanTitle || fallbackName,
  };
}
