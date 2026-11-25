import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { buildMultiFormatMaterialPrompt } from './src/lib/bahanAjarPrompts';
import { buildModulAjarPrompt } from './src/lib/modulAjarPrompt';

function parseJsonSafely(text: string) {
  if (!text) throw new Error('Respon AI kosong');
  let cleaned = text.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```.*$/s, '').trim();
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');

    if (firstBrace !== -1 && lastBrace > firstBrace && (firstBracket === -1 || firstBrace < firstBracket)) {
      const candidate = cleaned.slice(firstBrace, lastBrace + 1);
      return JSON.parse(candidate);
    } else if (firstBracket !== -1 && lastBracket > firstBracket) {
      const candidate = cleaned.slice(firstBracket, lastBracket + 1);
      return JSON.parse(candidate);
    }
    throw new Error('Gagal mengurai respon AI ke format JSON.');
  }
}

function apiDevPlugin(geminiApiKey: string): Plugin {
  const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timeout (${Math.round(ms / 1000)}s) pada ${label}`)), ms);
      })
    ]).finally(() => clearTimeout(timer));
  };

  const executeWithFallback = async (
    ai: GoogleGenAI,
    prompt: string,
    thinkingLevel: ThinkingLevel = ThinkingLevel.LOW
  ) => {
    const startedAll = Date.now();
    const totalBudgetMs = 60000;
    const schedule: Array<{ model: string; thinking?: ThinkingLevel; timeoutMs: number; delayBeforeMs: number }> = [
      { model: 'gemini-4-hydrogen', thinking: thinkingLevel, timeoutMs: 32000, delayBeforeMs: 0 },
      { model: 'gemini-3.1-flash-lite', thinking: undefined, timeoutMs: 28000, delayBeforeMs: 1100 },
      { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, timeoutMs: 28000, delayBeforeMs: 2600 },
      { model: 'gemini-3.1-flash-lite', thinking: undefined, timeoutMs: 26000, delayBeforeMs: 2200 }
    ];
    let lastErr: any = null;
    const quotaBlocked = new Set<string>();
    for (let idx = 0; idx < schedule.length; idx++) {
      const step = schedule[idx];
      if (quotaBlocked.has(step.model)) continue;
      const remaining = totalBudgetMs - (Date.now() - startedAll);
      if (remaining < 6000) break;
      if (step.delayBeforeMs > 0) {
        const waitMs = Math.min(step.delayBeforeMs + Math.floor(Math.random() * 450), Math.max(0, remaining - 5500));
        if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      }
      try {
        const config: Record<string, any> = { responseMimeType: 'application/json' };
        if (step.model === 'gemini-4-hydrogen' && step.thinking) {
          config.thinkingConfig = { thinkingLevel: step.thinking };
        }
        const response = await withTimeout(
          ai.models.generateContent({ model: step.model, contents: prompt, config }),
          Math.min(step.timeoutMs, totalBudgetMs - (Date.now() - startedAll)),
          step.model
        );
        const text = response.text;
        if (text) return parseJsonSafely(text);
      } catch (e: any) {
        console.warn(`Vite dev plugin model ${step.model} step ${idx + 1} gagal/sibuk:`, e.message);
        const msgLower = String(e?.message || '').toLowerCase();
        if (e?.status === 429 || msgLower.includes('exceeded your current quota')) {
          quotaBlocked.add(step.model);
        }
        lastErr = e;
        if (e?.status === 400 || e?.status === 401 || e?.status === 403) break;
      }
    }
    throw lastErr || new Error('Gagal menghubungi model Gemini');
  };

  const handleCors = (res: any) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  };

  return {
    name: 'api-gemini-server',
    configureServer(server) {
      // Middleware for CORS and routes
      server.middlewares.use((req, res, next) => {
        handleCors(res);
        if (req.method === 'OPTIONS') {
          res.statusCode = 200;
          return res.end();
        }

        const url = req.url?.split('?')[0] || '';

        // 1. Generate Material endpoint
        if (url === '/api/generate-material' || url === '/api/ai/material') {
          if (req.method !== 'POST') {
            res.statusCode = 200;
            return res.end(JSON.stringify({ status: 'ready' }));
          }
          let body = '';
          req.on('data', (chunk) => { body += chunk; });
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const apiKey = geminiApiKey || process.env.GEMINI_API_KEY;
              if (!apiKey) {
                res.statusCode = 500;
                return res.end(JSON.stringify({ error: 'GEMINI_API_KEY belum disetel di server environment.' }));
              }

              const data = body ? JSON.parse(body) : {};
              const {
                subject,
                grade,
                topic,
                description,
                selectedFormats,
                tingkatKesulitan,
                videoDurationMinutes,
                enableLeaderboard,
                customFormatPrompt,
                analysis,
                selectedMeetingIndex,
                jumlahLatihanSoal,
                jenisLatihanSoal
              } = data;
              if (!subject || !grade || !topic) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Data subject, grade, dan topic wajib diisi.' }));
              }

              const ai = new GoogleGenAI({
                apiKey,
                httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
              });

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
                const parsed = await executeWithFallback(ai, v2Prompt, ThinkingLevel.LOW);
                if (parsed && typeof parsed === 'object') {
                  parsed.version = 2;
                  parsed.selectedFormats = selectedFormats;
                }
                return res.end(JSON.stringify(parsed));
              }

              const fullTopic = topic + (description ? ` - Petunjuk Khusus Guru: ${description}` : '');

              const prompt = `Sebagai asisten guru ahli pembelajaran digital interaktif dan menyenangkan untuk siswa SMA di SMAN 21 Garut, buatkan bahan ajar interaktif, seru, dan mudah dipahami untuk:
Mata Pelajaran: ${subject}
Kelas/Tingkat: ${grade}
Capaian Pembelajaran / Topik: "${fullTopic}"

Bahan ajar harus memuat elemen visual/media (Gambar dan/atau Rekomendasi Video Pembelajaran YouTube yang relevan).
Kembalikan respon DALAM FORMAT JSON MURNI yang valid dengan struktur persis berikut:
{
  "imageUrl": "URL foto Unsplash berkualitas tinggi dan relevan dengan topik, contoh: https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=1200&q=80",
  "videoUrl": "URL video pembelajaran YouTube yang relevan dengan topik",
  "mediaType": "both",
  "mindMap": [
    "Konsep Inti 1",
    "Konsep Inti 2",
    "Konsep Inti 3",
    "Aplikasi Nyata"
  ],
  "funFact": "1 fakta mengejutkan / unik / 'tahukah kamu' yang memicu rasa penasaran siswa SMA tentang topik ini.",
  "realWorldApplication": "Studi kasus / penerapan seru topik ini di kehidupan sehari-hari atau dunia kerja/teknologi.",
  "materials": [
    {
      "title": "1. Pengantar Konsep & Cerita / Analogi Seru",
      "content": "Jelaskan pembuka materi dengan bahasa akrab siswa SMA, gunakan analogi kehidupan sehari-hari yang mudah diingat."
    },
    {
      "title": "2. Pembahasan Inti & Konsep Kunci",
      "content": "Penjelasan mendalam, lengkap dengan poin-poin terstruktur, definisi, dan contoh konkret."
    },
    {
      "title": "3. Tips Cepat Paham & Rangkuman",
      "content": "Cara mudah mengingat / mnemonik / ringkasan intisari materi agar siswa tidak mudah lupa."
    }
  ],
  "interactiveQuestions": [
    {
      "question": "Pertanyaan pancingan / kuis pemahaman 1?",
      "options": ["Opsi A", "Opsi B", "Opsi C", "Opsi D", "Opsi E"],
      "answer": "A",
      "explanation": "Penjelasan ringkas mengapa jawaban ini benar."
    },
    {
      "question": "Pertanyaan pancingan / kuis pemahaman 2?",
      "options": ["Opsi A", "Opsi B", "Opsi C", "Opsi D", "Opsi E"],
      "answer": "B",
      "explanation": "Penjelasan ringkas mengapa jawaban ini benar."
    }
  ]
}`;

              const parsed = await executeWithFallback(ai, prompt, ThinkingLevel.LOW);
              return res.end(JSON.stringify(parsed));
            } catch (err: any) {
              console.error('Error in /api/generate-material:', err);
              res.statusCode = 500;
              return res.end(JSON.stringify({ error: err.message || 'Gagal meracik bahan ajar AI.' }));
            }
          });
          return;
        }

        // 2. Generate Questions endpoint
        if (url === '/api/generate-questions' || url === '/api/ai/questions') {
          if (req.method !== 'POST') {
            res.statusCode = 200;
            return res.end(JSON.stringify({ status: 'ready' }));
          }
          let body = '';
          req.on('data', (chunk) => { body += chunk; });
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const apiKey = geminiApiKey || process.env.GEMINI_API_KEY;
              if (!apiKey) {
                res.statusCode = 500;
                return res.end(JSON.stringify({ error: 'GEMINI_API_KEY belum disetel di server environment.' }));
              }

              const data = body ? JSON.parse(body) : {};
              const { topic, type, count, optionCount, difficultyBreakdown } = data;
              if (!topic || !type || (!count && !difficultyBreakdown)) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Missing required fields: topic, type, count' }));
              }

              const ai = new GoogleGenAI({
                apiKey,
                httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
              });

              const numOptions = Math.min(5, Math.max(3, Number(optionCount) || 4));
              const optionLabels = Array.from({ length: numOptions }, (_, i) => String.fromCharCode(65 + i));
              const optionLabelsText = optionLabels.join(', ');
              const sampleOptionsJson = JSON.stringify(optionLabels.map(l => `Teks pilihan ${l}`));

              const mudahCount = Math.max(0, Number(difficultyBreakdown?.mudah?.count) || 0);
              const sedangCount = Math.max(0, Number(difficultyBreakdown?.sedang?.count) || 0);
              const sukarCount = Math.max(0, Number(difficultyBreakdown?.sukar?.count) || 0);
              const mudahPts = Math.max(1, Number(difficultyBreakdown?.mudah?.points) || 10);
              const sedangPts = Math.max(1, Number(difficultyBreakdown?.sedang?.points) || 20);
              const sukarPts = Math.max(1, Number(difficultyBreakdown?.sukar?.points) || 30);
              const totalFromBreakdown = mudahCount + sedangCount + sukarCount;
              const effectiveCount = totalFromBreakdown > 0 ? totalFromBreakdown : Number(count) || 5;

              let difficultyRules = '';
              if (totalFromBreakdown > 0) {
                difficultyRules = `\nKOMPOSISI TINGKAT KESUKARAN & POIN WAJIB:\n` +
                  `- Soal tingkat "mudah" (C1-C2 pemahaman dasar): TEPAT ${mudahCount} soal, masing-masing bernilai "points": ${mudahPts}.\n` +
                  `- Soal tingkat "sedang" (C3-C4 aplikasi/analisis): TEPAT ${sedangCount} soal, masing-masing bernilai "points": ${sedangPts}.\n` +
                  `- Soal tingkat "sukar" (C5-C6 evaluasi/HOTS): TEPAT ${sukarCount} soal, masing-masing bernilai "points": ${sukarPts}.\n` +
                  `Susun soal secara berurutan atau terdistribusi dengan tepat dan sertakan field "difficulty" ("mudah" | "sedang" | "sukar") serta "points" (angka) pada setiap item JSON.\n`;
              } else {
                difficultyRules = `\nSetiap butir soal wajib memiliki field "difficulty" ("mudah" | "sedang" | "sukar") dan "points" (angka bobot poin soal, misal 10 untuk mudah, 20 untuk sedang, 30 untuk sukar).\n`;
              }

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

              const parsed = await executeWithFallback(ai, prompt, ThinkingLevel.LOW);
              return res.end(JSON.stringify(parsed));
            } catch (err: any) {
              console.error('Error in /api/generate-questions:', err);
              res.statusCode = 500;
              return res.end(JSON.stringify({ error: err.message || 'Gagal meracik soal dari AI.' }));
            }
          });
          return;
        }

        // 3. Grade Essay endpoint
        if (url === '/api/grade-essay' || url === '/api/ai/grade-essay') {
          if (req.method !== 'POST') {
            res.statusCode = 200;
            return res.end(JSON.stringify({ status: 'ready' }));
          }
          let body = '';
          req.on('data', (chunk) => { body += chunk; });
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const apiKey = geminiApiKey || process.env.GEMINI_API_KEY;
              if (!apiKey) {
                res.statusCode = 500;
                return res.end(JSON.stringify({ error: 'GEMINI_API_KEY belum disetel di server environment.' }));
              }

              const data = body ? JSON.parse(body) : {};
              const { question, answerKey, studentAnswer } = data;

              const ai = new GoogleGenAI({
                apiKey,
                httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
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

              const parsed = await executeWithFallback(ai, prompt);
              return res.end(JSON.stringify(parsed));
            } catch (err: any) {
              console.error('Error in /api/grade-essay:', err);
              res.statusCode = 500;
              return res.end(JSON.stringify({ error: err.message || 'Failed to grade essay' }));
            }
          });
          return;
        }

        // 4. Generate Modul Ajar Pembelajaran Mendalam endpoint
        if (url === '/api/generate-modul' || url === '/api/ai/modul') {
          if (req.method !== 'POST') {
            res.statusCode = 200;
            return res.end(JSON.stringify({ status: 'ready' }));
          }
          let body = '';
          req.on('data', (chunk) => { body += chunk; });
          req.on('end', async () => {
            res.setHeader('Content-Type', 'application/json');
            try {
              const apiKey = geminiApiKey || process.env.GEMINI_API_KEY;
              if (!apiKey) {
                res.statusCode = 500;
                return res.end(JSON.stringify({ error: 'GEMINI_API_KEY belum disetel di server environment.' }));
              }

              const data = body ? JSON.parse(body) : {};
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
                namaKepsek
              } = data;

              if (!subject || !cp) {
                res.statusCode = 400;
                return res.end(JSON.stringify({ error: 'Mata pelajaran dan Capaian Pembelajaran wajib diisi.' }));
              }

              const ai = new GoogleGenAI({
                apiKey,
                httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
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
                nipKepsek: data.nipKepsek,
                customTujuanPembelajaran: data.customTujuanPembelajaran
              });

              const parsed = await executeWithFallback(ai, prompt, ThinkingLevel.LOW);
              return res.end(JSON.stringify(parsed));
            } catch (err: any) {
              console.error('Error in /api/generate-modul:', err);
              res.statusCode = 500;
              return res.end(JSON.stringify({ error: err.message || 'Gagal meracik Modul Ajar AI.' }));
            }
          });
          return;
        }

        next();
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';

  return {
    plugins: [react(), tailwindcss(), apiDevPlugin(apiKey)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
