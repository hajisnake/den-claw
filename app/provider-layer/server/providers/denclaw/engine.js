// My Virtual Office (Den Claw Developer Edition). Licensed under the GNU AGPL-3.0 (see LICENSE).
// The Den Claw engine: Den Claw's one and only agent runtime.
//
// There is deliberately NO AI model in here. An "agent" is a persona (agents.json) driving a
// deterministic command interpreter plus real tools that work on the workspace folder:
// list / read / write files, run shell commands (approval-gated), fetch web pages, take notes
// and do small calculations. Everything runs locally in the provider helper process; nothing
// is sent to an external model provider, and no API key exists anywhere in the stack.
//
// The adapter (adapter.js) speaks the provider-layer contract; this module only knows how to
// answer one chat message: reply(p) -> { text }, reporting progress/tool activity through the
// `emit` and `approve` callbacks the adapter passes in.
import { exec } from 'node:child_process';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { privateAddress } from '../models.js';

export const ENGINE_NAME = 'Den Claw engine';

const MAX_READ_CHARS = 20000;
const MAX_WRITE_CHARS = 100000;
const MAX_OUTPUT_CHARS = 6000;
const MAX_FETCH_CHARS = 2000;
const SHELL_TIMEOUT_MS = 20000;
const APPROVAL_TIMEOUT_MS = 120000;

const ID_MARKERS = /\b(halo|tolong|jalankan|baca|tulis|daftar|hitung|ambilkan|siapa|apa|bagaimana|terima kasih|tugas|saya|kamu|buatkan|catat|lihatkan)\b/i;
const JOKES = [
  'Kenapa programmer suka mode gelap? Karena light mode menarik bug. 🐛',
  'Ada 10 jenis orang: yang paham biner dan yang tidak.',
  'Saya mau cerita lelucon tentang UDP, tapi mungkin kamu tidak akan menerimanya… dan saya tidak peduli.',
];

/** The workspace Den Claw agents work in: connection config wins, then the env, then the folder
 *  next to the provider-layer data (<VO_PROVIDER_DATA>/../../denclaw-workspace), then ./denclaw-workspace. */
export function workspaceFor(params = {}) {
  const configured = String((params.config && params.config.workspace) || '').trim();
  let ws = configured || String(process.env.DENCLAW_WORKSPACE || '').trim();
  if (!ws && process.env.VO_PROVIDER_DATA) ws = path.resolve(process.env.VO_PROVIDER_DATA, '..', '..', 'denclaw-workspace');
  if (!ws) ws = path.resolve(process.cwd(), 'denclaw-workspace');
  return path.resolve(ws);
}

export function ensureWorkspace(params = {}) {
  const ws = workspaceFor(params);
  fs.mkdirSync(ws, { recursive: true });
  return ws;
}

/** Resolves a chat-supplied path inside the workspace. Returns { full } or { error }. */
function insideWorkspace(ws, userPath) {
  const clean = String(userPath || '').trim().replace(/^["']|["']$/g, '');
  if (!clean) return { error: 'Sebutkan path filenya, misal: baca README.md' };
  const segments = clean.split(/[\\/]+/).filter(Boolean);
  if (segments.some(s => s === '.git' || s === 'node_modules')) {
    return { error: `Folder ${segments.find(s => s === '.git' || s === 'node_modules')} tidak boleh dibuka Den Claw.` };
  }
  const full = path.resolve(ws, clean.startsWith('/') || /^[A-Za-z]:[\\/]/.test(clean) ? '.' + clean : clean);
  const root = path.resolve(ws);
  if (full !== root && !full.startsWith(root + path.sep)) {
    return { error: 'Path itu di luar workspace Den Claw. Semua file agen hidup di dalam folder workspace.' };
  }
  return { full };
}

function clip(text, limit) {
  const s = String(text ?? '');
  return s.length > limit ? `${s.slice(0, limit)}\n…(dipotong di ${limit} karakter)` : s;
}

function listWorkspace(ws) {
  const entries = fs.readdirSync(ws, { withFileTypes: true })
    .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1))
    .slice(0, 200);
  if (!entries.length) return '(workspace kosong — bilang `tulis halo.txt: Halo!` untuk membuat file pertama)';
  return entries.map(e => {
    if (e.isDirectory()) return `📁 ${e.name}/`;
    let size = '';
    try { size = ` (${fs.statSync(path.join(ws, e.name)).size} B)`; } catch { /* dangling link */ }
    return `📄 ${e.name}${size}`;
  }).join('\n');
}

