// My Virtual Office (Den Claw Developer Edition). Licensed under the GNU AGPL-3.0 (see LICENSE).
// The Den Claw provider: Den Claw's own agents, served by the built-in Den Claw engine
// (engine.js) — the only agent provider in this build. Every external AI provider (OpenClaw,
// Hermes, Codex, Claude Code, OpenCode, Antigravity, MausBot, nanobot, Agent Zero, Letta,
// Paperclip) was removed; their adapters are deleted and this is the single kind the registry
// lists (see KINDS in vo-host.mjs).
//
// Contract: the provider-layer adapter contract (mock.js is the reference): manifest, connect,
// test, agents/discover, sessions, run/stop/approve, taskProgress. Runs emit run.start /
// run.progress / tool.* / approval.* / run.end on the bus so the office shows the agent
// walking, typing and working while its real tools execute in the workspace.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILTIN_MANIFESTS } from '../manifest.js';
import { APPROVAL_TIMEOUT_MS, DenClawEngine, ensureWorkspace } from './engine.js';

const manifest = BUILTIN_MANIFESTS.find(m => m.id === 'denclaw');

const HERE = path.dirname(fileURLToPath(import.meta.url));

function loadAgents() {
  const candidates = [
    process.env.DENCLAW_AGENTS_FILE,
    path.join(HERE, 'agents.json'),
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      const agents = Array.isArray(parsed) ? parsed : parsed.agents;
      if (Array.isArray(agents) && agents.length) {
        return agents.filter(a => a && a.id && a.name).map(a => ({
          id: String(a.id), name: String(a.name), emoji: String(a.emoji || '🦀'),
          role: String(a.role || 'Den Claw agent'), focus: String(a.focus || ''),
          intro: String(a.intro || ''), persona: Array.isArray(a.persona) ? a.persona.map(String) : [],
        }));
      }
    } catch { /* fall through to the built-in list */ }
  }
  return [{
    id: 'nova', name: 'Nova', emoji: '🧭', role: 'Team lead', focus: 'coordination',
    intro: 'Halo! Saya Nova dari tim Den Claw.', persona: ['Siap! Ketik `help` untuk perintah saya.'],
  }];
}

const AGENTS = loadAgents();
let seq = 0;
const sessions = new Map();    // agentKey → [{ key, label }]
const waiting = new Map();     // approvalId → resolve(ok)
const stopped = new Set();     // runIds the person stopped
const currentTask = new Map(); // agentKey → current task text (taskProgress)
const engines = new Map();     // `${connectionId}|${workspace}` → DenClawEngine

function engineFor(p) {
  const ws = ensureWorkspace(p);
  const access = (p.config && p.config.access) || 'full';
  const key = `${p.connectionId || 'c0'}|${ws}|${access}`;
  if (!engines.has(key)) engines.set(key, new DenClawEngine({ agents: AGENTS, workspace: ws, access }));
  return engines.get(key);
}

const base = p => ({
  kind: 'denclaw',
  connectionId: String(p.connectionId || 'c0'),
  agentKey: p.agentKey,
  sessionKey: p.sessionKey,
});

