// Luka's voice on the computer/tablet page: Google Cloud Text-to-Speech, the same setup as the
// "רוני" assistant. The key lives only in Railway (GOOGLE_TTS_KEY), never in the page.
// Main voice: he-IL-Wavenet-D (accurate Hebrew, normal speed).
// Optional: set GOOGLE_TTS_VOICE=he-IL-Chirp3-HD-Charon in Railway (more natural, speakingRate 1.03,
// sometimes mispronounces). Going back to ElevenLabs: set TTS_ENGINE=eleven in Railway.
// voice.js (ElevenLabs) is not changed.

// Which Google key: GOOGLE_TTS_KEY if set; otherwise the Google keys already in Railway (Maps, Gemini),
// once Text-to-Speech is enabled in their Google Cloud project. The first one that works is remembered.
const SOURCES = ['GOOGLE_TTS_KEY', 'GOOGLE_MAPS_KEY', 'GEMINI_API_KEY'];
let goodSource = '';
const keyOf = (name) => (process.env[name] || '').trim();
const KEY = () => keyOf(goodSource || SOURCES.find(n => keyOf(n)) || 'GOOGLE_TTS_KEY');
const MAIN = 'he-IL-Wavenet-D';
const VOICE = () => (process.env.GOOGLE_TTS_VOICE || MAIN).trim();

export const googleReady = () => SOURCES.some(n => keyOf(n));

// Clean the text before speaking: "!" and "…" become a full stop, line breaks become a space,
// doubled spaces and doubled commas are removed.
export function cleanForSpeech(t) {
  return String(t || '')
    .replace(/…/g, '.')
    .replace(/!/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s*,(\s*,)+/g, ',')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,?])/g, '$1')
    .trim();
}

const redact = (t) => String(t).replace(/AIza[0-9A-Za-z_-]{20,}/g, 'AIza…');

async function callWith(key, text, name) {
  const chirp = /Chirp3/i.test(name);
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize?key=' + encodeURIComponent(key), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: 'he-IL', name },
      // MP3 plays directly in the page's audio element and is small, so it arrives faster.
      audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000, speakingRate: chirp ? 1.03 : 1.0 }
    })
  });
  if (!r.ok) throw new Error('google tts HTTP ' + r.status + ' ' + redact((await r.text()).slice(0, 400)));
  const j = await r.json();
  if (!j.audioContent) throw new Error('google tts: empty audio');
  return Buffer.from(j.audioContent, 'base64');
}

// Tries the remembered key first, then every other Google key in Railway.
async function call(text, name) {
  const order = goodSource ? [goodSource, ...SOURCES.filter(n => n !== goodSource)] : SOURCES;
  let last;
  for (const src of order) {
    if (!keyOf(src)) continue;
    try { const b = await callWith(keyOf(src), text, name); goodSource = src; return b; }
    catch (e) { last = e; }
  }
  throw last || new Error('google tts: no key');
}

// Diagnostics for the owner: which key works and, if none, Google's reason (never the key itself).
export async function checkGoogle() {
  const out = [];
  for (const src of SOURCES) {
    if (!keyOf(src)) { out.push({ source: src, set: false }); continue; }
    try { await callWith(keyOf(src), 'בדיקה', MAIN); out.push({ source: src, set: true, ok: true }); }
    catch (e) { out.push({ source: src, set: true, ok: false, error: e.message }); }
  }
  let voiceOk = null;
  if (VOICE() !== MAIN) { try { await call('בדיקה', VOICE()); voiceOk = true; } catch (e) { voiceOk = e.message; } }
  return { voice: VOICE(), voiceOk, using: goodSource, results: out };
}

// Returns an MP3 Buffer, or throws. If the optional voice fails, the main voice is tried.
export async function googleSpeak(raw) {
  const text = cleanForSpeech(raw);
  if (!text || !/[\p{L}\p{N}]/u.test(text)) return null;
  const name = VOICE();
  try { return await call(text, name); }
  catch (e) {
    if (name === MAIN) throw e;
    console.error(e.message, '— falling back to', MAIN);
    return await call(text, MAIN);
  }
}