function readWorkspaceFile(ws, userPath) {
  const r = insideWorkspace(ws, userPath);
  if (r.error) return r.error;
  const st = fs.statSync(r.full, { throwIfNoEntry: false });
  if (!st) return `File tidak ditemukan: ${userPath}`;
  if (st.isDirectory()) return `Itu folder. Isinya:\n${listWorkspace(r.full)}`;
  const buf = fs.readFileSync(r.full);
  if (buf.includes(0)) return `File biner (${buf.length} B), tidak bisa saya tampilkan sebagai teks: ${userPath}`;
  return clip(buf.toString('utf8'), MAX_READ_CHARS);
}

function writeWorkspaceFile(ws, userPath, content) {
  const r = insideWorkspace(ws, userPath);
  if (r.error) return r.error;
  const text = String(content ?? '');
  if (text.length > MAX_WRITE_CHARS) return `Tulisan kepanjangan (${text.length} karakter, batas ${MAX_WRITE_CHARS}). Bagi jadi beberapa file ya.`;
  fs.mkdirSync(path.dirname(r.full), { recursive: true });
  fs.writeFileSync(r.full, text, 'utf8');
  return `✅ Tersimpan: ${path.relative(ws, r.full)} (${Buffer.byteLength(text, 'utf8')} B)`;
}

function appendNote(ws, text) {
  const stamp = new Date().toISOString();
  return writeWorkspaceFile(ws, 'notes.md', `${fs.existsSync(path.join(ws, 'notes.md')) ? fs.readFileSync(path.join(ws, 'notes.md'), 'utf8') : '# Catatan Den Claw\n\n'}${stamp} — ${text}\n`) + `\nCatatan: ${text}`;
}

function runShell(ws, command) {
  return new Promise(resolve => {
    exec(command, { cwd: ws, timeout: SHELL_TIMEOUT_MS, maxBuffer: 1024 * 1024, env: process.env }, (err, stdout, stderr) => {
      const out = [stdout, stderr].map(s => String(s || '').trim()).filter(Boolean).join('\n');
      if (err && !out) return resolve(`Perintah gagal (exit ${err.code ?? '?'}): ${clip(err.message, 500)}`);
      resolve(clip(out || '(perintah selesai tanpa output)', MAX_OUTPUT_CHARS) + (err ? `\n…(berakhir dengan error: ${clip(err.message, 300)})` : ''));
    });
  });
}

async function fetchPage(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return `URL tidak valid: ${url}`; }
  if (!['http:', 'https:'].includes(parsed.protocol)) return 'Hanya URL http:// atau https:// yang bisa saya ambil.';
  // Refuse private/loopback targets, judged at lookup time (the same guard the layer uses elsewhere).
  try {
    const list = await dns.promises.lookup(parsed.hostname, { all: true });
    if (!list.length || list.some(x => privateAddress(x.address))) {
      return `Saya menolak mengambil ${parsed.hostname} karena alamatnya privat/lokal. Berikan alamat publik ya.`;
    }
  } catch { /* unresolvable names fail at fetch below */ }
  const res = await fetch(parsed.href, {
    signal: AbortSignal.timeout(15000),
    redirect: 'follow',
    headers: { 'user-agent': 'DenClaw/1.0 (+local agent)' },
  });
  const body = await res.text();
  const type = res.headers.get('content-type') || '';
  const text = type.includes('html')
    ? body.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
    : body.trim();
  return `(HTTP ${res.status} · ${type.split(';')[0] || 'teks'})\n${clip(text, MAX_FETCH_CHARS)}`;
}

function calculate(expr) {
  const clean = String(expr || '').replace(/,/g, '.').trim();
  if (!/^[0-9+\-*/(). %]+$/.test(clean) || !/\d/.test(clean)) return null;
  try {
    const value = Function(`"use strict"; return (${clean})`)();
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'Hasilnya tidak terhingga.';
    return `${clean} = ${Number.isInteger(value) ? value : Math.round(value * 1e10) / 1e10}`;
  } catch { return 'Ekspresi hitungnya belum valid, misal: hitung 1200*3+50'; }
}

