// My Virtual Office (Den Claw Developer Edition). Licensed under the GNU AGPL-3.0 (see LICENSE).
// REMOVED in Den Claw: the server-side speech adapter that called external AI speech models
// (OpenAI/ElevenLabs/Deepgram/... TTS and STT) and the Whisper model server. Den Claw uses the
// browser's own speech recognition and voices instead, so no speech model runs anywhere here.
//
// What remains is the one pure helper the voice framework (server/voice/voice.js) imports:
// `pieces`, which cuts a long answer into speakable chunks. The default export is an inert
// adapter kept only so nothing that imports this module can crash; vo-host no longer loads it,
// so the 'voice' kind has no adapter and speaking falls back to the browser.

/** Splits `text` into pieces of at most `n` characters, preferably at sentence ends. */
export function pieces(text, n) {
  const s = String(text).replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s ? [s] : [];
  const sentences = s.match(/[^.!?…。！？]+(?:[.!?…。！？]+["'»”)\\]]*|$)\s*/g) || [s];
  const out = []; let cur = '';
  const push = x => { x = x.trim(); if (x) out.push(x); };
  for (let sen of sentences) {
    while (sen.length > n) {   // one sentence longer than a piece: at a comma, then a space, then anywhere
      const cut = sen.slice(0, n), at = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '));
      const k = at > n * 0.4 ? at + 1 : (cut.lastIndexOf(' ') > n * 0.4 ? cut.lastIndexOf(' ') : n);
      push(cur); cur = '';
      push(sen.slice(0, k)); sen = sen.slice(k);
    }
    if ((cur + sen).length > n) { push(cur); cur = sen; } else cur += sen;
  }
  push(cur);
  return out;
}

const removed = async () => {
  throw Object.assign(
    new Error('Server speech models were removed in Den Claw; the browser voice is used instead.'),
    { code: 'removed' },
  );
};

export default {
  manifest: { id: 'voice', label: 'Voice service (removed in Den Claw)' },
  connect: removed,
  test: removed,
  speak: removed,
  listen: removed,
};
