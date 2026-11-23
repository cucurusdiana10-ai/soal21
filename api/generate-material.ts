import { handleMaterialGeneration } from './_gemini.js';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export default async function handler(req: any, res: any) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({ 
      status: 'ready', 
      endpoint: '/api/generate-material',
      hasKey: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY)
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY belum terdeteksi di server environment. Pastikan variabel GEMINI_API_KEY telah diatur dan aplikasi sudah di-redeploy.'
      });
    }

    let body = req.body;
    if (Buffer.isBuffer(body)) {
      body = body.toString('utf8');
    }
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        // ignore
      }
    }

    const result = await handleMaterialGeneration(body, apiKey);
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('Error in /api/generate-material:', err);
    return res.status(500).json({
      error: err?.message || 'Gagal menghasilkan Bahan Ajar AI'
    });
  }
}
