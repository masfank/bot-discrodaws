# AIO Helper — Discord Handler Bot

Discord bot untuk manajemen handler jasa (join, take job, done, status, ranking, review buyer, dan AFK) menggunakan [discord.js](https://discord.js.org/) v14, dilengkapi **admin panel web** untuk mengatur role/channel ID serta mengelola data handler tanpa edit kode.

---

## 🚀 Deploy ke Railway

1. Hubungkan repository ini ke project baru di [Railway](https://railway.com/).
2. Isi **Variables** di Railway:

| Variable | Keterangan |
|----------|------------|
| `TOKEN` | Token bot Discord |
| `CLIENT_ID` | Application ID bot |
| `GUILD_ID` | ID server Discord |
| `DATA_DIR` | `/data` |
| `ADMIN_PASSWORD` | Password login admin panel (buat yang kuat) |
| `AUTO_DEPLOY_COMMANDS` | `1` *(opsional — otomatis daftarkan slash commands saat bot start)* |

3. Klik kanan service → **Add Volume** → mount path `/data` *(agar data JSON tidak hilang saat redeploy)*.
4. **Settings → Networking → Generate Domain** untuk mengakses admin panel.
5. Di [Discord Developer Portal](https://discord.com/developers/applications) → aplikasi bot → **Bot** → **Privileged Gateway Intents**, aktifkan **Server Members Intent** agar bot bisa mendeteksi semua member pemilik role handler secara otomatis.
6. Jika `AUTO_DEPLOY_COMMANDS` tidak diisi `1`, daftarkan slash commands sekali saja:
   ```bash
   railway run node deploy-commands.js
   # atau dari lokal:
   npm run deploy-commands
   ```

---

## 📋 Daftar Command Discord

| Command | Fungsi | Akses |
|---------|--------|-------|
| `/join` | Daftar sebagai handler (isi max job & jenis layanan) | Handler role |
| `/take` | Ambil job dari customer | Handler role |
| `/done` | Tandai job selesai + upload bukti foto | Handler role |
| `/leave` | Keluar / set status tidak ready | Handler role |
| `/ranking` | Lihat leaderboard handler (ephemeral) | Handler role |
| `/status` | Cek status semua handler (ephemeral) | Semua orang |
| `/review` | Kirim rating (1–5) & komentar setelah jasa selesai | Buyer pesanan selesai |
| `/afk` | Set status AFK dengan alasan; otomatis memberi tahu saat di-mention | Semua orang |
| `/autopost` | Pasang panel AutoPost di channel | Owner / setup role |
| `/help` | Daftar command ringkas | Semua orang |

---

## ✨ Fitur Utama

- **📊 Announcement Board (Status & Ranking):** Satu pesan gabungan (Components V2) di channel announcement yang otomatis diperbarui setiap ada perubahan data handler (`/join`, `/take`, `/done`, `/leave`, edit/restore dari panel) serta auto-refresh berkala (default 5 menit, atur via `BOARD_REFRESH_MINUTES`).
- **👥 Auto-Detect Role Handler:** Member yang memiliki role handler otomatis terdaftar di board dan `/ranking` sebagai *Offline* sebelum menjalankan `/join`, serta sinkron real-time saat role ditambah atau dicabut.
- **⭐ Review Buyer (`/review`):** Setelah handler menjalankan `/done`, buyer bisa memberi rating & komentar sekali per pesanan (berlaku 30 hari). Hasil dikirim ke **Review Channel** (diatur di panel, atau otomatis mencari/membuat channel `⭐・review`).
- **💤 AFK (`/afk`):** Member yang sedang AFK otomatis dibantu dibalas dengan alasan AFK-nya saat di-mention orang lain, dan status AFK otomatis dicabut ketika ia mengirim pesan lagi.
- **🕊️ AutoPost Panel:** Panel Discord untuk user melakukan auto-post ke channel target.
- **⚙️ Admin Panel Web:**
  - Atur `Handler Role ID`, `Log Channel`, `Review Channel`, `Announcement Channel`, emoji status, catatan board, dan batas max job (`1–10`).
  - Lihat, edit, reset job, dan hapus data handler.
  - **Backup / Restore / Sync:** Download backup JSON, restore data saat pindah server, atau sync data dari leaderboard channel announcement.
  - **System Monitor:** Pantau uptime, RAM, CPU, ping Discord, dan live logs.

---

## 🛠️ Menjalankan Lokal

Butuh **Node.js >= 20** ([download](https://nodejs.org/)).

### Cara Cepat (Wizard)

```bash
sh setup.sh
```

*(Di Windows gunakan **Git Bash** atau **WSL**.)*

### Manual

```bash
npm install
copy .env.example .env   # Windows
# cp .env.example .env   # Linux/Mac
# Isi TOKEN, CLIENT_ID, GUILD_ID, ADMIN_PASSWORD; DATA_DIR dikosongkan di lokal
npm run deploy-commands  # sekali saja / saat daftar command berubah
npm start
```

Admin panel berjalan di `http://localhost:3000`.

### Tanpa Bot Discord (Uji Panel Web Saja)

```bash
node dev-admin.js        # http://localhost:3000, password dev: admin123
```

---

## 📱 Menjalankan di Android

- **APK Android (`android/`):** Menjalankan Node.js secara lokal di dalam aplikasi via `nodejs-mobile`. Lihat detailnya di [`android/README.md`](android/README.md).
- **Termux:**
  ```bash
  pkg update && pkg install nodejs-lts git
  termux-wake-lock
  git clone <repo-url> aio-helper && cd aio-helper
  sh setup.sh
  ```

---

## 🗑️ Menghapus Semua Slash Command

```bash
npm run delete-commands
```

---

## 📌 Catatan Keamanan & Deploy

- Data runtime (`handlerData.json`, `config.json`, `reviews.json`, `afk.json`, dll.) disimpan di `DATA_DIR` (di Railway pakai `/data` dengan Volume agar persisten).
- Bot memerlukan izin **Send Messages** & **Manage Messages** di channel announcement, serta **Manage Channels** jika ingin bot membuat channel `⭐・review` secara otomatis.
- Domain Railway dan link tunnel bersifat publik — gunakan `ADMIN_PASSWORD` yang kuat dan jangan dibagikan sembarangan.
- Jika token bot pernah bocor, segera **Reset Token** di [Discord Developer Portal](https://discord.com/developers/applications) → **Bot** → **Reset Token**.