const HELP = `Saya agen Den Claw — berjalan lokal tanpa model AI eksternal. Saya bisa:

• \`list file\` — lihat isi workspace
• \`baca <path>\` — tampilkan isi file
• \`tulis <path>: <isi>\` — buat/simpan file
• \`jalankan <perintah>\` — jalankan perintah shell di workspace (meminta persetujuanmu dulu)
• \`ambil <url>\` — ambil dan bacakan halaman web publik
• \`catat <teks>\` — simpan catatan ke notes.md
• \`hitung <ekspresi>\` — hitung cepat, misal \`hitung 12000*0.11+4500\`
• \`status\` — waktu dan status saya
• \`tugas\` / \`help\` — daftar tugas sesi ini / bantuan ini

Workspace saya: (lihat jawaban status). Semua file hanya hidup di folder itu.`;

export class DenClawEngine {
  /** @param {{ agents: object[], workspace: string }} o */
  constructor({ agents, workspace, access = 'full' }) {
    this.agents = agents;
    this.workspace = workspace;
    this.access = access;
    this.counts = new Map();       // session scope → fallback rotation counter
    this.taskLog = new Map();      // agentKey → recent task texts
  }

  byId(id) { return this.agents.find(a => a.id === id) || this.agents[0]; }

  noteTask(agentKey, text) {
    const list = this.taskLog.get(agentKey) || [];
    list.push(text);
    this.taskLog.set(agentKey, list.slice(-10));
  }

