# Den Claw — My Virtual Office, Developer Edition

![My Virtual Office](screenshot.png)

**Den Claw** adalah fork aplikasi [My Virtual Office](https://github.com/eliautobot/my-virtual-office)
dibangun dari nol di repo ini sebagai **Developer Edition**: aplikasi kantor virtual yang sama
persis tampilannya, dalam edisi developer yang terbuka penuh, dengan **semua model/provider AI
eksternal dihapus** dan digantikan satu engine agen bawaan repo ini — **Den Claw engine**.

> Den Claw adalah proyek turunan dari My Virtual Office yang dilisensikan di bawah
> [GNU AGPL-3.0](LICENSE). Lihat [NOTICE.md](NOTICE.md) untuk atribusi dan daftar perubahan.

## Apa yang berubah dari upstream

### 1. Full version (Developer Edition) — tanpa lisensi demo

- Mode demo upstream dihapus: tidak ada batas 3 agen, tidak ada watermark, tidak ada kartu upsell
  “butuh license key”.
- Semua fitur terbuka: **Agent Studio**, **Edit Office** (editor kantor), **Cron Manager**,
  **SMS panel**, **Browser panel**, dan edit agen tanpa batas.
- Status lisensi selalu `DEV / Developer Edition` (`app/license.py`). Kode aktivasi online
  Lemon Squeezy dihapus; wizard setup tidak lagi meminta license key.
- Untuk pengujian tampilan demo lama, set `DENCLAW_DEMO=1` — satu-satunya cara mengaktifkan batas demo.

Implikasi praktis: `GET /api/license` mengembalikan `{"licensed": true, "tier": "DEV", "tierName": "Developer Edition", "demo": false, "limits": null}`.

### 2. Semua model AI dihapus — satu provider: Den Claw

Provider eksternal berikut **dihapus implementasinya** (adapter, gateway, CLI runner, dan
registrasinya), di sisi Node provider-layer maupun Python:

OpenClaw · Hermes · Codex · Claude Code · OpenCode · Antigravity · MausBot · nanobot ·
Agent Zero · Paperclip · Letta · server Whisper (speech-to-text model) · adapter speech AI
(OpenAI/ElevenLabs/Deepgram/dll.) · “built-in brains” model API untuk Mind/Free-Will.

Yang tersisa sebagai **stub inert** hanya agar `server.py` upstream tetap boot tanpa perubahan
bedah besar: kelas-kelas provider lama kini menjawab “removed in Den Claw Developer Edition”.
Di UI, **Agent Providers hanya menampilkan satu provider: Den Claw**. Suara server digantikan
suara bawaan browser (tidak ada model speech di server mana pun).

### 3. Den Claw engine — agen lokal tanpa model AI

Agen Den Claw adalah persona (`app/provider-layer/server/providers/denclaw/agents.json`) di atas
satu interpreter perintah deterministik (`engine.js`) yang menjalankan **alat nyata** di folder
workspace lokal:

| Agen | Peran | Fokus |
|---|---|---|
| 🧭 Nova | Team lead | koordinasi & ringkasan |
| 💻 Pixel | Developer | file, kode, shell |
| 🎨 Luna | Designer & writer | tulisan & dokumen |
| 🔎 Rio | Researcher | mengambil halaman web publik |
| 📚 Sari | Docs & data | dokumen & hitung cepat |
| 🛠️ Den | DevOps | shell & status mesin |

Perintah chat yang dimengerti agen (Bahasa Indonesia & Inggris):

- `list file` — isi workspace
- `baca <path>` — tampilkan isi file (di dalam workspace)
- `tulis <path>: <isi>` — buat/simpan file
- `jalankan <perintah>` — shell di workspace, **wajib approval** lewat kartu approval chat
  (bisa dimatikan total: set *Office access = Chat only* di Agent Providers)
- `ambil <url>` — ambil halaman web publik (alamat privat/lokal ditolak)
- `catat <teks>` — simpan ke `notes.md`
- `hitung <ekspresi>` — kalkulator aman
- `status`, `tugas`, `help`, sapaan & obrolan ringan

Tidak ada API key, tidak ada panggilan ke model eksternal, tidak ada data yang keluar mesin
selain URL yang secara eksplisit kamu minta diambil (`ambil`).

Kustomisasi agen: sunting `agents.json` (atau set `DENCLAW_AGENTS_FILE`) lalu restart —
agen baru langsung muncul di kantor dan bisa diajak chat. Workspace default:
`denclaw-workspace/` di samping folder data kantor (di Docker: `/data/denclaw-workspace`).

## Menjalankan

### Docker (disarankan)

```bash
cp .env.example .env   # opsional, sesuaikan bila perlu
docker compose up -d --build
open http://localhost:8090
```

Satu service (`den-claw`), satu volume (`vo-data`). Tidak ada sidecar Hermes, tidak ada mount
OpenClaw, tidak ada aktivasi lisensi.

### Lokal tanpa Docker

Butuh Python 3.11+ dan Node 22.19+:

```bash
cd app
pip install websockets==17.0.1        # atau buat venv dulu
cd provider-layer && npm ci           # atau npm install
cd ..
VO_STATUS_DIR=./data VO_PORT=8090 python3 server.py
```

Lalu buka <http://localhost:8090>.

> Port: kantor di `8090` (WAJIB sama dengan `VO_PORT`), WebSocket legacy di `8091`.
> Di belakang reverse proxy, tambahkan hostname kamu ke `VO_ALLOWED_HOSTS`.

### Variabel lingkungan penting

| Variabel | Default | Fungsi |
|---|---|---|
| `VO_PORT` / `VO_WS_PORT` | `8090` / `8091` | Port kantor |
| `VO_STATUS_DIR` | `/data` (Docker) | Folder data persisten |
| `VO_ALLOWED_HOSTS` | — | Hostname tambahan yang diizinkan |
| `DENCLAW_WORKSPACE` | `<data>/denclaw-workspace` | Folder kerja agen Den Claw |
| `DENCLAW_AGENTS_FILE` | `agents.json` bawaan | File definisi agen kustom |
| `DENCLAW_DEMO` | — | Set `1` untuk mengaktifkan batas demo lama (pengujian) |
| `VO_OFFICE_NAME` | `Den Claw Office` | Nama kantor di header |

## Struktur repo

```
app/                      Kantor virtual (upstream, nyaris utuh) + server.py
  providers/denclaw.py    (di builtin.py) Manifest Python Den Claw — satu-satunya provider
  providers/*.py          Stub provider AI yang dihapus (inert, hanya menjaga import)
  provider-layer/         Node provider layer
    server/providers/denclaw/   Den Claw engine + adapter + agents.json  ← inti repo ini
    server/providers/voice.js, models.js  Stub (helper murni tersisa)
  license.py              Developer Edition: selalu DEV, tanpa aktivasi online
docker-compose.yml        Satu service den-claw
docs/                     Dokumentasi upstream (arsip; perilaku Den Claw ada di README ini)
```

Yang **sengaja tidak disertakan** dari upstream: `tests/`, `website/`, `tools/`, `integrations/`
(plugin Agent Zero dkk.), dan `.github/` upstream.

## Lisensi & atribusi

Den Claw adalah karya turunan dari **My Virtual Office** oleh
[eliautobot](https://github.com/eliautobot/my-virtual-office), dilisensikan di bawah
**GNU Affero General Public License v3** — teks lengkap di [LICENSE](LICENSE), pemberitahuan
pihak ketiga di [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), dan catatan fork di
[NOTICE.md](NOTICE.md). Sesuai AGPL, kode sumber versi ini tersedia di repo yang sama.
