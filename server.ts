import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { getCuratedCpDataset } from './src/lib/cpDatabase';
import { resolveRelevantYoutubeVideo } from './src/lib/youtubeLibrary';
import {
  buildAnalyzeModulPrompt,
  buildMultiFormatMaterialPrompt,
  buildCreativeAssistantPrompt
} from './src/lib/bahanAjarPrompts';
import { buildModulAjarPrompt } from './src/lib/modulAjarPrompt';

interface LiveYoutubeItem {
  id: string;
  url: string;
  title: string;
  channel: string;
  duration: string;
  thumbnail: string;
}

async function searchLiveYoutubeVideos(subject: string, topic: string): Promise<LiveYoutubeItem[]> {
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

      if (found.length > 0) {
        return found;
      }
    } catch (err: any) {
      console.warn('[YouTube Search] Gagal query:', q, err?.message);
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

function parseJsonSafely(text: string) {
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

// Clean AI error message helper so users never see raw JSON or unhelpful 503 errors
function cleanAiErrorMessage(err: any, flags?: { saw503?: boolean; saw429?: boolean }): string {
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

// Helper to race a promise against a timeout so slow model calls fail over promptly
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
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

function getServerGeminiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY;
}

function attachAiStatus(message: string, status: number, summary?: string) {
  const err: any = new Error(message);
  err.httpStatus = status;
  if (summary) err.attemptSummary = summary;
  return err;
}

// Resilient Gemini Generation with Alternating Round-Robin & Exponential Backoff
async function generateContentWithFallback(
  ai: GoogleGenAI,
  prompt: string,
  preferredThinking: ThinkingLevel = ThinkingLevel.LOW
) {
  const startedAll = Date.now();
  const totalBudgetMs = 64000;
  const schedule: Array<{ model: string; thinking?: ThinkingLevel; timeoutMs: number; delayBeforeMs: number }> = [
    { model: 'gemini-4-hydrogen', thinking: preferredThinking, timeoutMs: 32000, delayBeforeMs: 0 },
    { model: 'gemini-3.1-flash-lite', thinking: undefined, timeoutMs: 28000, delayBeforeMs: 1100 },
    { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, timeoutMs: 28000, delayBeforeMs: 2800 },
    { model: 'gemini-3.1-flash-lite', thinking: undefined, timeoutMs: 28000, delayBeforeMs: 2200 },
    { model: 'gemini-3.1-flash-lite', thinking: undefined, timeoutMs: 26000, delayBeforeMs: 4200 }
  ];

  let lastError: any = null;
  let saw503 = false;
  let saw429 = false;
  const quotaBlockedModels = new Set<string>();
  const summaryParts: string[] = [];

  for (let idx = 0; idx < schedule.length; idx++) {
    const step = schedule[idx];
    if (quotaBlockedModels.has(step.model)) {
      summaryParts.push(`${step.model}#${idx + 1}:skipped(429-quota)`);
      continue;
    }

    const remainingBeforeWait = totalBudgetMs - (Date.now() - startedAll);
    if (remainingBeforeWait < 6000) break;

    if (step.delayBeforeMs > 0) {
      const jitter = Math.floor(Math.random() * 500);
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
      console.log(
        `[Gemini] Step ${idx + 1}/${schedule.length}: ${step.model} (thinking=${step.thinking || 'default'})...`
      );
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
      console.log(`[Gemini] ${step.model} responded in ${Date.now() - startedAt}ms (${text?.length || 0} chars)`);
      if (text) {
        return parseJsonSafely(text);
      }
      throw new Error('Model mengembalikan respons kosong.');
    } catch (err: any) {
      const elapsed = Date.now() - startedAt;
      const rawMsg = String(err?.message || '');
      const msgLower = rawMsg.toLowerCase();
      const isUnavailable = err?.status === 503 || msgLower.includes('503') || msgLower.includes('unavailable') || msgLower.includes('high demand');
      const isQuotaOrRateLimit = err?.status === 429 || msgLower.includes('429') || msgLower.includes('quota') || msgLower.includes('resource_exhausted');
      const isHardQuotaExhausted = isQuotaOrRateLimit && (msgLower.includes('exceeded your current quota') || msgLower.includes('plan and billing'));
      const isAuthOrConfig = err?.status === 400 || err?.status === 401 || err?.status === 403 || msgLower.includes('api_key_invalid') || msgLower.includes('permission_denied');

      if (isUnavailable) saw503 = true;
      if (isQuotaOrRateLimit) saw429 = true;
      if (isHardQuotaExhausted) quotaBlockedModels.add(step.model);

      const statusLabel = err?.status || (msgLower.includes('timeout') ? 'timeout' : isUnavailable ? '503' : isQuotaOrRateLimit ? '429' : 'err');
      const shortRaw = rawMsg.replace(/\s+/g, ' ').slice(0, 90);
      summaryParts.push(`${step.model}(${step.thinking || 'std'})#${idx + 1}:${statusLabel}:${elapsed}ms[${shortRaw}]`);
      console.warn(`[Gemini] ${step.model} step ${idx + 1} gagal (${elapsed}ms):`, rawMsg);
      lastError = err;

      if (isAuthOrConfig) {
        break;
      }
    }
  }

  const lastMsgLower = String(lastError?.message || '').toLowerCase();
  const status = saw503 ? 503 : saw429 ? 429 : lastMsgLower.includes('timeout') ? 504 : 500;
  throw attachAiStatus(cleanAiErrorMessage(lastError, { saw503, saw429 }), status, summaryParts.join('; '));
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // CORS and preflight headers
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  app.use(express.json({ limit: '20mb' }));

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Endpoint & startup hook to automatically sync any table column additions to Supabase
  app.all('/api/sync-schema', async (_req, res) => {
    try {
      const { syncSupabaseSchema } = await import('./update_schema.js');
      const result = await syncSupabaseSchema();
      res.json(result);
    } catch (err: any) {
      res.status(200).json({ success: false, error: err?.message || 'Schema sync skipped' });
    }
  });

  // Trigger non-blocking schema sync on server boot
  import('./update_schema.js')
    .then(m => m.syncSupabaseSchema?.())
    .catch(() => {});

  // Handler for Material Generation
  const handleMaterialGen = async (req: express.Request, res: express.Response) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return res.json({ status: 'ready', endpoint: req.path });
    }
    if (req.method !== 'POST') {
      return res.status(200).json({ status: 'ready', endpoint: req.path });
    }
    try {
      const apiKey = getServerGeminiKey();
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is missing.' });
      }

      const {
        subject,
        grade,
        topic,
        description,
        pertemuanList,
        pertemuanCount,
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
      } = req.body || {};
      if (!subject || !grade || !topic) {
        return res.status(400).json({ error: 'Missing required fields: subject, grade, topic' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      // Resolve topic-specific YouTube videos in parallel if needed
      const shouldResolveVideo =
        isValidCustomVideoUrl(customVideoUrl) ||
        includeVideoSupport !== false ||
        (Array.isArray(selectedFormats) &&
          (selectedFormats.includes('video_pembelajaran') ||
            selectedFormats.includes('web_pembelajaran')));

      // V2 Flexible Multi-Format Flow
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
        return res.json(parsedData);
      }

      const effectiveMeetings = Array.isArray(pertemuanList) && pertemuanList.length > 0 ? pertemuanList : [];
      const hasMultipleMeetings = effectiveMeetings.length > 0 && selectedMeetingIndex === 'ALL';
      const fullTopic = topic + (description ? ` - Petunjuk Khusus Guru: ${description}` : '');

      let prompt = `Sebagai asisten guru ahli pembelajaran digital interaktif, menyenangkan (joyful, mindful, meaningful), dan gamifikasi edukatif untuk siswa SMA di SMAN 21 Garut:
Mata Pelajaran: ${subject}
Jenjang / Tingkat: SMA Kelas ${grade}
Capaian Pembelajaran / Topik: "${fullTopic}"
`;

      const formatIntiForPrompt = (kegiatan: any): string => {
        if (!kegiatan) return 'Sintaks Pembelajaran';
        if (typeof kegiatan === 'string') return kegiatan.slice(0, 120);
        if (typeof kegiatan === 'object') {
          if (Array.isArray(kegiatan.sintaks) && kegiatan.sintaks.length > 0) {
            return kegiatan.sintaks
              .map((s: any) => `${s.tahap || 'Tahap'}: ${s.aktivitasSiswa || s.aktivitasGuru || ''}`)
              .filter(Boolean)
              .join('; ')
              .slice(0, 140);
          }
          if (kegiatan.deskripsi) return String(kegiatan.deskripsi).slice(0, 120);
        }
        return 'Sintaks Pembelajaran Terstruktur';
      };

      if (hasMultipleMeetings) {
        prompt += `\nPERHATIAN KHUSUS - JUMLAH PERTEMUAN MODUL AJAR:
Bahan Ajar ini mengacu langsung pada Modul Ajar yang memiliki TEPAT ${effectiveMeetings.length} PERTEMUAN:
${effectiveMeetings.map((m: any, idx: number) => `* Pertemuan ${idx + 1}: ${m.nama || `Pertemuan ${idx + 1}`} (Kegiatan: ${formatIntiForPrompt(m.kegiatanInti)})`).join('\n')}
Anda WAJIB menstrukturkan bahan ajar ke dalam array "pertemuanMateri" dengan TEPAT ${effectiveMeetings.length} item sesuai rincian pertemuan modul di atas!
`;
      } else if (selectedMeetingIndex !== undefined && selectedMeetingIndex !== 'ALL' && effectiveMeetings.length > 0) {
        const mIdx = parseInt(selectedMeetingIndex, 10);
        const specificMeet = effectiveMeetings[mIdx] || effectiveMeetings[0];
        prompt += `\nPERHATIAN KHUSUS - BAHAN AJAR KHUSUS PERTEMUAN KE-${mIdx + 1}:
Bahan Ajar ini difokuskan mendalam secara spesifik HANYA untuk Pertemuan ${mIdx + 1}: "${specificMeet.nama || `Pertemuan ${mIdx + 1}`}".
Rincian Alur Pertemuan:
- Model/Metode Pembelajaran: ${specificMeet.metode || 'Sintaks Pembelajaran Aktif'}
- Alokasi Waktu: ${specificMeet.alokasiWaktu || '2 x 45 Menit'}
- Fokus Sintaks / Kegiatan: ${formatIntiForPrompt(specificMeet.kegiatanInti)}
WAJIB: Sajikan materi pembelajaran yang fokus, tuntas, dan mendalam untuk sesi Pertemuan ${mIdx + 1} ini. 
Sertakan juga array "pertemuanMateri" dengan 1 item yang merepresentasikan Pertemuan ${mIdx + 1} ini secara komprehensif!
`;
      }

      prompt += `
PERSYARATAN INTERAKTIVITAS & GAMIFIKASI:
Hasil bahan ajar HARUS sangat menarik dan mengajak siswa AKTIF, BUKAN teks pasif yang membosankan!
Sertakan elemen gamifikasi nyata:
1. Misi Tantangan Siswa (Student Quest / Challenge) dengan poin XP Reward dan Badge Penghargaan per sesi.
2. Skenario Dilema Interaktif / Teka-Teki Pemantik diskusi aktif kelompok.
3. Media visual (Gambar Unsplash dan/atau Video Pembelajaran YouTube edukatif).
4. Kuis interaktif pancingan dengan umpan balik instan.

Kembalikan respons DALAM FORMAT JSON MURNI yang valid dengan struktur persis berikut:
{
  "imageUrl": "URL foto Unsplash berkualitas tinggi dan relevan topik",
  "videoUrl": "URL video pembelajaran YouTube edukatif yang relevan",
  "mediaType": "both",
  "mindMap": [
    "Konsep Inti 1",
    "Konsep Inti 2",
    "Konsep Inti 3",
    "Aplikasi Nyata"
  ],
  "petaKonsep": {
    "topikUtama": "Nama Topik Sentral",
    "ringkasan": "Intisari keterkaitan konsep dalam 1-2 kalimat pemantik",
    "cabang": [
      {
        "id": "cabang-1",
        "nama": "1. Konsep Dasar & Pondasi",
        "deskripsi": "Prinsip utama yang wajib dipahami siswa",
        "kataKunci": ["Poin A", "Poin B", "Poin C"],
        "warna": "blue"
      },
      {
        "id": "cabang-2",
        "nama": "2. Mekanisme & Contoh Nyata",
        "deskripsi": "Bagaimana konsep ini bekerja di kehidupan nyata",
        "kataKunci": ["Poin D", "Poin E"],
        "warna": "emerald"
      },
      {
        "id": "cabang-3",
        "nama": "3. Analisis Kritis & Solusi Masa Depan",
        "deskripsi": "Penerapan praktis, inovasi, dan tantangan yang harus dipecahkan siswa",
        "kataKunci": ["Poin F", "Poin G"],
        "warna": "purple"
      }
    ]
  },
  "gamifikasi": {
    "judulMisi": "Nama Misi Petualangan Siswa (contoh: 'Misi Detektif: Menguak Rahasia ...')",
    "skenario": "Latar belakang narasi misi yang seru untuk memicu antusiasme siswa SMA",
    "totalXp": 150,
    "badgeReward": {
      "nama": "Gelar Master Penjelajah",
      "icon": "🏆",
      "deskripsi": "Diberikan kepada siswa yang berhasil menuntaskan seluruh tantangan eksplorasi aktif"
    },
    "tantanganAktif": [
      {
        "level": 1,
        "judul": "Tantangan 1: Observasi Detektif",
        "instruksi": "Petunjuk aktivitas aktif mandiri/kelompok",
        "tekaTeki": "Teka-teki atau fenomena awal pemantik rasa ingin tahu",
        "aksiSiswa": "Aksi aktif yang harus dikerjakan siswa",
        "xp": 50
      },
      {
        "level": 2,
        "judul": "Tantangan 2: Uji Eksperimen & Logika",
        "instruksi": "Petunjuk eksplorasi konsep",
        "tekaTeki": "Kasus pemecahan masalah atau analogi kritis",
        "aksiSiswa": "Aksi kolaborasi aktif siswa",
        "xp": 50
      },
      {
        "level": 3,
        "judul": "Tantangan 3: Kreasi Solusi Cerdas",
        "instruksi": "Petunjuk aksi penutup",
        "tekaTeki": "Tantangan akhir untuk merumuskan ide kreatif",
        "aksiSiswa": "Presentasi kilat atau perumusan solusi tim",
        "xp": 50
      }
    ],
    "skenarioDebatKelas": "Pertanyaan dilematis atau mosi debat seru untuk memicu diskusi vokal dan aktif seluruh siswa di kelas"
  },
  "funFact": "1 fakta unik, mengejutkan, atau 'tahukah kamu' yang memicu rasa penasaran siswa SMA.",
  "realWorldApplication": "Studi kasus / penerapan seru topik ini di kehidupan nyata atau masa depan.",
  "pertemuanMateri": [
    {
      "pertemuanKe": 1,
      "judulPertemuan": "Judul Sesi Pertemuan 1",
      "tujuanSingkat": "Tujuan pemahaman siswa pada sesi ini",
      "materiInti": "Penjelasan konsep secara akrab, analogi seru, dan poin penting yang mudah dipahami.",
      "gamifikasi": {
        "misiSiswa": "Nama misi siswa (misal: 'Misi Detektif: Ungkap Misteri ...')",
        "instruksiMisi": "Instruksi aktivitas aktif yang harus dilakukan siswa bersama teman kelompoknya.",
        "tantanganAktif": "Teka-teki atau kasus mini yang harus dipecahkan siswa.",
        "xpReward": 50,
        "badgeName": "Pakar Sains Pemula",
        "badgeIcon": "🎯"
      },
      "skenarioDiskusi": "Pertanyaan dilematis atau skenario memantik perdebatan seru di kelas."
    }
  ],
  "materials": [
    {
      "title": "1. Pengantar Konsep & Cerita / Analogi Seru",
      "content": "Jelaskan pembuka materi dengan bahasa akrab siswa SMA, gunakan analogi kehidupan sehari-hari."
    },
    {
      "title": "2. Pembahasan Inti & Konsep Kunci",
      "content": "Penjelasan mendalam, lengkap dengan poin-poin terstruktur, definisi, dan contoh konkret."
    },
    {
      "title": "3. Tips Cepat Paham & Rangkuman",
      "content": "Cara mudah mengingat / mnemonik / ringkasan intisari materi."
    }
  ],
  "interactiveQuestions": [
    {
      "question": "Pertanyaan kuis pemantik 1?",
      "options": ["Opsi A", "Opsi B", "Opsi C", "Opsi D", "Opsi E"],
      "answer": "A",
      "explanation": "Penjelasan ringkas jawaban yang tepat."
    },
    {
      "question": "Pertanyaan kuis pemantik 2?",
      "options": ["Opsi A", "Opsi B", "Opsi C", "Opsi D", "Opsi E"],
      "answer": "B",
      "explanation": "Penjelasan ringkas jawaban yang tepat."
    }
  ]
}`;

      const [parsedData, liveVideos] = await Promise.all([
        generateContentWithFallback(ai, prompt, ThinkingLevel.LOW),
        Promise.race([
          searchLiveYoutubeVideos(subject, topic),
          new Promise<LiveYoutubeItem[]>(resolve => setTimeout(() => resolve([]), 3500))
        ])
      ]);
      if (parsedData && typeof parsedData === 'object') {
        if (liveVideos.length > 0) {
          parsedData.videoUrl = liveVideos[0].url;
          parsedData.videoTitle = liveVideos[0].title;
          parsedData.videoChannel = liveVideos[0].channel;
          parsedData.suggestedVideos = liveVideos;
        } else {
          const resolved = resolveRelevantYoutubeVideo(subject, topic, parsedData.videoUrl);
          parsedData.videoUrl = resolved.videoUrl;
          if (!parsedData.videoTitle) parsedData.videoTitle = resolved.videoTitle;
          if (!parsedData.videoChannel) parsedData.videoChannel = resolved.videoChannel;
        }
        if (!parsedData.mediaType) parsedData.mediaType = 'both';
      }
      res.json(parsedData);
    } catch (error: any) {
      console.error('Error generating material:', error);
      if (error?.attemptSummary) {
        res.setHeader('X-AI-Attempt-Summary', String(error.attemptSummary).slice(0, 600));
      }
      const status = typeof error?.httpStatus === 'number' ? error.httpStatus : 500;
      res.status(status).json({ error: cleanAiErrorMessage(error) });
    }
  };

  app.all('/api/generate-material', handleMaterialGen);
  app.all('/api/ai/material', handleMaterialGen);
  app.all('/api/material', handleMaterialGen);

  // Live YouTube Educational Search Endpoint matching subject & material topic
  app.all('/api/search-youtube', async (req: express.Request, res: express.Response) => {
    try {
      const subject = String(req.query.subject || '');
      const topic = String(req.query.topic || req.query.q || '');
      if (!topic && !subject) {
        return res.status(400).json({ error: 'Parameter topic atau subject diperlukan', videos: [] });
      }
      const liveVideos = await searchLiveYoutubeVideos(subject, topic);
      if (liveVideos.length > 0) {
        return res.json({ videos: liveVideos, source: 'youtube-live' });
      }
      const fallback = resolveRelevantYoutubeVideo(subject, topic);
      return res.json({
        videos: [
          {
            id: '',
            url: fallback.videoUrl,
            title: fallback.videoTitle,
            channel: fallback.videoChannel,
            duration: '',
            thumbnail: ''
          },
          ...fallback.alternativeVideos.map(v => ({
            id: v.id,
            url: v.url,
            title: v.title,
            channel: v.channel,
            duration: '',
            thumbnail: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`
          }))
        ],
        source: 'curated-fallback'
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal mencari video YouTube', videos: [] });
    }
  });

  // Handler for Analyzing Modul Ajar faithfully without fabricating objectives
  const handleAnalyzeModul = async (req: express.Request, res: express.Response) => {
    if (req.method !== 'POST') {
      return res.json({ status: 'ready', endpoint: req.path });
    }
    try {
      const apiKey = getServerGeminiKey();
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is missing.' });
      }
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });
      const prompt = buildAnalyzeModulPrompt(req.body || {});
      const analysis = await generateContentWithFallback(ai, prompt);
      res.json(analysis);
    } catch (error: any) {
      console.error('Error analyzing modul ajar:', error);
      if (error?.attemptSummary) {
        res.setHeader('X-AI-Attempt-Summary', String(error.attemptSummary).slice(0, 600));
      }
      const status = typeof error?.httpStatus === 'number' ? error.httpStatus : 500;
      res.status(status).json({ error: cleanAiErrorMessage(error) });
    }
  };
  app.all('/api/analyze-modul', handleAnalyzeModul);

  // Handler for AI Creative Assistant on Teaching Materials
  const handleMaterialAssistant = async (req: express.Request, res: express.Response) => {
    if (req.method !== 'POST') {
      return res.json({ status: 'ready', endpoint: req.path });
    }
    try {
      const apiKey = getServerGeminiKey();
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is missing.' });
      }
      const { actionId, customInstruction, subject, grade, topic, tingkatKesulitan, currentMaterialSummary, tujuanPembelajaran } = req.body || {};
      if (!actionId || !subject || !topic) {
        return res.status(400).json({ error: 'Data konteks materi atau aksi asisten AI tidak lengkap.' });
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
      const assistantResult = await generateContentWithFallback(ai, prompt);
      res.json(assistantResult);
    } catch (error: any) {
      console.error('Error in material creative assistant:', error);
      if (error?.attemptSummary) {
        res.setHeader('X-AI-Attempt-Summary', String(error.attemptSummary).slice(0, 600));
      }
      const status = typeof error?.httpStatus === 'number' ? error.httpStatus : 500;
      res.status(status).json({ error: cleanAiErrorMessage(error) });
    }
  };
  app.all('/api/material-assistant', handleMaterialAssistant);

  // Handler for Question Generation
  const handleQuestionsGen = async (req: express.Request, res: express.Response) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return res.json({ status: 'ready', endpoint: req.path });
    }
    if (req.method !== 'POST') {
      return res.status(200).json({ status: 'ready', endpoint: req.path });
    }
    try {
      const apiKey = getServerGeminiKey();
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is missing.' });
      }

      const { topic, type, count, optionCount, difficultyBreakdown } = req.body || {};
      const mudahCount = Math.max(0, Number(difficultyBreakdown?.mudah?.count) || 0);
      const sedangCount = Math.max(0, Number(difficultyBreakdown?.sedang?.count) || 0);
      const sukarCount = Math.max(0, Number(difficultyBreakdown?.sukar?.count) || 0);
      const mudahPts = Math.max(1, Number(difficultyBreakdown?.mudah?.points) || 10);
      const sedangPts = Math.max(1, Number(difficultyBreakdown?.sedang?.points) || 20);
      const sukarPts = Math.max(1, Number(difficultyBreakdown?.sukar?.points) || 30);
      const breakdownTotal = mudahCount + sedangCount + sukarCount;
      const effectiveCount = breakdownTotal > 0 ? breakdownTotal : Number(count);

      if (!topic || !type || !effectiveCount) {
        return res.status(400).json({ error: 'Missing required fields: topic, type, count' });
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
          : `Sertakan atribut "difficulty" ("mudah" | "sedang" | "sukar") dan "points" (angka poin proporsional, misal 10/20/30) pada setiap butir soal.\n`;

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

      const parsedData = await generateContentWithFallback(ai, prompt, ThinkingLevel.LOW);
      if (Array.isArray(parsedData)) {
        return res.json(parsedData);
      }
      if (parsedData && typeof parsedData === 'object') {
        const unwrapped = parsedData.questions || parsedData.soal || parsedData.items || parsedData.data;
        if (Array.isArray(unwrapped)) {
          return res.json(unwrapped);
        }
      }
      res.json(parsedData);
    } catch (error: any) {
      console.error('Error generating questions:', error);
      if (error?.attemptSummary) {
        res.setHeader('X-AI-Attempt-Summary', String(error.attemptSummary).slice(0, 600));
      }
      const status = typeof error?.httpStatus === 'number' ? error.httpStatus : 500;
      res.status(status).json({ error: cleanAiErrorMessage(error) });
    }
  };

  app.all('/api/generate-questions', handleQuestionsGen);
  app.all('/api/ai/questions', handleQuestionsGen);
  app.all('/api/questions', handleQuestionsGen);

  // Handler for Essay Grading
  const handleGradeEssay = async (req: express.Request, res: express.Response) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return res.json({ status: 'ready', endpoint: req.path });
    }
    if (req.method !== 'POST') {
      return res.status(200).json({ status: 'ready', endpoint: req.path });
    }
    try {
      const apiKey = getServerGeminiKey();
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is missing.' });
      }

      const { question, answerKey, studentAnswer } = req.body || {};
      
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });
      
      const prompt = `Sebagai guru SMAN 21 Garut yang bijak dan teliti, tolong koreksi jawaban esai siswa berikut.
Pertanyaan: ${question}
Kunci Jawaban yang Diharapkan: ${answerKey}
Jawaban Siswa: ${studentAnswer}

Berikan penilaian dalam format JSON dengan struktur:
{
  "score": <angka_0_sampai_100_untuk_soal_ini>,
  "feedback": "<komentar_pendek_memotivasi_mengapa_nilainya_demikian>"
}`;

      const parsedData = await generateContentWithFallback(ai, prompt);
      res.json(parsedData);
    } catch (error: any) {
      console.error('Error grading essay:', error);
      if (error?.attemptSummary) {
        res.setHeader('X-AI-Attempt-Summary', String(error.attemptSummary).slice(0, 600));
      }
      const status = typeof error?.httpStatus === 'number' ? error.httpStatus : 500;
      res.status(status).json({ error: cleanAiErrorMessage(error) });
    }
  };

  app.all('/api/grade-essay', handleGradeEssay);
  app.all('/api/ai/grade-essay', handleGradeEssay);
  app.all('/api/grade', handleGradeEssay);

  // Handler for Modul Ajar Pembelajaran Mendalam Generation
  const handleModulGen = async (req: express.Request, res: express.Response) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return res.json({ status: 'ready', endpoint: req.path });
    }
    if (req.method !== 'POST') {
      return res.status(200).json({ status: 'ready', endpoint: req.path });
    }
    try {
      const apiKey = getServerGeminiKey();
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is missing.' });
      }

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
        nipKepsek,
        customTujuanPembelajaran
      } = req.body;

      if (!subject || !cp) {
        return res.status(400).json({ error: 'Mata pelajaran dan Capaian Pembelajaran wajib diisi.' });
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
        customTujuanPembelajaran
      });

      const parsedData = await generateContentWithFallback(ai, prompt, ThinkingLevel.LOW);
      res.json(parsedData);
    } catch (error: any) {
      console.error('Error generating modul ajar:', error);
      if (error?.attemptSummary) {
        res.setHeader('X-AI-Attempt-Summary', String(error.attemptSummary).slice(0, 600));
      }
      const status = typeof error?.httpStatus === 'number' ? error.httpStatus : 500;
      res.status(status).json({ error: cleanAiErrorMessage(error) });
    }
  };

  // Handler for Capaian Pembelajaran Search (Referencing KepKa BSKAP 046/2025 - Jenjang SMA)
  const handleCpSearch = async (req: express.Request, res: express.Response) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return res.json({ status: 'ready', endpoint: req.path });
    }
    if (req.method !== 'POST') {
      return res.status(200).json({ status: 'ready', endpoint: req.path });
    }

    try {
      const { subject, fase, keyword, jenjang } = req.body || {};
      if (!subject) {
        return res.status(400).json({ error: 'Mata pelajaran wajib diisi.' });
      }

      const targetJenjang = jenjang || 'SMA / MA (Sekolah Menengah Atas)';
      const apiKey = getServerGeminiKey();

      if (!apiKey) {
        console.warn('GEMINI_API_KEY belum dikonfigurasi, mengembalikan data kurikulum resmi BSKAP 046/2025.');
        const fallback = getCuratedCpDataset(subject, fase, targetJenjang, keyword);
        return res.json(fallback);
      }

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
        console.warn('AI search CP mengalami gangguan/503, mengaktifkan data resmi terverifikasi BSKAP 046/2025:', aiErr?.message);
        const fallback = getCuratedCpDataset(subject, fase, targetJenjang, keyword);
        return res.json(fallback);
      }

      const safeData = {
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
      res.json(safeData);
    } catch (error: any) {
      console.warn('Error in CP handler, delivering curated fallback:', error?.message);
      const subject = req.body?.subject || 'Informatika';
      const fallback = getCuratedCpDataset(subject, req.body?.fase, req.body?.jenjang, req.body?.keyword);
      res.json(fallback);
    }
  };

  app.all('/api/generate-modul', handleModulGen);
  app.all('/api/ai/modul', handleModulGen);
  app.all('/api/modul', handleModulGen);

  app.all('/api/cp/search', handleCpSearch);
  app.all('/api/search-cp', handleCpSearch);

  // Fallback for any unhandled /api/* request to prevent Vite static handler 405
  app.all('/api/*', (req, res) => {
    res.status(404).json({ error: `API route ${req.path} tidak ditemukan.` });
  });

  // Ensure any Express/middleware error on /api/* returns JSON rather than HTML 500
  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Middleware Error]', err);
    const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
    res.status(status).json({ error: cleanAiErrorMessage(err) });
  });


  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