  /**
   * Answers one chat message.
   * @param {{ agentKey: string, sessionKey?: string, input: string, attachments?: object[] }} p
   * @param {{ emit: (tool: object) => void, approve: (req: object) => Promise<boolean>, stopped: () => boolean }} io
   *   emit receives { name, phase: 'start'|'update'|'end', input?, text?, ok? } tool events (the adapter adds run framing);
   *   approve asks the person to approve a tool (shell), resolving false on timeout/denial.
   */
  async reply(p, io) {
    const agent = this.byId(p.agentKey);
    const raw = String(p.input || '').trim();
    const scope = `${p.agentKey}|${p.sessionKey || ''}`;
    const tick = () => { const n = (this.counts.get(scope) || 0) + 1; this.counts.set(scope, n); return n; };
    const id = ID_MARKERS.test(raw);
    const say = (idText, enText) => (id ? idText : enText);
    this.noteTask(p.agentKey, raw.slice(0, 120));

    const tool = async (name, input, fn) => {
      io.emit({ name, phase: 'start', input: String(input || '') });
      try {
        const text = await fn();
        io.emit({ name, phase: 'end', input: String(input || ''), text: clip(text, 300), ok: !/^(\(|File|Path|Itu|Folder|URL|Hanya|Saya menolak|Perintah gagal|Ekspresi)/.test(String(text)) });
        return text;
      } catch (e) {
        io.emit({ name, phase: 'end', input: String(input || ''), text: String(e.message || e).slice(0, 300), ok: false });
        return `Gagal menjalankan alat ${name}: ${String(e.message || e).slice(0, 500)}`;
      }
    };

    const attachmentNote = Array.isArray(p.attachments) && p.attachments.length
      ? `\n\n📎 Lampiran diterima: ${p.attachments.map(a => a.name || a.fileName || 'file').join(', ')} (saya tidak punya model AI untuk membaca gambar secara visual, tapi namanya tercatat di sini).`
      : '';

    let m;
    if (/^(help|bantuan|menu|\?)\b/i.test(raw)) {
      return HELP + attachmentNote;
    }
    if (/^(halo|hei|hello|hi|pagi|siang|sore|malam|assalamu|permisi)\b/i.test(raw)) {
      tick();
      return `${agent.intro || `Halo! Saya ${agent.name}.`}\n${say('Ketik `help` untuk daftar perintah saya.', 'Type `help` for my commands.')}${attachmentNote}`;
    }
    if (/^(siapa|who are you|namamu|perkenalkan)/i.test(raw)) {
      return `${agent.intro || `Saya ${agent.name}, ${agent.role}.`}\n${say('Fokus saya:', 'My focus:')} ${agent.focus || agent.role}.`;
    }
    if (/^(status|jam|tanggal|waktu|date|time|what time|what's the time|berapa jam|pukul berapa)\b/i.test(raw) && raw.length < 60) {
      const now = new Date();
      const wib = now.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      return `🛠️ ${agent.name} · ${agent.role}\nWaktu sekarang (WIB): ${wib}\nWorkspace: ${this.workspace}\nEngine: ${ENGINE_NAME} (lokal, tanpa model AI eksternal)`;
    }
    if (/^(tugas|my tasks?|task list)\b/i.test(raw)) {
      const list = this.taskLog.get(p.agentKey) || [];
      return list.length ? `Tugas terakhir ${agent.name} di sesi ini:\n${list.map((t, i) => `${i + 1}. ${t}`).join('\n')}` : 'Belum ada tugas di sesi ini. Kirim perintah pertama, misal `list file`.';
    }
    if (/\b(lelucon|jokes?)\b/i.test(raw)) {
      return JOKES[tick() % JOKES.length];
    }
    if (/^(terima kasih|thanks|thank you|makasih)\b/i.test(raw)) {
      return say('Sama-sama! Senang bisa membantu dari dalam kantor ini. 🤝', 'You are welcome! Glad to help from inside this office. 🤝');
    }
    if ((m = /^hitung\s+(.+)$/is.exec(raw)) || (m = /^calculate\s+(.+)$/is.exec(raw))) {
      const answer = calculate(m[1]);
      return answer ? `🧮 ${answer}` : 'Sebutkan angkanya, misal: `hitung 12000*0.11+4500`';
    }
    if (/^(list|ls|daftar)(\s+file|\s+folder|\s+isi)?(\s+.*)?$/i.test(raw) && !/^(list|ls|daftar)\s+\S+\.\w+/i.test(raw)) {
      return '📁 Isi workspace:\n' + await tool('list', 'workspace', () => listWorkspace(this.workspace)) + attachmentNote;
    }
    if ((m = /^(baca|read|lihat|tampilkan|show|cat)\s+(.+)$/is.exec(raw))) {
      return await tool('read', m[2].trim(), () => readWorkspaceFile(this.workspace, m[2])) + attachmentNote;
    }
    if ((m = /^(tulis|write|buat(?:\s+file)?|simpan)\s+(\S+?)(?:\s*:\s*|\s*=\s*|\s+)([\s\S]+)$/is.exec(raw))
      && (/[/.]/.test(m[2]) || /\.[a-z0-9]{1,8}$/i.test(m[2]))) {
      return await tool('write', m[2], () => writeWorkspaceFile(this.workspace, m[2], m[3])) + attachmentNote;
    }
    if ((m = /^(jalankan|run|exec|shell)\s+(.+)$/is.exec(raw))) {
      const command = m[2].trim();
      if (this.access === 'chat') return `Koneksi Den Claw ini beraccess \`chat\` — perintah shell ditolak: \`${command}\`. Ubah Office access ke penuh di Agent Providers untuk mengizinkan shell (tetap dengan approval).`;
      const approved = await io.approve({ tool: 'shell', summary: `Menjalankan di workspace: ${command}` });
      if (!approved) return `Dibatalkan — perintah tidak dijalankan: \`${command}\`. Saya hanya menjalankan shell setelah kamu menyetujui kartu approval.`;
      if (io.stopped()) return 'Dihentikan sebelum menjalankan perintah.';
      io.emit({ name: 'shell', phase: 'update', text: `Menjalankan: ${command}` });
      return '💻 Output:\n' + await tool('shell', command, () => runShell(this.workspace, command)) + attachmentNote;
    }
    if ((m = /^(ambil|fetch|kunjungi|buka|ambillah|curl)\s+(\S+)$/is.exec(raw))) {
      return await tool('fetch', m[2], () => fetchPage(m[2])) + attachmentNote;
    }
    if ((m = /^(catat|note)\s+(.+)$/is.exec(raw))) {
      return await tool('write', 'notes.md', () => clip(appendNote(this.workspace, m[2].trim()), 400)) + attachmentNote;
    }

    // Fallback: the persona answers, honestly about what this engine is.
    const lines = Array.isArray(agent.persona) && agent.persona.length ? agent.persona : [];
    const line = lines.length ? lines[tick() % lines.length] : `Halo! Saya ${agent.name}.`;
    const shown = clip(raw, 200);
    return `${line}\n\n${say('Kamu menulis:', 'You wrote:')} “${shown}”\n${say('Saya mesin lokal tanpa model AI eksternal, jadi saya paling kuat membantu lewat perintah nyata: `list file`, `baca <file>`, `tulis <file>: <isi>`, `jalankan <perintah>`, `ambil <url>`, `hitung <angka>`. Ketik `help` untuk daftar lengkapnya.', 'I am a local engine with no external AI model, so I help best through real commands: `list file`, `read <file>`, `write <file>: <content>`, `run <command>`, `fetch <url>`, `calculate <numbers>`. Type `help` for the full list.')}${attachmentNote}`;
  }
}

export { APPROVAL_TIMEOUT_MS };
