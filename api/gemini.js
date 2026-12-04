import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getEnvConfig } from './config.js';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FAST_MODEL = 'gemini-3.1-flash-lite';
const telemetryHistory = [];

function getGeminiKey() {
  return getEnvConfig().geminiApiKey;
}

export function isGeminiConfigured() {
  return Boolean(getGeminiKey());
}

function createAiClient() {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di file .env server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 45_000,
    },
  });
}

function recordTelemetry(entry) {
  telemetryHistory.unshift({
    ...entry,
    id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  });
  if (telemetryHistory.length > 100) telemetryHistory.length = 100;
}

export function getAiTelemetryStats() {
  const totalRequests = telemetryHistory.length;
  const totalTokens = telemetryHistory.reduce((acc, item) => acc + item.estimatedTokens, 0);
  const errorCount = telemetryHistory.filter((item) => !item.success).length;
  const avgLatencyMs =
    totalRequests > 0
      ? Math.round(telemetryHistory.reduce((acc, item) => acc + item.latencyMs, 0) / totalRequests)
      : 0;
  return {
    totalRequests,
    totalTokens,
    errorCount,
    avgLatencyMs,
    recentLogs: telemetryHistory.slice(0, 20),
  };
}

function isAuthFailureError(msg) {
  return msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('API key not valid');
}

function isTransientQuotaOrNetworkError(msg) {
  const lower = msg.toLowerCase();
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('overloaded') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed')
  );
}

