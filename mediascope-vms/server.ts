import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LEN = 4_500_000; // ~3.3 MB per image

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeImageInput(raw: unknown): { mimeType: string; data: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.toLowerCase().trim() : '';
  const data = typeof obj.data === 'string' ? obj.data.trim() : '';
  if (!ALLOWED_MIMES.has(mimeType)) return null;
  if (!data || data.length > MAX_BASE64_LEN) return null;
  // Strip data URL prefix if client accidentally included it
  const stripped = data.includes(',') ? data.slice(data.indexOf(',') + 1) : data;
  if (!/^[A-Za-z0-9+/=]+$/.test(stripped.slice(0, 256))) return null;
  return { mimeType, data: stripped };
}

function formatAiError(err: unknown): { status: number; error: string } {
  const message = err instanceof Error ? err.message : String(err);
  if (/PERMISSION_DENIED|403/i.test(message)) {
    return {
      status: 403,
      error: 'Gemini API access denied. Check your API key in Settings > Secrets.',
    };
  }
  if (/API_KEY_INVALID|400/i.test(message)) {
    return {
      status: 400,
      error: 'Gemini API key appears invalid. Verify it in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
    return {
      status: 429,
      error: 'AI quota exceeded. Please retry shortly or check your billing quota in Settings > Secrets.',
    };
  }
  return { status: 500, error: `AI request failed: ${message}` };
}

const app = express();
app.use(express.json({ limit: '25mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY) });
});

// 1) Identify selected person/object on camera for AI PTZ auto-tracking
app.post('/api/ai/track-target', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets to enable AI tracking.',
    });
    return;
  }

  const image = sanitizeImageInput(req.body?.image);
  if (!image) {
    res.status(400).json({ error: 'A valid PNG, JPEG, or WebP target snapshot is required.' });
    return;
  }

  const hint = typeof req.body?.hint === 'string' ? req.body.hint.slice(0, 120) : '';

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a video surveillance visual tracking analyst. Identify the primary person, vehicle, or object centered in the cropped frame concisely for live PTZ tracking.',
      input: [
        { type: 'image', mime_type: image.mimeType, data: image.data },
        {
          type: 'text',
          text: `Identify this target concisely for continuous camera tracking.${hint ? ` Operator hint: ${hint}.` : ''} Describe category, short label, dominant colors, clothing/appearance if a person, and 1-2 distinctive features.`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            category: { type: 'string' },
            dominantColors: { type: 'array', items: { type: 'string' } },
            appearance: { type: 'string' },
            confidence: { type: 'number' },
          },
          required: ['label', 'category', 'dominantColors', 'appearance', 'confidence'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    res.json({ ok: true, target: parsed });
  } catch (err) {
    const { status, error } = formatAiError(err);
    res.status(status).json({ error });
  }
});

// 2) AI Cross-Camera Visual Search: find a person/object across all camera frames
app.post('/api/ai/visual-search', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets to enable AI cross-camera search.',
    });
    return;
  }

  const refImage = sanitizeImageInput(req.body?.referenceImage);
  if (!refImage) {
    res.status(400).json({ error: 'A valid reference snapshot or photo is required.' });
    return;
  }

  const rawCandidates = Array.isArray(req.body?.candidates) ? req.body.candidates.slice(0, 12) : [];
  const candidates: Array<{
    cameraId: number;
    cameraName: string;
    timestampLabel: string;
    image: { mimeType: string; data: string };
  }> = [];

  for (const c of rawCandidates) {
    if (!c || typeof c !== 'object') continue;
    const item = c as Record<string, unknown>;
    const cameraId = Number(item.cameraId);
    const cameraName = typeof item.cameraName === 'string' ? item.cameraName.slice(0, 80) : `Camera ${cameraId}`;
    const timestampLabel = typeof item.timestampLabel === 'string' ? item.timestampLabel.slice(0, 40) : '';
    const image = sanitizeImageInput(item.image);
    if (Number.isFinite(cameraId) && image) {
      candidates.push({ cameraId, cameraName, timestampLabel, image });
    }
  }

  if (candidates.length === 0) {
    res.status(400).json({ error: 'At least one readable camera frame is required to search.' });
    return;
  }

  const allowedModes = new Set(['face', 'clothing', 'color', 'object']);
  const matchModes = Array.isArray(req.body?.matchModes)
    ? req.body.matchModes.filter((m: unknown) => typeof m === 'string' && allowedModes.has(m))
    : ['clothing', 'color', 'object'];
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 200) : '';

  const contentBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
  > = [
    {
      type: 'text',
      text:
        `REFERENCE TARGET IMAGE (Image 0). Operator wants to find this exact person, vehicle, or object across the candidate surveillance camera frames below.\n` +
        `Match criteria: ${matchModes.join(', ') || 'appearance, clothing, color, object'}.\n` +
        (notes ? `Additional operator notes: ${notes}\n` : '') +
        `Analyze each candidate camera carefully and only report genuine visual similarities. For each match, estimate a normalized bounding box (xPct, yPct, wPct, hPct in 0..100, where xPct/yPct is the CENTER of the matched person/object).`,
    },
    { type: 'image', mime_type: refImage.mimeType, data: refImage.data },
  ];

  for (const cand of candidates) {
    contentBlocks.push({
      type: 'text',
      text: `CANDIDATE CAMERA — cameraId: ${cand.cameraId}, cameraName: "${cand.cameraName}", timestamp: "${cand.timestampLabel}"`,
    });
    contentBlocks.push({
      type: 'image',
      mime_type: cand.image.mimeType,
      data: cand.image.data,
    });
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a professional VMS AI forensic search engine. Compare a reference image against surveillance camera frames using the requested criteria (face, clothing, color, object). Be honest and calibrated: only include frames with meaningful similarity, never invent camera IDs, and explain clearly which traits matched.',
      input: contentBlocks,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            referenceSummary: { type: 'string' },
            matches: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  cameraId: { type: 'number' },
                  confidence: { type: 'number' },
                  matchedBy: { type: 'array', items: { type: 'string' } },
                  summary: { type: 'string' },
                  xPct: { type: 'number' },
                  yPct: { type: 'number' },
                  wPct: { type: 'number' },
                  hPct: { type: 'number' },
                },
                required: ['cameraId', 'confidence', 'matchedBy', 'summary', 'xPct', 'yPct', 'wPct', 'hPct'],
              },
            },
          },
          required: ['referenceSummary', 'matches'],
        },
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '{"referenceSummary":"","matches":[]}';
    const parsed = JSON.parse(raw) as {
      referenceSummary?: string;
      matches?: Array<Record<string, unknown>>;
    };
    const validIds = new Set(candidates.map((c) => c.cameraId));
    const matches = (parsed.matches ?? [])
      .filter((m) => validIds.has(Number(m.cameraId)) && Number(m.confidence) >= 25)
      .sort((a, b) => Number(b.confidence) - Number(a.confidence));

    res.json({
      ok: true,
      referenceSummary: String(parsed.referenceSummary || ''),
      matches,
    });
  } catch (err) {
    const { status, error } = formatAiError(err);
    res.status(status).json({ error });
  }
});

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`MediaScope VMS server listening on http://${HOST}:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
