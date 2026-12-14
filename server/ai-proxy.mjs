// HEADBOB AI — optional server-side AI proxy (template).
//
// Why: API keys for any cloud vision service must never ship to the browser. The web app only
// talks to THIS server (VITE_AI_ENDPOINT), and only after the user has given explicit consent.
//
// Contract expected by src/ai/remote.ts:
//   POST /analyze   multipart/form-data, field "image" (JPEG)
//   200 -> { "faces": [{ "x": 0..1, "y": 0..1, "w": 0..1, "h": 0..1, "score": 0..1 }],
//            "mask"?: { "width": n, "height": n, "data": "<base64 uint8 person-confidence>" } }
//
// No real provider is wired in on purpose: plug your own (with its official SDK) into
// `analyzeWithProvider` below. Until then the endpoint answers 501 and the app falls back to
// on-device processing.
//
// Run:  AI_API_KEY=... ALLOWED_ORIGIN=https://your-app.example node server/ai-proxy.mjs
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT || 8787);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'http://localhost:5173';
const MAX_BYTES = 15 * 1024 * 1024;
const API_KEY = process.env.AI_API_KEY; // stays on the server

/** Replace with a real call to your provider. Must return the contract shape above. */
async function analyzeWithProvider(_imageBytes, _contentType) {
  if (!API_KEY) return { status: 501, body: { error: 'AI provider not configured (AI_API_KEY missing).' } };
  return { status: 501, body: { error: 'No AI provider implemented yet. Edit server/ai-proxy.mjs.' } };
}

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  if (req.method !== 'POST' || req.url !== '/analyze') return res.writeHead(404).end();

  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BYTES) return res.writeHead(413).end('Image too large');
    chunks.push(c);
  }
  const body = Buffer.concat(chunks);
  // Images are processed in memory only and never stored.
  const result = await analyzeWithProvider(body, req.headers['content-type']);
  res.writeHead(result.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(result.body));
});

server.listen(PORT, () => console.log(`HEADBOB AI proxy on http://localhost:${PORT} (origin ${ALLOWED_ORIGIN})`));
