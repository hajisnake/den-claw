# NOTICE — Den Claw

Den Claw is a derivative work of **My Virtual Office** by eliautobot
<https://github.com/eliautobot/my-virtual-office>, used under the GNU Affero
General Public License v3.0 (see LICENSE). The upstream copyright line
retained in the copied source files ("My Virtual Office. Copyright (c) 2026
My Virtual Office. Licensed under the GNU AGPL-3.0") remains in force.

Modifications made for Den Claw Developer Edition:

1. **Developer Edition unlock.** The demo/licence gating was replaced with
   the build's built-in developer mode (`app/license.py`): unlimited agents,
   every feature unlocked, no online activation, no demo watermark. The
   upstream Lemon Squeezy activation code was removed. No licence keys are
   generated or forged anywhere in this repository; the edition is simply
   the developer build of the AGPL source.
2. **Every external AI provider removed.** Adapters, gateways and CLI
   integrations for OpenClaw, Hermes, Codex, Claude Code, OpenCode,
   Antigravity, MausBot, nanobot, Agent Zero, Letta and Paperclip; the
   Whisper speech-to-text server; server-side AI speech services; and the
   external-model "brains" adapter were deleted. The Python modules keep
   inert stubs with the same import surface, clearly marked REMOVED, so the
   upstream server still boots. The `@openclaw/gateway-client` npm
   dependency was dropped.
3. **Den Claw engine added** (`app/provider-layer/server/providers/denclaw/`):
   Den Claw's own local agents — personas over a deterministic command
   interpreter with real workspace tools (files, approval-gated shell, web
   fetch). It is the only provider kind registered in the provider layer
   (`vo-host.mjs` KINDS) and the only provider in the Python registry
   (`app/providers/builtin.py`). A `denclaw` connection is created
   automatically on first start.
4. **Packaging.** Single-service `docker-compose.yml` building `./app`,
   trimmed `.env.example`, updated `app/Dockerfile` (no Claude Code SDK
   stage), office name default "Den Claw Office", and this repository's
   README. Upstream `tests/`, `website/`, `tools/`, `integrations/` and
   `.github/` were not carried over.

Everything else — the office rendering, editor, sounds, themes, office-life
systems, the Host-Caster module bundle, translations and documentation under
`docs/` — is the upstream application, included unchanged under AGPL-3.0.
Third-party notices: see THIRD_PARTY_NOTICES.md.