export default {
  manifest,

  async connect(p, ctx) {
    ensureWorkspace(p);
    const connectionId = String(p.connectionId || 'c0');
    // provider.connected marks the helper's live link; provider.status is what
    // AgentProviders acts on (it stores the state and syncs the agent list).
    ctx?.emit({ type: 'provider.connected', kind: 'denclaw', connectionId });
    ctx?.emit({ type: 'provider.status', kind: 'denclaw', connectionId, state: 'connected' });
    return { ok: true };
  },

  async disconnect(p, ctx) {
    ctx?.emit({ type: 'provider.status', kind: 'denclaw', connectionId: String(p.connectionId || 'c0'), state: 'offline' });
    return { ok: true };
  },
  async forget() { return { ok: true }; },
  async shutdown() { waiting.clear(); },

  async test(p) {
    const ws = ensureWorkspace(p);
    return { ok: true, state: 'connected', detail: `Den Claw engine ready · ${AGENTS.length} agen · workspace ${ws}` };
  },

  async agents() {
    return {
      agents: AGENTS.map(a => ({ id: a.id, name: a.name, emoji: a.emoji, role: a.role })),
    };
  },

  async discover() {
    return { ok: true, agents: AGENTS.map(a => ({ nativeId: a.id, name: a.name })) };
  },

  // No AI model exists to list. Kept defensively so any picker that asks gets the engine itself.
  async models() {
    return { models: [{ id: 'denclaw-engine', label: 'Den Claw engine' }], default: 'denclaw-engine' };
  },

  async listSessions(p) { return { sessions: sessions.get(p.agentKey) || [] }; },

  async createSession(p) {
    const s = { key: `denclaw-${++seq}`, label: p.label || 'Percakapan baru' };
    sessions.set(p.agentKey, [...(sessions.get(p.agentKey) || []), s]);
    return s;
  },

  async renameSession(p) {
    const l = sessions.get(p.agentKey) || [];
    const s = l.find(x => x.key === p.sessionKey);
    if (s) s.label = p.label;
    return { ok: !!s };
  },

  async deleteSession(p) {
    sessions.set(p.agentKey, (sessions.get(p.agentKey) || []).filter(x => x.key !== p.sessionKey));
    return { ok: true };
  },

  // The layer's own transcripts are the record (they persist in next.db); the engine keeps no
  // second history, so nothing is merged twice.
  async history() { return { messages: [] }; },

  async taskProgress(p) {
    const text = currentTask.get(p.agentKey);
    return { steps: text ? [{ text, done: false }] : [], agentKey: p.agentKey };
  },

  async stop(p) { if (p.runId) stopped.add(String(p.runId)); return { ok: true }; },

  async approve(p) {
    const resolve = waiting.get(p.approvalId);
    if (resolve) { waiting.delete(p.approvalId); resolve(p.approved === true); }
    return { ok: !!resolve };
  },

  async env() { return { pid: process.pid, agents: AGENTS.map(a => a.id) }; },

  async run(p, ctx) {
    const runId = String(p.runId || `dc-${++seq}`);
    const b = base(p);
    const engine = engineFor(p);
    ctx.emit({ type: 'run.start', ...b, runId });
    currentTask.set(p.agentKey, String(p.input || 'Den Claw').slice(0, 120));

    const emitTool = t => {
      const toolId = `${runId}:${t.name}`;
      if (t.phase === 'start') ctx.emit({ type: 'tool.start', ...b, runId, toolId, name: t.name, input: t.input || '' });
      else if (t.phase === 'update') ctx.emit({ type: 'tool.update', ...b, runId, toolId, name: t.name, text: t.text || '' });
      else ctx.emit({ type: 'tool.end', ...b, runId, toolId, name: t.name, ok: t.ok !== false, text: t.text || '' });
    };

    const approve = ({ tool, summary }) => new Promise(resolve => {
      const approvalId = `ap-${++seq}`;
      ctx.emit({ type: 'approval.requested', ...b, runId, approvalId, tool, summary });
      const done = ok => {
        ctx.emit({ type: 'approval.resolved', ...b, runId, approvalId, approved: ok === true });
        resolve(ok === true);
      };
      const timer = setTimeout(() => { waiting.delete(approvalId); done(false); }, APPROVAL_TIMEOUT_MS);
      timer.unref?.();
      waiting.set(approvalId, ok => { clearTimeout(timer); done(ok); });
    });

    (async () => {
      try {
        ctx.emit({ type: 'run.progress', ...b, runId, text: String(p.input || 'Den Claw').slice(0, 120), pct: 10 });
        if (stopped.has(runId)) { ctx.emit({ type: 'run.end', ...b, runId, status: 'stopped' }); return; }
        const text = await engine.reply(
          { agentKey: p.agentKey, sessionKey: p.sessionKey, input: p.input, attachments: p.attachments },
          { emit: emitTool, approve, stopped: () => stopped.has(runId) },
        );
        if (stopped.has(runId)) { stopped.delete(runId); ctx.emit({ type: 'run.end', ...b, runId, status: 'stopped' }); return; }
        ctx.emit({ type: 'run.end', ...b, runId, status: 'ok', text });
      } catch (e) {
        ctx.emit({ type: 'run.end', ...b, runId, status: 'error', error: String(e.message || e).slice(0, 500) });
      } finally {
        currentTask.delete(p.agentKey);
      }
    })();
    return { runId };
  },
};
