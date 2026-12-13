// Luka's voice on the computer/tablet page: Google Cloud Text-to-Speech, the same setup as the
// "רוני" assistant. The key lives only in Railway (GOOGLE_TTS_KEY), never in the page.
// Main voice: he-IL-Wavenet-D (accurate Hebrew, normal speed).
// Optional: set GOOGLE_TTS_VOICE=he-IL-Chirp3-HD-Charon in Railway (more natural, speakingRate 1.03,
// sometimes mispronounces). Going back to ElevenLabs: set TTS_ENGINE=eleven in Railway.
// voice.js (ElevenLabs) is not changed.

const KEY = () => (process.env.GOOGLE_TTS_KEY || '').trim();
const MAIN = 'he-IL-Wavenet-D';
const VOICE = () => (process.env.GOOGLE_TTS_VOICE || MAIN).trim();

export const googleReady = () => !!KEY();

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

async function call(text, name) {
  const chirp = /Chirp3/i.test(name);
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize?key=' + encodeURIComponent(KEY()), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: 'he-IL', name },
      // MP3 plays directly in the page's audio element and is small, so it arrives faster.
      audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000, speakingRate: chirp ? 1.03 : 1.0 }
    })
  });
  if (!r.ok) throw new Error('google tts HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json();
  if (!j.audioContent) throw new Error('google tts: empty audio');
  return Buffer.from(j.audioContent, 'base64');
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