async function generateWithResilience(params, options = {}) {
  const ai = createAiClient();
  const basePair = options.preferFastModel ? [FAST_MODEL, PRIMARY_MODEL] : [PRIMARY_MODEL, FAST_MODEL];
  const attempts = [basePair[0], basePair[1], basePair[0], basePair[1]];
  const backoffMs = [1200, 2600, 4500];
  let lastError;

  for (let i = 0; i < attempts.length; i++) {
    const model = attempts[i];
    const thinkingLevel = model === FAST_MODEL ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
    try {
      const response = await ai.models.generateContent({
        ...params,
        model,
        config: {
          ...params.config,
          thinkingConfig: { thinkingLevel },
        },
      });
      if (response.text && response.text.trim().length > 0) {
        return { response, modelUsed: model };
      }
      lastError = new Error(`Model ${model} mengembalikan respons kosong.`);
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      if (isAuthFailureError(msg)) break;
      const transient = isTransientQuotaOrNetworkError(msg);
      if (!transient && i >= 1) break;
      if (i < attempts.length - 1) {
        const baseDelay = transient ? (backoffMs[i] ?? 3000) : 250;
        const jitter = Math.floor(Math.random() * 350);
        await new Promise((r) => setTimeout(r, baseDelay + jitter));
        continue;
      }
    }
    if (i < attempts.length - 1) {
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  const errMsg = lastError instanceof Error ? lastError.message : String(lastError);
  if (isAuthFailureError(errMsg)) {
    throw new Error('Kunci Gemini API pada file .env belum valid atau tidak aktif.');
  }
  if (isTransientQuotaOrNetworkError(errMsg) && (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429') || errMsg.toLowerCase().includes('quota'))) {
    throw new Error('Kuota permintaan AI sedang padat sementara. Tunggu beberapa detik lalu coba lagi.');
  }
  throw new Error(`Layanan AI gagal memproses permintaan: ${errMsg.slice(0, 220)}`);
}

function safeParseJson(rawText, fallback) {
  const text = (rawText ?? '').trim();
  if (!text) return fallback;
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    const firstArr = cleaned.indexOf('[');
    const lastArr = cleaned.lastIndexOf(']');
    if (firstArr !== -1 && lastArr > firstArr && (firstObj === -1 || firstArr < firstObj)) {
      try {
        return JSON.parse(cleaned.slice(firstArr, lastArr + 1));
      } catch {
        return fallback;
      }
    }
    if (firstObj !== -1 && lastObj > firstObj) {
      try {
        return JSON.parse(cleaned.slice(firstObj, lastObj + 1));
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

export function cleanReadableMathText(raw) {
  if (!raw) return '';
  let text = String(raw).replace(/\r\n/g, '\n');
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, '$1');
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, '$1');
  text = text.replace(/\$([^\n$]{1,120}?)\$/g, '$1');
  for (let i = 0; i < 3; i++) {
    text = text.replace(/\\(?:d|t)?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, (_m, num, den) => {
      const n = num.trim();
      const d = den.trim();
      const wrapN = n.includes(' ') || n.includes('+') || n.includes('-') ? `(${n})` : n;
      const wrapD = d.includes(' ') || d.includes('+') || d.includes('-') ? `(${d})` : d;
      return `${wrapN}/${wrapD}`;
    });
  }
  text = text.replace(/\\sqrt\s*\{([^{}]+)\}/g, (_m, inner) => {
    const clean = inner.trim();
    return clean.length <= 2 ? `√${clean}` : `√(${clean})`;
  });
  text = text.replace(/\\(?:text|mathrm|mathbf|textbf|mathit|operatorname)\s*\{([^{}]*)\}/g, '$1');
  text = text.replace(/\\(?:left|right)\b/g, '');
  text = text
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\\div\b/g, '÷')
    .replace(/\\pm\b/g, '±')
    .replace(/\\leq?\b/g, '≤')
    .replace(/\\geq?\b/g, '≥')
    .replace(/\\neq?\b/g, '≠')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/\\rightarrow\b|\\to\b/g, '→');
  const supMap = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  text = text.replace(/\^\{([0-9]+)\}/g, (_m, d) => d.split('').map((c) => supMap[c] || c).join(''));
  text = text.replace(/\^([0-9])\b/g, (_m, c) => supMap[c] || `^${c}`);
  text = text.replace(/\\[a-zA-Z]+/g, '');
  text = text.replace(/\{([^{}\n]{1,80})\}/g, '$1');
  text = text.replace(/^#{1,6}\s+/gm, '').replace(/^\s*[-*_]{3,}\s*$/gm, '').replace(/^\s*>\s?/gm, '');
  return text.replace(/`([^`\n]+)`/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
}

const PLAIN_READABLE_STYLE = `Aturan Penulisan Wajib:
- Langsung ke inti, ringkas, dan jelas.
- DILARANG menulis kode LaTeX seperti \\frac{a}{b}, \\sqrt{x}, \\times, $...$, atau $$...$$.
- Tulis rumus dengan simbol biasa yang langsung terbaca manusia: 1/2, a² + b² = c², √16 = 4, 3 × 4, π ≈ 3,14.
- Kurangi simbol markdown berlebihan dan gunakan bahasa profesional namun ramah pelajar.`;

const PERSONA_PROMPTS = {
  bu_elina: `Kamu adalah **Bu Elina**, guru di BelajarKuy yang sangat baik, ramah, sabar, hangat, dan cerdas untuk pelajar Indonesia (SD, SMP, SMA, hingga Perguruan Tinggi).`,
  kak_handi: `Kamu adalah **Kak Handi**, mentor muda asal Jakarta Selatan (Jaksel) di BelajarKuy yang asik, santai, nyambung sama anak muda Indonesia, tapi pinter banget dan akademisnya tajam.`,
  kak_arkan: `Kamu adalah **Kak Arkan**, Master Analis & Penguji Kritis (Socratic Debate Opponent) di BelajarKuy.`,
  tan_malaka: `Kamu adalah **Tan Malaka**, pemikir besar, revolusioner, dan negarawan Indonesia dengan integritas mutlak dan nalar dialektika Madilog.`,
};

const MODE_PROMPTS = {
  super_simple: 'Mode Penjelasan: SUPER SIMPLE — gunakan bahasa paling sederhana bagi pemula.',
  step_by_step: 'Mode Penjelasan: STEP BY STEP — pecah menjadi langkah bernomor yang runtut.',
  deep_learning: 'Mode Penjelasan: DEEP LEARNING — bahas akar filosofis, mekanisme inti, dan kasus batas.',
  analogy: 'Mode Penjelasan: ANALOGY MODE — gunakan analogi kehidupan sehari-hari di Indonesia.',
  academic: 'Mode Penjelasan: ACADEMIC MODE — terminologi ilmiah formal dan akurat.',
  socratic: 'Mode Penjelasan: SOCRATIC MODE — jangan langsung beri jawaban final; ajukan pertanyaan pemantik.',
  practical: 'Mode Penjelasan: PRACTICAL MODE — fokus pada penerapan nyata di sekolah/kampus/ujian.',
};

const ROOM_FEATURE_PROMPTS = {
  tutor: 'Konteks Fitur: Pendampingan Belajar Personal.',
  debate: 'Konteks Fitur: AI DEBATE MODE — tantang argumen pengguna secara logis.',
  research: 'Konteks Fitur: AI RESEARCH ASSISTANT — bantu brainstorm riset & metodologi tanpa mengarang referensi.',
  real_life: 'Konteks Fitur: REAL-LIFE APPLICATION — tantang siswa mempraktikkan konsep.',
};

const VALID_SCENE_KINDS = new Set([
  'geometry_2d', 'geometry_3d', 'coordinate_graph', 'physics_diagram', 'science_cycle',
  'atom_molecule', 'cell_biology', 'solar_system', 'flow_chart', 'bar_chart',
  'character_scene', 'custom_primitives',
]);

function clampPercent(val, fallback = 50) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(4, Math.min(96, Math.round(n * 10) / 10));
}

function sanitizeServerVisualScene(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const kind = VALID_SCENE_KINDS.has(String(raw.kind || '').trim()) ? String(raw.kind).trim() : 'flow_chart';
  const title = cleanReadableMathText(String(raw.title || '')).slice(0, 110);
  if (!title) return undefined;
  const scene = { kind, title };
  if (raw.subtitle) scene.subtitle = cleanReadableMathText(String(raw.subtitle)).slice(0, 140);
  if (raw.backdrop) scene.backdrop = String(raw.backdrop);
  if (raw.shapeName) scene.shapeName = String(raw.shapeName);
  if (raw.graphType) scene.graphType = String(raw.graphType);
  if (raw.graphFormula) scene.graphFormula = cleanReadableMathText(String(raw.graphFormula)).slice(0, 80);
  if (raw.physicsScenario) scene.physicsScenario = String(raw.physicsScenario);
  if (Array.isArray(raw.dimensions)) {
    scene.dimensions = raw.dimensions.slice(0, 6).map((d) => ({
      symbol: cleanReadableMathText(String(d?.symbol || '')).slice(0, 20),
      label: cleanReadableMathText(String(d?.label || '')).slice(0, 48),
      value: cleanReadableMathText(String(d?.value || '')).slice(0, 48),
    })).filter((d) => d.symbol && d.value);
  }
  if (Array.isArray(raw.chartBars)) {
    scene.chartBars = raw.chartBars.slice(0, 7).map((b) => ({
      label: cleanReadableMathText(String(b?.label || '')).slice(0, 32),
      value: Number(b?.value) || 0,
      unit: b?.unit ? String(b.unit).slice(0, 16) : undefined,
    })).filter((b) => b.label);
  }
  if (Array.isArray(raw.cycleSteps)) {
    scene.cycleSteps = raw.cycleSteps.slice(0, 6).map((s) => ({
      title: cleanReadableMathText(String(s?.title || '')).slice(0, 48),
      detail: s?.detail ? cleanReadableMathText(String(s.detail)).slice(0, 80) : undefined,
    })).filter((s) => s.title);
  }
  if (Array.isArray(raw.primitives)) {
    scene.primitives = raw.primitives.slice(0, 14).map((p) => ({
      shape: String(p?.shape || 'rounded_rect'),
      x: clampPercent(p?.x, 50),
      y: clampPercent(p?.y, 50),
      w: Number.isFinite(Number(p?.w)) ? Number(p.w) : undefined,
      h: Number.isFinite(Number(p?.h)) ? Number(p.h) : undefined,
      x2: Number.isFinite(Number(p?.x2)) ? clampPercent(p.x2, 70) : undefined,
      y2: Number.isFinite(Number(p?.y2)) ? clampPercent(p.y2, 50) : undefined,
      radius: Number.isFinite(Number(p?.radius)) ? Number(p.radius) : undefined,
      fill: p?.fill ? String(p.fill).slice(0, 36) : undefined,
      stroke: p?.stroke ? String(p.stroke).slice(0, 36) : undefined,
      label: p?.label ? cleanReadableMathText(String(p.label)).slice(0, 48) : undefined,
      sublabel: p?.sublabel ? cleanReadableMathText(String(p.sublabel)).slice(0, 48) : undefined,
    }));
  }
  if (Array.isArray(raw.annotations)) {
    scene.annotations = raw.annotations.slice(0, 5).map((a) => ({
      label: cleanReadableMathText(String(a?.label || '')).slice(0, 40),
      detail: cleanReadableMathText(String(a?.detail || '')).slice(0, 140),
    })).filter((a) => a.label && a.detail);
  }
  return scene;
}

const VISUAL_SCENE_GUIDE = `PANDUAN SPESIFIKASI VISUAL KANVAS (HTML5 <canvas> BelajarKuy):
Pilih "kind": 'geometry_2d', 'geometry_3d', 'coordinate_graph', 'physics_diagram', 'atom_molecule', 'cell_biology', 'solar_system', 'science_cycle', 'flow_chart', 'bar_chart', 'character_scene', atau 'custom_primitives'.`;

function buildLocalDocFallback(input) {
  const title = cleanReadableMathText(input.fileName || 'Materi Belajar').slice(0, 120) || 'Materi Belajar';
  const rawText = (input.textContent || '').trim();
  const excerpt = rawText.slice(0, 600) || `Topik "${title}" siap dipelajari.`;
  return {
    title,
    subject: 'Umum',
    educationLevel: input.educationLevel || 'Umum',
    language: 'Indonesia',
    summary: `Inti Materi:\nMateri ini membahas konsep utama mengenai ${title}.\n\nPoin Penting:\n1. Pahami definisi dasar dari ${title}.\n2. Hubungkan konsep inti dengan contoh sehari-hari.\n3. Latih pemahaman lewat kuis dan catatan pribadi.\n\nGambaran Sederhana: Bayangkan ${title} seperti menyusun balok bangunan dari dasar agar kokoh ke atas.`,
    deepExplanation: `1. Gambaran Awal & Kenapa Ini Penting\nTopik ${title} merupakan fondasi penting dalam jenjang ${input.educationLevel || 'Umum'}.\n\n2. Penjelasan Langkah demi Langkah\n${excerpt}\n\n3. Aturan Kunci\nIdentifikasi konsep utama, hubungkan sebab-akibat, lalu uji dengan contoh.\n\n4. Cara Belajar Lanjut\nTambahkan GEMINI_API_KEY di file .env agar AI Brain menyusun analisis mendalam otomatis dari dokumenmu.`,
    sourceExcerpt: excerpt,
    learningObjectives: [
      `Memahami konsep dasar ${title}`,
      `Mengenali penerapan ${title} dalam soal`,
    ],
    concepts: [
      { label: title, definition: excerpt.slice(0, 220), formula: '', relatedLabels: ['Penerapan'] },
    ],
    tags: [title, 'BelajarKuy'],
    flashcards: [
      { front: `Apa gagasan utama dari ${title}?`, back: excerpt.slice(0, 220) },
      { front: `Bagaimana cara mempraktikkan ${title}?`, back: 'Pahami konsep dasar lalu kerjakan variasi soal secara bertahap.' },
    ],
    mindMap: {
      center: title,
      branches: [
        { title: 'Konsep Inti', children: ['Definisi dasar', 'Prinsip utama'] },
        { title: 'Penerapan', children: ['Contoh nyata', 'Latihan soal'] },
      ],
    },
    references: [{ section: 'Sumber Input', excerpt }],
  };
}

export async function processLearningDocument(input) {
  const start = Date.now();
  const cleanInputText = (input.textContent || '').replace(/\0/g, '').trim();

  if (!isGeminiConfigured()) {
    return buildLocalDocFallback(input);
  }

  const systemInstruction = `Kamu adalah BELAJARKUY AI LEARNING BRAIN (BK-LB) untuk pelajar Indonesia.
Field "summary" WAJIB memiliki bagian "Inti Materi:", "Poin Penting:" (1..3), dan "Gambaran Sederhana:".
Field "deepExplanation" WAJIB terstruktur 1..5 langkah yang ramah pelajar.
Sertakan 3-5 learningObjectives, 3-5 concepts, 5 flashcards, mindMap + 1 visualScene, 2 references, 3 tags.
Sesuaikan bahasa dengan jenjang: ${input.educationLevel || 'Umum'}.
${VISUAL_SCENE_GUIDE}
${PLAIN_READABLE_STYLE}`;

  const hasBinary = Boolean(input.fileBuffer && input.mimeType);
  const promptText = cleanInputText
    ? `Pelajari materi berikut (Sumber: ${input.fileName || 'Teks'}):\n\n${cleanInputText.slice(0, 45000)}`
    : `Ekstrak seluruh isi dokumen/gambar "${input.fileName || 'Dokumen'}" dan susun paket belajar JSON lengkap.`;

  const contentsPayload = hasBinary
    ? {
        parts: [
          { inlineData: { mimeType: input.mimeType, data: input.fileBuffer.toString('base64') } },
          { text: `${promptText}\nKembalikan JSON valid berisi title, subject, educationLevel, language, summary, deepExplanation, sourceExcerpt, learningObjectives, concepts, tags, flashcards, mindMap, references.` },
        ],
      }
    : `${promptText}\nKembalikan JSON valid berisi title, subject, educationLevel, language, summary, deepExplanation, sourceExcerpt, learningObjectives, concepts, tags, flashcards, mindMap, references.`;

  try {
    const { response, modelUsed } = await generateWithResilience({
      contents: contentsPayload,
      config: { systemInstruction, responseMimeType: 'application/json' },
    });
    const rawText = (response.text ?? '{}').trim();
    const rawParsed = safeParseJson(rawText, {});
    const fb = buildLocalDocFallback(input);

    const normalized = {
      title: cleanReadableMathText(rawParsed.title || fb.title).slice(0, 200) || fb.title,
      subject: cleanReadableMathText(rawParsed.subject || 'Umum').slice(0, 80) || 'Umum',
      educationLevel: String(rawParsed.educationLevel || input.educationLevel || 'Umum').slice(0, 40),
      language: String(rawParsed.language || 'Indonesia').slice(0, 40),
      summary: cleanReadableMathText(rawParsed.summary || fb.summary).slice(0, 12000),
      deepExplanation: cleanReadableMathText(rawParsed.deepExplanation || rawParsed.summary || fb.deepExplanation).slice(0, 25000),
      sourceExcerpt: String(rawParsed.sourceExcerpt || cleanInputText.slice(0, 2000) || '').slice(0, 15000),
      learningObjectives: Array.isArray(rawParsed.learningObjectives) && rawParsed.learningObjectives.length
        ? rawParsed.learningObjectives.map((s) => cleanReadableMathText(String(s)).slice(0, 300)).slice(0, 15)
        : fb.learningObjectives,
      concepts: Array.isArray(rawParsed.concepts) && rawParsed.concepts.length
        ? rawParsed.concepts.filter((c) => c?.label).map((c) => ({
            label: cleanReadableMathText(c.label).slice(0, 120),
            definition: cleanReadableMathText(c.definition || '').slice(0, 1000),
            formula: cleanReadableMathText(c.formula || '').slice(0, 300),
            relatedLabels: Array.isArray(c.relatedLabels) ? c.relatedLabels.map(String).slice(0, 10) : [],
          }))
        : fb.concepts,
      tags: Array.isArray(rawParsed.tags) && rawParsed.tags.length ? rawParsed.tags.map(String).slice(0, 15) : fb.tags,
      flashcards: Array.isArray(rawParsed.flashcards) && rawParsed.flashcards.length
        ? rawParsed.flashcards.filter((f) => f?.front && f?.back).map((f) => ({
            front: cleanReadableMathText(String(f.front)).slice(0, 500),
            back: cleanReadableMathText(String(f.back)).slice(0, 1000),
          })).slice(0, 30)
        : fb.flashcards,
      mindMap: rawParsed.mindMap && typeof rawParsed.mindMap === 'object'
        ? {
            center: cleanReadableMathText(rawParsed.mindMap.center || fb.title).slice(0, 160),
            branches: Array.isArray(rawParsed.mindMap.branches)
              ? rawParsed.mindMap.branches.map((b) => ({
                  title: cleanReadableMathText(String(b?.title || 'Cabang')).slice(0, 120),
                  children: Array.isArray(b?.children) ? b.children.map((x) => cleanReadableMathText(String(x))).slice(0, 12) : [],
                })).slice(0, 12)
              : fb.mindMap.branches,
            ...(Array.isArray(rawParsed.mindMap.visualScenes)
              ? {
                  visualScenes: rawParsed.mindMap.visualScenes
                    .map((vs) => sanitizeServerVisualScene(vs))
                    .filter(Boolean)
                    .slice(0, 3),
                }
              : {}),
          }
        : fb.mindMap,
      references: Array.isArray(rawParsed.references) && rawParsed.references.length
        ? rawParsed.references.filter((r) => r?.section && r?.excerpt).map((r) => ({
            section: cleanReadableMathText(String(r.section)).slice(0, 200),
            excerpt: cleanReadableMathText(String(r.excerpt)).slice(0, 2000),
          }))
        : fb.references,
    };

    recordTelemetry({
      endpoint: '/api/ai/process-document',
      model: modelUsed,
      latencyMs: Date.now() - start,
      estimatedTokens: Math.round((promptText.length + rawText.length) / 4),
      success: true,
    });
    return normalized;
  } catch (error) {
    recordTelemetry({
      endpoint: '/api/ai/process-document',
      model: PRIMARY_MODEL,
      latencyMs: Date.now() - start,
      estimatedTokens: 0,
      success: false,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export async function generateTutorReply(params) {
  const start = Date.now();
  if (!isGeminiConfigured()) {
    const personaName = params.persona === 'kak_handi' ? 'Kak Handi' : params.persona === 'tan_malaka' ? 'Tan Malaka' : params.persona === 'kak_arkan' ? 'Kak Arkan' : 'Bu Elina';
    return {
      reply: `Halo! Saya ${personaName}. Pesanmu tentang "${params.message.slice(0, 80)}" sudah kucatat.\n\nSaat ini server lokal berjalan dalam mode offline tanpa GEMINI_API_KEY di .env. Tambahkan kunci Gemini di .env agar saya dapat berdiskusi mendalam serta menggambar visualisasi interaktif secara langsung!`,
    };
  }

  const wantsVisual = params.includeVisual !== false;
  const brainstormDirective = params.brainstormMode
    ? '\nMODE STUDY BUDDY LIVE: Tanggapi dengan hangat, ringkas (2-4 kalimat), tawarkan sudut pandang baru, lalu tutup dengan 1 pertanyaan pemantik.'
    : '';
  const systemInstruction = `${PERSONA_PROMPTS[params.persona] || PERSONA_PROMPTS.bu_elina}
${MODE_PROMPTS[params.mode] || MODE_PROMPTS.step_by_step}
${ROOM_FEATURE_PROMPTS[params.roomFeature] || ROOM_FEATURE_PROMPTS.tutor}${brainstormDirective}
Jenjang: ${params.educationLevel || 'Pelajar Indonesia'}.
${params.memoryContext ? `Memori AI:\n${params.memoryContext}\n` : ''}${params.documentContext ? `Konteks Materi:\n${params.documentContext.slice(0, 10000)}\n` : ''}
${wantsVisual ? `Kembalikan JSON { "reply": string, "hasVisual": boolean, "visualScene"?: VisualSceneSpec }. ${VISUAL_SCENE_GUIDE}` : ''}
${PLAIN_READABLE_STYLE}`;

  const history = Array.isArray(params.history) ? params.history : [];
  const contents = [
    ...history.filter((m) => m?.content).slice(-10).map((m) => ({
      role: m.sender === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.content) }],
    })),
    { role: 'user', parts: [{ text: params.message }] },
  ];

  try {
    const { response, modelUsed } = await generateWithResilience({
      contents,
      config: wantsVisual ? { systemInstruction, responseMimeType: 'application/json' } : { systemInstruction },
    });
    const raw = (response.text ?? '').trim();
    if (!wantsVisual) {
      const text = cleanReadableMathText(raw);
      recordTelemetry({ endpoint: '/api/ai/tutor-chat', model: modelUsed, latencyMs: Date.now() - start, estimatedTokens: Math.round((params.message.length + text.length) / 4), success: true });
      return { reply: text };
    }
    const parsed = safeParseJson(raw, {});
    const reply = cleanReadableMathText(parsed.reply || raw || 'Coba ulangi pertanyaanmu ya.');
    const visualScene = parsed.hasVisual && parsed.visualScene ? sanitizeServerVisualScene(parsed.visualScene) : undefined;
    recordTelemetry({ endpoint: '/api/ai/tutor-chat', model: modelUsed, latencyMs: Date.now() - start, estimatedTokens: Math.round((params.message.length + reply.length) / 4), success: true });
    return { reply, visualScene };
  } catch (error) {
    recordTelemetry({ endpoint: '/api/ai/tutor-chat', model: PRIMARY_MODEL, latencyMs: Date.now() - start, estimatedTokens: 0, success: false, errorMessage: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

export async function generateVisualSceneForTopic(params) {
  if (!isGeminiConfigured()) {
    return {
      kind: 'flow_chart',
      backdrop: 'blueprint',
      title: cleanReadableMathText(params.title || 'Visual Konsep'),
      subtitle: `${params.subject || 'Materi'} · Alur pemahaman konsep`,
      cycleSteps: [
        { title: '1. Konsep Inti', detail: 'Pengertian utama' },
        { title: '2. Mekanisme', detail: 'Cara kerja materi' },
        { title: '3. Penerapan', detail: 'Contoh nyata' },
      ],
    };
  }
  const { response } = await generateWithResilience(
    {
      contents: `Topik: ${params.title}\nMapel: ${params.subject || 'Umum'}\nKonteks: ${(params.context || '').slice(0, 3000)}\nRancang 1 JSON VisualSceneSpec.`,
      config: { systemInstruction: `${VISUAL_SCENE_GUIDE}\n${PLAIN_READABLE_STYLE}`, responseMimeType: 'application/json' },
    },
    { preferFastModel: true }
  );
  const parsed = safeParseJson(response.text, {});
  return sanitizeServerVisualScene(parsed) || { kind: 'flow_chart', title: params.title, cycleSteps: [{ title: 'Konsep Utama', detail: params.subject || 'Materi' }] };
}

export async function generateAdaptiveQuiz(params) {
  const start = Date.now();
  const count = Math.min(Math.max(Number(params.questionCount || 5), 3), 15);
  const expandKnowledge = params.expandKnowledge !== false;
  const previousQuestions = Array.isArray(params.previousQuestions) ? params.previousQuestions.slice(0, 25) : [];

  if (!isGeminiConfigured()) {
    const topic = params.topic || 'Materi Pembelajaran';
    const subject = params.subject || 'Umum';
    return Array.from({ length: count }).map((_, idx) => {
      if (idx === count - 2 && count >= 4) {
        return {
          id: `q_${idx + 1}`,
          questionType: 'true_false',
          difficulty: params.difficulty || 'Sedang',
          competency: `${subject} · Analisis Konsep`,
          indicator: topic,
          prompt: `Memahami alasan di balik suatu konsep pada "${topic}" jauh lebih efektif daripada sekadar menghafal kata kuncinya.`,
          options: ['Benar', 'Salah'],
          correctAnswer: 'Benar',
          explanation: `Pemahaman konseptual membantu menghadapi variasi soal baru. Wawasan Tambahan: Hubungkan ${topic} dengan contoh sehari-hari.`,
          commonMisconception: 'Hanya menghafal definisi tanpa memahami penerapannya.',
          sourceReference: topic,
        };
      }
      if (idx === count - 1 && count >= 4) {
        return {
          id: `q_${idx + 1}`,
          questionType: 'short_answer',
          difficulty: params.difficulty || 'Sedang',
          competency: `${subject} · Penerapan Nyata`,
          indicator: topic,
          prompt: `Jelaskan secara singkat satu contoh penerapan nyata konsep "${topic}" dalam kehidupan sehari-hari!`,
          options: [],
          correctAnswer: `Contoh penerapan ${topic} yang logis dan sesuai prinsip dasarnya.`,
          explanation: `Jawaban terbuka melatih kemampuan merangkai argumen sendiri. Wawasan Tambahan: Tambahkan GEMINI_API_KEY untuk koreksi AI penuh.`,
          commonMisconception: 'Menjawab terlalu umum tanpa menyebut konsep intinya.',
          sourceReference: topic,
        };
      }
      return {
        id: `q_${idx + 1}`,
        questionType: 'multiple_choice',
        difficulty: params.difficulty || 'Sedang',
        competency: `${subject} · Sudut Pandang #${idx + 1}`,
        indicator: topic,
        prompt: `Manakah pendekatan belajar yang paling tepat saat mempelajari sub-bagian #${idx + 1} dari "${topic}"?`,
        options: [
          'Memahami prinsip dasar, melihat contoh, dan menguji diri dengan variasi soal',
          'Mengabaikan konsep prasyarat dan langsung menghafal hasil akhir',
          'Menghindari latihan soal penerapan nyata',
          'Menunda evaluasi hingga lupa materinya',
        ],
        correctAnswer: 'Memahami prinsip dasar, melihat contoh, dan menguji diri dengan variasi soal',
        explanation: `Belajar bertahap memperkuat memori jangka panjang. Wawasan Tambahan: Spaced repetition membantu mengingat materi lebih lama.`,
        commonMisconception: 'Mengira hafalan cepat bertahan lama saat menghadapi soal HOTS.',
        sourceReference: topic,
      };
    });
  }

  const prevBlock = previousQuestions.length
    ? `\nHINDARI mengulang ${previousQuestions.length} soal sebelumnya:\n${previousQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`
    : '';

  const systemInstruction = `Kamu adalah AI Question Generator BelajarKuy.
Buat tepat ${count} soal BERAGAM, MUDAH DIMENGERTI, MENDIDIK, dan MEMPERLUAS WAWASAN dalam Bahasa Indonesia.
- Larang keras lintas mapel (jangan menyelipkan hitungan matematika di soal IPS/Biologi/Bahasa non-kuantitatif).
- ${expandKnowledge ? 'Perluas wawasan ke sudut pandang sebab-akibat, studi kasus, perbandingan konsep, dan pelurusan miskonsepsi agar siswa tidak kena trigger pertanyaan sama terus.' : 'Variasikan sudut pandang materi inti.'}
- Campur format bila >=4 soal: mayoritas 'multiple_choice' (4 opsi tanpa awalan A./B.), 1 'true_false' (['Benar','Salah']), 1 'short_answer' (options:[]).
- Acak posisi opsi benar dan wajib isi explanation berisi alasan + "Wawasan Tambahan: ...".
Kembalikan JSON Array berisi ${count} objek soal (id, questionType, difficulty, competency, indicator, prompt, options, correctAnswer, explanation, commonMisconception, sourceReference).
${PLAIN_READABLE_STYLE}`;

  const prompt = `Mapel: ${params.subject || 'Otomatis'}\nTopik: ${params.topic}\nJenis: ${params.quizType}\nKesulitan: ${params.difficulty}\nJenjang: ${params.educationLevel || 'Umum'}${prevBlock}\n${params.documentContext ? `Sumber:\n${params.documentContext.slice(0, 6000)}` : ''}`;

  try {
    const { response, modelUsed } = await generateWithResilience({
      contents: prompt,
      config: { systemInstruction, responseMimeType: 'application/json' },
    });
    const raw = (response.text ?? '[]').trim();
    const list = safeParseJson(raw, []);
    const questions = (Array.isArray(list) ? list : [])
      .filter((q) => q?.prompt)
      .slice(0, count)
      .map((q, idx) => {
        const qType = ['multiple_choice', 'true_false', 'short_answer', 'essay'].includes(q.questionType)
          ? q.questionType
          : 'multiple_choice';
        let opts = Array.isArray(q.options) ? q.options.map((o) => cleanReadableMathText(String(o)).replace(/^[A-D][.)]\s+/i, '').trim()).filter(Boolean) : [];
        let correct = cleanReadableMathText(String(q.correctAnswer || '')).replace(/^[A-D][.)]\s+/i, '').trim();
        if (qType === 'short_answer' || qType === 'essay') {
          opts = [];
        } else if (qType === 'true_false') {
          opts = ['Benar', 'Salah'];
          correct = /^salah$/i.test(correct) ? 'Salah' : 'Benar';
        } else if (opts.length >= 2) {
          for (let i = opts.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [opts[i], opts[j]] = [opts[j], opts[i]];
          }
          if (!opts.some((o) => o.toLowerCase() === correct.toLowerCase())) {
            correct = opts[0];
          }
        }
        return {
          id: q.id || `q_${idx + 1}`,
          questionType: qType,
          difficulty: ['Mudah', 'Sedang', 'Sulit', 'HOTS'].includes(q.difficulty) ? q.difficulty : 'Sedang',
          competency: cleanReadableMathText(String(q.competency || params.topic)),
          indicator: cleanReadableMathText(String(q.indicator || params.topic)),
          prompt: cleanReadableMathText(String(q.prompt)),
          options: opts,
          correctAnswer: correct || opts[0] || '',
          explanation: cleanReadableMathText(String(q.explanation || 'Pembahasan tersedia.')),
          commonMisconception: cleanReadableMathText(String(q.commonMisconception || 'Tinjau ulang konsep inti.')),
          sourceReference: cleanReadableMathText(String(q.sourceReference || params.topic)),
        };
      });

    recordTelemetry({ endpoint: '/api/ai/generate-quiz', model: modelUsed, latencyMs: Date.now() - start, estimatedTokens: Math.round((prompt.length + raw.length) / 4), success: true });
    return questions;
  } catch (error) {
    recordTelemetry({ endpoint: '/api/ai/generate-quiz', model: PRIMARY_MODEL, latencyMs: Date.now() - start, estimatedTokens: 0, success: false, errorMessage: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

export async function evaluateQuizWithDiagnosis(params) {
  const start = Date.now();

  const localEvaluate = () => {
    const questionEvaluations = {};
    const weakConcepts = [];
    for (const q of params.questions) {
      const userAns = String(params.answers[q.id] || '').trim();
      if (!userAns) {
        questionEvaluations[q.id] = { status: 'unanswered' };
        weakConcepts.push(q.competency || q.indicator);
      } else if (!q.options || q.options.length === 0 || q.questionType === 'short_answer' || q.questionType === 'essay') {
        const longEnough = userAns.length >= 6;
        questionEvaluations[q.id] = {
          status: longEnough ? 'reasonable_argument' : 'needs_review',
          feedback: longEnough
            ? 'Apresiasi untuk argumenmu! Jawabanmu menunjukkan pemikiran mandiri dan selaras dengan alur konsep.'
            : 'Jawabanmu masih terlalu singkat. Coba jabarkan alasan konsepnya sedikit lebih lengkap.',
        };
        if (!longEnough) weakConcepts.push(q.competency || q.indicator);
      } else if (userAns.toLowerCase() === String(q.correctAnswer || '').trim().toLowerCase()) {
        questionEvaluations[q.id] = { status: 'correct' };
      } else {
        questionEvaluations[q.id] = { status: 'needs_review', feedback: 'Yuk simak kembali pembahasan konsep ini.' };
        weakConcepts.push(q.competency || q.indicator);
      }
    }
    const correctCount = Object.values(questionEvaluations).filter((e) => e.status === 'correct' || e.status === 'reasonable_argument').length;
    const score = Math.round((correctCount / Math.max(1, params.questions.length)) * 100);
    return {
      score,
      correctCount,
      diagnosticFeedback: score >= 75
        ? 'Pemahamanmu sudah kuat! Pertahankan dengan meninjau wawasan tambahan.'
        : 'Usaha yang bagus! Pelajari kembali bagian yang masih perlu diperkuat di pembahasan bawah.',
      weakConcepts: Array.from(new Set(weakConcepts)).slice(0, 5),
      questionEvaluations,
      memoryUpdate: {
        topic: params.title,
        understoodConcepts: `${correctCount} dari ${params.questions.length} konsep sudah tepat`,
        needsPractice: weakConcepts[0] || 'Variasi soal terapan',
        recommendedAction: 'Ulangi pembahasan soal yang masih perlu penguatan',
      },
    };
  };

  if (!isGeminiConfigured()) {
    return localEvaluate();
  }

  try {
    const summaryInput = params.questions.map((q, idx) => ({
      no: idx + 1,
      id: q.id,
      type: q.questionType,
      competency: (q.competency || '').slice(0, 80),
      prompt: (q.prompt || '').slice(0, 200),
      hasOptions: Array.isArray(q.options) && q.options.length > 0,
      correctAnswer: (q.correctAnswer || '').slice(0, 180),
      userAnswer: (params.answers[q.id] || '(Tidak dijawab)').slice(0, 350),
    }));

    const { response, modelUsed } = await generateWithResilience(
      {
        contents: `Evaluasi hasil kuis "${params.title}" (${params.subject}):\n${JSON.stringify(summaryInput)}\nKembalikan JSON dengan key: score, correctCount, diagnosticFeedback, weakConcepts, questionEvaluations ([{questionId, status, feedback}]), memoryUpdate ({topic, understoodConcepts, needsPractice, recommendedAction}).`,
        config: {
          systemInstruction: 'Kamu adalah analis BelajarKuy yang suportif. Untuk soal argumen/short_answer/essay, gunakan status "reasonable_argument" atau "correct" bila penalaran masuk akal dan hargai pemikiran unik siswa. Kembalikan JSON.',
          responseMimeType: 'application/json',
        },
      },
      { preferFastModel: true }
    );

    const parsed = safeParseJson(response.text, {});
    const fallback = localEvaluate();
    const aiMap = new Map();
    if (Array.isArray(parsed.questionEvaluations)) {
      for (const item of parsed.questionEvaluations) {
        if (item?.questionId) aiMap.set(item.questionId, item);
      }
    }

    const questionEvaluations = {};
    for (const q of params.questions) {
      const base = fallback.questionEvaluations[q.id];
      const ai = aiMap.get(q.id);
      if (base.status === 'unanswered') {
        questionEvaluations[q.id] = base;
      } else if (base.status === 'correct') {
        questionEvaluations[q.id] = { status: 'correct', feedback: ai?.feedback || base.feedback };
      } else if (!q.options?.length || q.questionType === 'short_answer' || q.questionType === 'essay') {
        const st = ['correct', 'reasonable_argument', 'needs_review'].includes(ai?.status) ? ai.status : base.status;
        questionEvaluations[q.id] = { status: st, feedback: ai?.feedback || base.feedback };
      } else {
        questionEvaluations[q.id] = { status: ai?.status === 'correct' ? 'correct' : 'needs_review', feedback: ai?.feedback || base.feedback };
      }
    }

    const correctCount = Object.values(questionEvaluations).filter((e) => e.status === 'correct' || e.status === 'reasonable_argument').length;
    const score = Math.round((correctCount / Math.max(1, params.questions.length)) * 100);
    const result = {
      score,
      correctCount,
      diagnosticFeedback: cleanReadableMathText(parsed.diagnosticFeedback || fallback.diagnosticFeedback),
      weakConcepts: Array.isArray(parsed.weakConcepts) ? parsed.weakConcepts.map(String) : fallback.weakConcepts,
      questionEvaluations,
      memoryUpdate: parsed.memoryUpdate?.topic ? parsed.memoryUpdate : fallback.memoryUpdate,
    };

    recordTelemetry({ endpoint: '/api/ai/evaluate-quiz', model: modelUsed, latencyMs: Date.now() - start, estimatedTokens: 400, success: true });
    return result;
  } catch (error) {
    recordTelemetry({ endpoint: '/api/ai/evaluate-quiz', model: PRIMARY_MODEL, latencyMs: Date.now() - start, estimatedTokens: 0, success: false, errorMessage: error instanceof Error ? error.message : String(error) });
    return localEvaluate();
  }
}

export async function generateLearningReport(params) {
  if (!isGeminiConfigured()) {
    const avg = params.quizzes.length
      ? Math.round(params.quizzes.reduce((s, q) => s + Number(q.score || 0), 0) / params.quizzes.length)
      : 0;
    return {
      progressSummary: `${params.displayName} telah mengumpulkan ${params.xp} XP, streak ${params.streakDays} hari, dan menyimpan ${params.documentsCount} materi dengan rata-rata kuis ${avg}%.`,
      masteredAreas: params.quizzes.filter((q) => (q.score || 0) >= 75).map((q) => q.subject).slice(0, 4),
      challengingAreas: params.quizzes.filter((q) => (q.score || 0) < 75).map((q) => q.subject).slice(0, 4),
      frequentMistakes: ['Perlu mengulas ulang konsep prasyarat sebelum mengerjakan soal terapan.'],
      improvedSkills: ['Konsistensi mencatat dan mengevaluasi pemahaman secara rutin.'],
      nextRecommendations: ['Kerjakan 1 kuis adaptif baru dengan fitur perluasan wawasan aktif.', 'Gunakan Papan Tulis di menu Belajar untuk memetakan alur materi.'],
      honestMotivation: 'Setiap langkah kecil hari ini membangun fondasi pemahaman jangka panjang. Terus konsisten!',
    };
  }

  const { response } = await generateWithResilience({
    contents: `Data pelajar ${params.displayName} (${params.educationLevel}): XP ${params.xp}, Streak ${params.streakDays} hari, Dokumen ${params.documentsCount}, Kuis: ${JSON.stringify(params.quizzes.slice(0, 15))}, Memori: ${JSON.stringify(params.memories.slice(0, 15))}. Buat JSON analisis jujur dengan key: progressSummary, masteredAreas, challengingAreas, frequentMistakes, improvedSkills, nextRecommendations, honestMotivation.`,
    config: { responseMimeType: 'application/json' },
  });
  return safeParseJson(response.text, {
    progressSummary: 'Laporan akademik berdasarkan aktivitas belajarmu.',
    masteredAreas: [],
    challengingAreas: [],
    frequentMistakes: [],
    improvedSkills: [],
    nextRecommendations: [],
    honestMotivation: 'Terus melangkah konsisten—tidak ada yang tertinggal.',
  });
}

export async function generateCommunityAssistantReply(params) {
  if (!isGeminiConfigured()) {
    return {
      isAcademic: true,
      reply: `Pertanyaan bagus untuk kanal ${params.roomSubject}! Mari kita pecah langkah berpikirnya: definisikan apa yang diketahui, hubungkan dengan konsep utamanya, lalu uji jawabanmu bersama teman-teman di grup.`,
    };
  }
  const { response } = await generateWithResilience(
    {
      contents: `Ruang Komunitas: ${params.roomSubject}\nPesan: ${params.question}\nKembalikan JSON { "isAcademic": boolean, "reply": string } yang singkat dan memicu diskusi sehat. ${PLAIN_READABLE_STYLE}`,
      config: { responseMimeType: 'application/json' },
    },
    { preferFastModel: true }
  );
  const parsed = safeParseJson(response.text, { isAcademic: true, reply: 'Silakan lanjutkan diskusi materinya bersama teman-teman.' });
  parsed.reply = cleanReadableMathText(parsed.reply || '');
  return parsed;
}

export async function semanticRankDocuments(query, documents) {
  if (!documents.length || !query.trim()) return [];
  if (!isGeminiConfigured()) {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    return documents
      .map((d) => {
        const hay = `${d.title} ${d.subject} ${(d.tags || []).join(' ')} ${d.summary}`.toLowerCase();
        const hits = tokens.filter((t) => hay.includes(t)).length;
        return { id: d.id, score: Number((hits / Math.max(1, tokens.length)).toFixed(4)) };
      })
      .sort((a, b) => b.score - a.score);
  }

  const ai = createAiClient();
  const queryEmb = await ai.models.embedContent({ model: 'gemini-embedding-2', contents: query });
  const qVec = queryEmb.embeddings?.[0]?.values ?? [];
  if (!qVec.length) return documents.map((d) => ({ id: d.id, score: 0 }));

  const docTexts = documents.map((d) => `${d.title} | ${d.subject} | ${(d.tags ?? []).join(', ')} | ${String(d.summary || '').slice(0, 600)}`);
  const docEmb = await ai.models.embedContent({ model: 'gemini-embedding-2', contents: docTexts });

  const cosine = (a, b) => {
    let dot = 0; let normA = 0; let normB = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) { dot += a[i] * b[i]; normA += a[i] * a[i]; normB += b[i] * b[i]; }
    return !normA || !normB ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
  };

  return documents
    .map((doc, idx) => ({ id: doc.id, score: Number(cosine(qVec, docEmb.embeddings?.[idx]?.values ?? []).toFixed(4)) }))
    .sort((a, b) => b.score - a.score);
}
