import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { getCuratedCpDataset } from '../src/lib/cpDatabase.js';
import { resolveRelevantYoutubeVideo } from '../src/lib/youtubeLibrary.js';
import {
  buildAnalyzeModulPrompt,
  buildMultiFormatMaterialPrompt,
  buildCreativeAssistantPrompt
} from '../src/lib/bahanAjarPrompts.js';
import { buildModulAjarPrompt } from '../src/lib/modulAjarPrompt.js';

export interface LiveYoutubeItem {
  id: string;
  url: string;
  title: string;
  channel: string;
  duration: string;
  thumbnail: string;
}

export async function searchLiveYoutubeVideos(subject: string, topic: string): Promise<LiveYoutubeItem[]> {
  const cleanTopic = (topic || '').replace(/^Modul Ajar:\s*/i, '').trim();
  const cleanSubject = (subject || '').trim();
  const queries = [
    `${cleanTopic} ${cleanSubject} SMA pembelajaran`.trim(),
    `${cleanTopic} pembelajaran`.trim()
  ].filter(Boolean);

  for (let qi = 0; qi < queries.length; qi++) {
    const q = queries[qi];
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), qi === 0 ? 2800 : 2000);
      const resp = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8'
          },
          signal: controller.signal
        }
      );
      clearTimeout(timer);
      if (!resp.ok) continue;
      const html = await resp.text();
      const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
      if (!match) continue;

      const data = JSON.parse(match[1]);
      const sections =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents || [];
      const found: LiveYoutubeItem[] = [];
      const seen = new Set<string>();

      for (const sec of sections) {
        const items = sec?.itemSectionRenderer?.contents || [];
        for (const it of items) {
          const vr = it?.videoRenderer;
          if (!vr || !vr.videoId || seen.has(vr.videoId)) continue;
          const titleText =
            vr.title?.runs?.map((r: any) => r.text).join('') || vr.title?.simpleText || '';
          const channelText =
            vr.ownerText?.runs?.map((r: any) => r.text).join('') || 'YouTube Edukasi';
          const durationText = vr.lengthText?.simpleText || '';
          if (!titleText) continue;
          seen.add(vr.videoId);
          found.push({
            id: vr.videoId,
            url: `https://www.youtube.com/watch?v=${vr.videoId}`,
            title: titleText,
            channel: channelText,
            duration: durationText,
            thumbnail: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`
          });
          if (found.length >= 6) break;
        }
        if (found.length >= 6) break;
      }

      if (found.length > 0) return found;
    } catch {
      // Try next query
    }
  }
  return [];
}

function isValidCustomVideoUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean || clean.includes('dQw4w9WgXcQ') || clean.includes('search_query')) return false;
  const ytMatch = clean.match(
    /(?:youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=|shorts\/)([a-zA-Z0-9_-]{11})/
  );
  return Boolean(
    (ytMatch && ytMatch[1]) ||
      clean.endsWith('.mp4') ||
      clean.endsWith('.webm') ||
      clean.startsWith('data:video/')
  );
}

function tryParseJsonCandidate(candidate: string) {
  try {
    return JSON.parse(candidate);
  } catch {
    const withoutTrailingCommas = candidate.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(withoutTrailingCommas);
  }
}

export function parseJsonSafely(text: string) {
  if (!text) throw new Error('Respon AI kosong');
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```.*$/s, '').trim();
  }

  try {
    return tryParseJsonCandidate(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');

    if (firstBrace !== -1 && lastBrace > firstBrace && (firstBracket === -1 || firstBrace < firstBracket)) {
      const candidate = cleaned.slice(firstBrace, lastBrace + 1);
      return tryParseJsonCandidate(candidate);
    } else if (firstBracket !== -1 && lastBracket > firstBracket) {
      const candidate = cleaned.slice(firstBracket, lastBracket + 1);
      return tryParseJsonCandidate(candidate);
    }
    throw new Error('Gagal mengurai respon AI ke format JSON.');
  }
}

export function cleanAiErrorMessage(err: any, flags?: { saw503?: boolean; saw429?: boolean }): string {
  if (!err && !flags?.saw503 && !flags?.saw429) return 'Gagal memproses permintaan ke AI Gemini.';
  let msg = typeof err === 'string' ? err : err?.message || '';
  try {
    const parsed = JSON.parse(msg);
    if (parsed.error?.message) {
      msg = parsed.error.message;
    }
  } catch {}

  const msgLower = msg.toLowerCase();
  if (msg.includes('Settings > Secrets')) {
    return msg;
  }
  const isAuth = err?.status === 400 || err?.status === 401 || err?.status === 403 || msgLower.includes('api_key_invalid') || msgLower.includes('permission_denied');
  if (isAuth) {
    return 'API key Gemini tidak valid atau tidak memiliki izin. Silakan periksa API key pada menu Settings > Secrets.';
  }
  if (flags?.saw503 && flags?.saw429) {
    return 'Layanan AI Google Gemini sedang mengalami lonjakan beban sesaat (503) dan kuota model utama telah mencapai batas (429). Silakan coba beberapa detik lagi, atau pilih API key dengan kuota aktif di Settings > Secrets.';
  }
  if (flags?.saw429 || msg.includes('429') || msgLower.includes('quota') || msgLower.includes('resource_exhausted')) {
    return 'Kuota permintaan AI Google Gemini telah mencapai batas (429). Mohon tunggu beberapa saat sebelum mencoba lagi, atau pilih API key aktif di Settings > Secrets.';
  }
  if (flags?.saw503 || msg.includes('503') || msg.includes('UNAVAILABLE') || msgLower.includes('high demand')) {
    return 'Layanan AI Google Gemini sedang mengalami lonjakan beban sesaat. Silakan coba beberapa detik lagi.';
  }
  return msg || 'Gagal memproses permintaan ke AI Gemini.';
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timeout (${Math.round(timeoutMs / 1000)}d) pada ${label}`));
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function generateContentWithFallback(
  ai: GoogleGenAI,
  prompt: string,
  preferredThinking: ThinkingLevel = ThinkingLevel.LOW
) {
  const startedAll = Date.now();
  const totalBudgetMs = 52000;
  const schedule: Array<{ model: string; thinking?: ThinkingLevel; timeoutMs: number; delayBeforeMs: number }> = [
    { model: 'gemini-4-hydrogen', thinking: preferredThinking, timeoutMs: 28000, delayBeforeMs: 0 },
    { model: 'gemini-3.1-flash-lite', thinking: undefined, timeoutMs: 26000, delayBeforeMs: 1100 },
    { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, timeoutMs: 26000, delayBeforeMs: 2500 },
    { model: 'gemini-3.1-flash-lite', thinking: undefined, timeoutMs: 25000, delayBeforeMs: 2000 }
  ];

  let lastError: any = null;
  let saw503 = false;
  let saw429 = false;
  const quotaBlockedModels = new Set<string>();

  for (let idx = 0; idx < schedule.length; idx++) {
    const step = schedule[idx];
    if (quotaBlockedModels.has(step.model)) {
      continue;
    }

    const remainingBeforeWait = totalBudgetMs - (Date.now() - startedAll);
    if (remainingBeforeWait < 6000) break;

    if (step.delayBeforeMs > 0) {
      const jitter = Math.floor(Math.random() * 450);
      const waitMs = Math.min(step.delayBeforeMs + jitter, Math.max(0, remainingBeforeWait - 5500));
      if (waitMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }

    const remainingBudget = totalBudgetMs - (Date.now() - startedAll);
    if (remainingBudget < 5000) break;

    const attemptTimeout = Math.min(step.timeoutMs, remainingBudget);
    const startedAt = Date.now();
    try {
      const config: Record<string, any> = {
        responseMimeType: 'application/json'
      };
      if (step.model === 'gemini-4-hydrogen' && step.thinking) {
        config.thinkingConfig = { thinkingLevel: step.thinking };
      }
      const response = await withTimeout(
        ai.models.generateContent({
          model: step.model,
          contents: prompt,
          config
        }),
        attemptTimeout,
        `${step.model} step ${idx + 1}`
      );

      const text = response.text;
      if (text) {
        return parseJsonSafely(text);
      }
      throw new Error('Model mengembalikan respons kosong.');
    } catch (err: any) {
      const elapsed = Date.now() - startedAt;
      const msgLower = String(err?.message || '').toLowerCase();
      const isUnavailable = err?.status === 503 || msgLower.includes('503') || msgLower.includes('unavailable') || msgLower.includes('high demand');
      const isQuotaOrRateLimit = err?.status === 429 || msgLower.includes('429') || msgLower.includes('quota') || msgLower.includes('resource_exhausted');
      const isHardQuotaExhausted = isQuotaOrRateLimit && (msgLower.includes('exceeded your current quota') || msgLower.includes('plan and billing'));
      const isAuthOrConfig = err?.status === 400 || err?.status === 401 || err?.status === 403 || msgLower.includes('api_key_invalid') || msgLower.includes('permission_denied');

      if (isUnavailable) saw503 = true;
      if (isQuotaOrRateLimit) saw429 = true;
      if (isHardQuotaExhausted) quotaBlockedModels.add(step.model);
      console.warn(`Model ${step.model} step ${idx + 1} gagal atau sibuk (${elapsed}ms):`, err?.message);
      lastError = err;

      if (isAuthOrConfig) {
        break;
      }
    }
  }

  const outErr: any = new Error(cleanAiErrorMessage(lastError, { saw503, saw429 }));
  const lastMsgLower = String(lastError?.message || '').toLowerCase();
  outErr.httpStatus = saw503 ? 503 : saw429 ? 429 : lastMsgLower.includes('timeout') ? 504 : 500;
  throw outErr;
}

export async function handleMaterialGeneration(body: any, apiKey: string) {
  const {
    subject,
    grade,
    topic,
    description,
    selectedMeetingIndex,
    selectedFormats,
    tingkatKesulitan,
    videoDurationMinutes,
    enableLeaderboard,
    customFormatPrompt,
    analysis,
    jumlahLatihanSoal,
    jenisLatihanSoal,
    customVideoUrl,
    includeVideoSupport
  } = body || {};
  if (!subject || !grade || !topic) {
    throw new Error('Missing required fields: subject, grade, topic');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

  const shouldResolveVideo =
    isValidCustomVideoUrl(customVideoUrl) ||
    includeVideoSupport !== false ||
    (Array.isArray(selectedFormats) &&
      (selectedFormats.includes('video_pembelajaran') ||
        selectedFormats.includes('web_pembelajaran')));

  if (Array.isArray(selectedFormats) && selectedFormats.length > 0) {
    const v2Prompt = buildMultiFormatMaterialPrompt({
      subject,
      grade,
      topic,
      description,
      selectedFormats,
      tingkatKesulitan: tingkatKesulitan || 'reguler',
      videoDurationMinutes,
      enableLeaderboard,
      customFormatPrompt,
      analysis,
      selectedMeetingIndex,
      jumlahLatihanSoal,
      jenisLatihanSoal
    });

    const [parsedData, liveVideos] = await Promise.all([
      generateContentWithFallback(ai, v2Prompt, ThinkingLevel.LOW),
      shouldResolveVideo && !isValidCustomVideoUrl(customVideoUrl)
        ? Promise.race([
            searchLiveYoutubeVideos(subject, topic),
            new Promise<LiveYoutubeItem[]>(resolve => setTimeout(() => resolve([]), 3500))
          ])
        : Promise.resolve([])
    ]);

    if (parsedData && typeof parsedData === 'object') {
      parsedData.version = 2;
      parsedData.selectedFormats = selectedFormats;
      if (typeof jumlahLatihanSoal === 'number') {
        parsedData.jumlahLatihanSoal = jumlahLatihanSoal;
      }
      if (jenisLatihanSoal) {
        parsedData.jenisLatihanSoal = jenisLatihanSoal;
      }

      if (isValidCustomVideoUrl(customVideoUrl)) {
        parsedData.videoUrl = customVideoUrl.trim();
        parsedData.videoTitle = parsedData.videoTitle || `Video Pembelajaran: ${topic}`;
        parsedData.videoChannel = 'Video Pilihan Guru';
        if (liveVideos.length > 0) parsedData.suggestedVideos = liveVideos;
      } else if (liveVideos.length > 0) {
        parsedData.videoUrl = liveVideos[0].url;
        parsedData.videoTitle = liveVideos[0].title;
        parsedData.videoChannel = liveVideos[0].channel;
        parsedData.suggestedVideos = liveVideos;
      } else if (
        selectedFormats.includes('video_pembelajaran') ||
        selectedFormats.includes('web_pembelajaran') ||
        includeVideoSupport
      ) {
        const resolved = resolveRelevantYoutubeVideo(subject, topic, parsedData.videoUrl);
        parsedData.videoUrl = resolved.videoUrl;
        if (!parsedData.videoTitle) parsedData.videoTitle = resolved.videoTitle;
        if (!parsedData.videoChannel) parsedData.videoChannel = resolved.videoChannel;
      }
    }
    return parsedData;
  }

  const fullTopic = topic + (description ? ` - Petunjuk Khusus Guru: ${description}` : '');

  const prompt = `Sebagai asisten guru ahli pembelajaran digital interaktif, menyenangkan (joyful, mindful, meaningful), dan gamifikasi edukatif untuk siswa SMA di SMAN 21 Garut:
Mata Pelajaran: ${subject}
Kelas/Tingkat: ${grade}
Capaian Pembelajaran / Topik: "${fullTopic}"

PERSYARATAN INTERAKTIVITAS & GAMIFIKASI:
Hasil bahan ajar HARUS sangat menarik dan mengajak siswa AKTIF, memuat elemen gamifikasi nyata (misi tantangan, XP, badge reward), peta konsep interaktif terstruktur, kuis pemantik, dan media visual.

Kembalikan respon DALAM FORMAT JSON MURNI yang valid dengan struktur persis berikut:
{
  "imageUrl": "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=1200&q=80",
  "videoUrl": "URL video YouTube edukasi yang relevan",
  "mediaType": "both",
  "mindMap": ["Konsep Inti 1", "Konsep Inti 2", "Konsep Inti 3", "Aplikasi Nyata"],
  "funFact": "1 fakta mengejutkan / unik yang memicu rasa penasaran siswa SMA tentang topik ini.",
  "realWorldApplication": "Studi kasus / penerapan seru topik ini di kehidupan sehari-hari.",
  "materials": [
    { "title": "1. Pengantar Konsep & Analogi", "content": "Pembuka materi yang akrab dan mudah dipahami." },
    { "title": "2. Pembahasan Inti & Konsep Kunci", "content": "Penjelasan mendalam dengan poin-poin terstruktur." },
    { "title": "3. Tips Cepat Paham & Rangkuman", "content": "Ringkasan intisari materi." }
  ],
  "interactiveQuestions": [
    { "question": "Pertanyaan kuis 1?", "options": ["Opsi A", "Opsi B", "Opsi C", "Opsi D", "Opsi E"], "answer": "A", "explanation": "Penjelasan singkat." }
  ]
}`;

  const [parsed, liveVideos] = await Promise.all([
    generateContentWithFallback(ai, prompt, ThinkingLevel.LOW),
    Promise.race([
      searchLiveYoutubeVideos(subject, topic),
      new Promise<LiveYoutubeItem[]>(resolve => setTimeout(() => resolve([]), 3500))
    ])
  ]);
  if (parsed && typeof parsed === 'object') {
    if (liveVideos.length > 0) {
      parsed.videoUrl = liveVideos[0].url;
      parsed.videoTitle = liveVideos[0].title;
      parsed.videoChannel = liveVideos[0].channel;
      parsed.suggestedVideos = liveVideos;
    } else {
      const resolved = resolveRelevantYoutubeVideo(subject, topic, parsed.videoUrl);
      parsed.videoUrl = resolved.videoUrl;
      if (!parsed.videoTitle) parsed.videoTitle = resolved.videoTitle;
      if (!parsed.videoChannel) parsed.videoChannel = resolved.videoChannel;
    }
  }
  return parsed;
}

export async function handleAnalyzeModulGeneration(body: any, apiKey: string) {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });
  const prompt = buildAnalyzeModulPrompt(body || {});
  return await generateContentWithFallback(ai, prompt, ThinkingLevel.LOW);
}

export async function handleMaterialAssistantGeneration(body: any, apiKey: string) {
  const {
    actionId,
    customInstruction,
    subject,
    grade,
    topic,
    tingkatKesulitan,
    currentMaterialSummary,
    tujuanPembelajaran
  } = body || {};
  if (!actionId || !subject || !topic) {
    throw new Error('Data konteks materi atau aksi asisten AI tidak lengkap.');
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
  });
  const prompt = buildCreativeAssistantPrompt({
    actionId,
    customInstruction,
    subject,
    grade: grade || 'X',
    topic,
    tingkatKesulitan: tingkatKesulitan || 'reguler',
    currentMaterialSummary: currentMaterialSummary || topic,
    tujuanPembelajaran: Array.isArray(tujuanPembelajaran) ? tujuanPembelajaran : []
  });
  return await generateContentWithFallback(ai, prompt, ThinkingLevel.LOW);
}

export async function handleQuestionsGeneration(body: any, apiKey: string) {
  const { topic, type, count, optionCount, difficultyBreakdown } = body || {};
  const mudahCount = Math.max(0, Number(difficultyBreakdown?.mudah?.count) || 0);
  const sedangCount = Math.max(0, Number(difficultyBreakdown?.sedang?.count) || 0);
  const sukarCount = Math.max(0, Number(difficultyBreakdown?.sukar?.count) || 0);
  const mudahPts = Math.max(1, Number(difficultyBreakdown?.mudah?.points) || 10);
  const sedangPts = Math.max(1, Number(difficultyBreakdown?.sedang?.points) || 20);
  const sukarPts = Math.max(1, Number(difficultyBreakdown?.sukar?.points) || 30);
  const breakdownTotal = mudahCount + sedangCount + sukarCount;
  const effectiveCount = breakdownTotal > 0 ? breakdownTotal : Number(count);

  if (!topic || !type || !effectiveCount) {
    throw new Error('Missing required fields: topic, type, count');
  }

  const numOptions = Math.min(5, Math.max(3, Number(optionCount) || 4));
  const optionLabels = Array.from({ length: numOptions }, (_, i) => String.fromCharCode(65 + i));
  const optionLabelsText = optionLabels.join(', ');
  const sampleOptionsJson = JSON.stringify(optionLabels.map(l => `Teks pilihan ${l}`));

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

  const difficultyRules =
    breakdownTotal > 0
      ? `DISTRIBUSI TINGKAT KESUKARAN & POIN SOAL (WAJIB DIPATUHI TEPAT):
- Soal Tingkat "mudah" (Level Kognitif C1-C2 Mengingat/Memahami): TEPAT ${mudahCount} butir soal, masing-masing bernilai "points": ${mudahPts}
- Soal Tingkat "sedang" (Level Kognitif C3-C4 Mengaplikasi/Menganalisis): TEPAT ${sedangCount} butir soal, masing-masing bernilai "points": ${sedangPts}
- Soal Tingkat "sukar" (Level Kognitif C5-C6 Mengevaluasi/HOTS): TEPAT ${sukarCount} butir soal, masing-masing bernilai "points": ${sukarPts}
Susun berurutan dari Mudah -> Sedang -> Sukar dan pastikan jumlah totalnya TEPAT ${effectiveCount} butir soal.\n`
      : `Sertakan atribut "difficulty" ("mudah" | "sedang" | "sukar") dan "points" (angka poin proporsional) pada setiap butir soal.\n`;

  let prompt = `Sebagai asisten guru SMAN 21 Garut, buatkan paket soal evaluasi/ujian berkualitas tinggi, mendidik, dan jelas tentang materi: "${topic}".\n`;
  prompt += `Jumlah butir soal yang dibuat: Tepat ${effectiveCount} butir soal.\n`;
  prompt += `Jenis soal: ${type === 'pg' ? `Semua Pilihan Ganda (PG) dengan TEPAT ${numOptions} opsi jawaban (${optionLabelsText})` : type === 'essay' ? 'Semua Esai / Uraian Terbuka' : `Kombinasi Campuran (Pilihan Ganda dengan TEPAT ${numOptions} opsi jawaban (${optionLabelsText}) & Esai)`}.\n`;
  prompt += difficultyRules;
  prompt += `PENTING: Untuk setiap soal bertipe "pg", array "options" WAJIB berisi TEPAT ${numOptions} pilihan jawaban (${optionLabelsText}) tanpa awalan huruf di dalam teksnya.\n`;
  prompt += `Berikan respons DALAM FORMAT JSON ARRAY murni dengan struktur tiap item:\n`;
  prompt += `[\n`;
  prompt += `  {\n`;
  prompt += `    "type": "pg",\n`;
  prompt += `    "difficulty": "mudah",\n`;
  prompt += `    "points": ${mudahPts},\n`;
  prompt += `    "question": "Kalimat pertanyaan pilihan ganda yang jelas?",\n`;
  prompt += `    "options": ${sampleOptionsJson},\n`;
  prompt += `    "answer": "A",\n`;
  prompt += `    "explanation": "Penjelasan singkat jawaban yang tepat."\n`;
  prompt += `  },\n`;
  prompt += `  {\n`;
  prompt += `    "type": "essay",\n`;
  prompt += `    "difficulty": "sukar",\n`;
  prompt += `    "points": ${sukarPts},\n`;
  prompt += `    "question": "Kalimat pertanyaan esai pemahaman konsep?",\n`;
  prompt += `    "answerKey": "Kunci jawaban dan poin kriteria penilaian guru."\n`;
  prompt += `  }\n`;
  prompt += `]`;

  const parsed = await generateContentWithFallback(ai, prompt, ThinkingLevel.LOW);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const unwrapped = parsed.questions || parsed.soal || parsed.items || parsed.data;
    if (Array.isArray(unwrapped)) return unwrapped;
  }
  return parsed;
}

export async function handleGradeEssayGeneration(body: any, apiKey: string) {
  const { question, answerKey, studentAnswer } = body || {};

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

  const prompt = `Sebagai guru penilai ahli SMAN 21 Garut, nilai jawaban esai siswa berikut secara objektif dan mendidik.
Pertanyaan: "${question}"
Kunci Jawaban / Kriteria Guru: "${answerKey}"
Jawaban Siswa: "${studentAnswer || '(Tidak menjawab)'}"

Berikan penilaian dalam FORMAT JSON murni berikut:
{
  "score": (nilai angka bulat skala 0-100),
  "feedback": "Umpan balik konstruktif, apresiasi terhadap pemahaman siswa, dan poin mana yang perlu disempurnakan."
}`;

  return await generateContentWithFallback(ai, prompt);
}

export async function handleModulGeneration(body: any, apiKey: string) {
  const {
    subject,
    cp,
    grade,
    metode,
    pertemuanMetode,
    pertemuanCount,
    alokasiWaktu,
    tanggalCetak,
    namaGuru,
    nipGuru,
    namaSekolah,
    npsn,
    alamatSekolah,
    tahunPelajaran,
    semester,
    namaKepsek,
    nipKepsek
  } = body || {};

  if (!subject || !cp) {
    throw new Error('Mata pelajaran dan Capaian Pembelajaran wajib diisi.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

  const prompt = buildModulAjarPrompt({
    subject,
    cp,
    grade,
    metode,
    pertemuanMetode,
    pertemuanCount,
    alokasiWaktu,
    tanggalCetak,
    namaGuru,
    nipGuru,
    namaSekolah,
    npsn,
    alamatSekolah,
    tahunPelajaran,
    semester,
    namaKepsek,
    nipKepsek,
    customTujuanPembelajaran: body?.customTujuanPembelajaran
  });
  return await generateContentWithFallback(ai, prompt, ThinkingLevel.LOW);
}

export async function handleCpSearchGeneration(body: any, apiKey: string) {
  const { subject, fase, keyword, jenjang } = body || {};
  if (!subject) {
    throw new Error('Mata pelajaran wajib diisi.');
  }

  const targetJenjang = jenjang || 'SMA / MA (Sekolah Menengah Atas)';
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });

  const prompt = `Anda adalah pakar kurikulum nasional Kementerian Pendidikan Dasar dan Menengah RI yang menguasai naskah regulasi resmi terbaru:
"Keputusan Kepala Badan Standar, Kurikulum, dan Asesmen Pendidikan (BSKAP) Kementerian Pendidikan Dasar dan Menengah Nomor 046/H/KR/2025 tentang Capaian Pembelajaran pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah pada Kurikulum Merdeka".
Dokumen rujukan tersimpan pada: https://vtjtunvkoicwdugnifxi.supabase.co/storage/v1/object/public/cp-documents/KepKaBSKAP-046_2025-ttg-CP.pdf.

Tugas Anda:
Lakukan penelusuran dan ekstraksi Capaian Pembelajaran (CP) otentik, presisi, dan mutlak sesuai naskah regulasi BSKAP 046/H/KR/2025:
- Jenjang Sekolah: ${targetJenjang}
- Mata Pelajaran: ${subject}
- Fase yang Dicari: ${fase || 'Sesuai jenjang'}
- Kata Kunci / Fokus Topik: ${keyword || 'Capaian Pembelajaran'}

Berikan output WAJIB HANYA berupa JSON valid dengan format persis:
{
  "mataPelajaran": "${subject}",
  "jenjang": "${targetJenjang}",
  "fase": "${fase || 'Fase Terkait'}",
  "dasarHukum": "Keputusan Kepala BSKAP No. 046/H/KR/2025",
  "dokumenRujukanUrl": "https://vtjtunvkoicwdugnifxi.supabase.co/storage/v1/object/public/cp-documents/KepKaBSKAP-046_2025-ttg-CP.pdf",
  "capaianFaseUmum": "Teks resmi Capaian Pembelajaran umum pada akhir fase yang dicari sesuai naskah KepKa BSKAP 046/2025...",
  "rasionalSingkat": "Rasional dan tujuan ringkas mata pelajaran ini...",
  "elemen": [
    {
      "namaElemen": "Nama Elemen Resmi (sesuai naskah BSKAP 046/2025)",
      "deskripsiCp": "Teks deskripsi capaian pembelajaran elemen ini...",
      "materiPokok": ["Topik / Ruang Lingkup 1", "Topik / Ruang Lingkup 2"]
    }
  ],
  "capaianPerFase": [
    {
      "fase": "Nama Fase (misal: Fase E atau Fase D atau Fase A/B/C)",
      "kelas": "Tingkat Kelas",
      "judul": "Capaian Pembelajaran ${subject} Fase ...",
      "teksCp": "Teks lengkap dan otentik Capaian Pembelajaran pada akhir fase ini sesuai naskah resmi BSKAP 046/2025...",
      "fokusKompetensi": "Ringkasan ruang lingkup kompetensi utama fase ini (1-2 kalimat padat)."
    }
  ]
}
Pastikan array 'elemen' dan 'capaianPerFase' selalu terisi data array valid.`;

  let parsedData: any = null;
  try {
    parsedData = await generateContentWithFallback(ai, prompt);
  } catch (aiErr: any) {
    console.warn('AI search CP mengalami gangguan/503 di serverless, beralih ke data kurikulum BSKAP 046/2025:', aiErr?.message);
    return getCuratedCpDataset(subject, fase, targetJenjang, keyword);
  }

  return {
    mataPelajaran: parsedData?.mataPelajaran || subject,
    jenjang: parsedData?.jenjang || targetJenjang,
    fase: parsedData?.fase || fase || 'Fase Terkait',
    dasarHukum: parsedData?.dasarHukum || 'Keputusan Kepala BSKAP No. 046/H/KR/2025',
    dokumenRujukanUrl: parsedData?.dokumenRujukanUrl || 'https://vtjtunvkoicwdugnifxi.supabase.co/storage/v1/object/public/cp-documents/KepKaBSKAP-046_2025-ttg-CP.pdf',
    capaianFaseUmum: parsedData?.capaianFaseUmum || parsedData?.capaianPerFase?.[0]?.teksCp || '',
    rasionalSingkat: parsedData?.rasionalSingkat || '',
    elemen: Array.isArray(parsedData?.elemen) && parsedData.elemen.length > 0
      ? parsedData.elemen
      : getCuratedCpDataset(subject, fase, targetJenjang, keyword).elemen,
    capaianPerFase: Array.isArray(parsedData?.capaianPerFase) && parsedData.capaianPerFase.length > 0
      ? parsedData.capaianPerFase
      : getCuratedCpDataset(subject, fase, targetJenjang, keyword).capaianPerFase,
  };
}
