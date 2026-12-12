"use strict";

/**
 * admin/handlerBoard.js
 *
 * Mesin "Announcement Board": SATU pesan Components V2 di channel announcement
 * yang berisi gabungan status handler + leaderboard, di-EDIT setiap data
 * handler berubah.
 *
 * Pola:
 *   - pesan disimpan lewat messageId
 *   - pesan legacy (content/embeds terisi) tidak bisa di-edit jadi V2 →
 *     dihapus lalu dikirim ulang
 *   - pesan hilang / id tidak valid (mis. setelah restore backup dari server
 *     lain) → otomatis kirim pesan baru
 *
 * Rate limit Discord untuk edit pesan ~5 per 5 detik, jadi dipakai dua lapis:
 *   - DEBOUNCE_MS   : kumpulkan perubahan beruntun (mis. /take lalu /done)
 *   - MIN_INTERVAL  : jarak minimum antar-edit
 */

const { MessageFlags, PermissionFlagsBits } = require("discord.js");

const handler = require("../Data/handlerData");
const config = require("../Data/config");
const { buildBoard } = require("../lib/board");

const DEBOUNCE_MS = 2500;
const MIN_INTERVAL_MS = 5000;

// ── Auto-refresh berkala ─────────────────────────────────────────────────
// Board dipublikasikan ulang tiap BOARD_REFRESH_MINUTES (default 5) meski
// tidak ada perubahan data — menjaga tampilan tetap segar (mis. setelah
// restore backup / id pesan berubah manual) tanpa menunggu event.
const DEFAULT_REFRESH_MINUTES = 5;
const MIN_REFRESH_MINUTES = 1;

function refreshIntervalMs() {
    const raw = Number(process.env.BOARD_REFRESH_MINUTES);
    const minutes = Number.isInteger(raw) && raw >= MIN_REFRESH_MINUTES
        ? raw
        : DEFAULT_REFRESH_MINUTES;
    return minutes * 60 * 1000;
}

let discordClient = null;
let timer = null;        // debounce publish
let refreshTimer = null; // auto-refresh berkala
let lastPublishAt = 0;
let lastError = null;
let running = false;   // publish sedang berjalan
let queued = false;    // ada permintaan lain saat publish berjalan

let dirtyWhileOffline = false; // ada perubahan saat bot belum ready

/**
 * Simpan referensi discord client (dipanggil dari index.js setelah login).
 *
 * Sekalian menangani startup race: `client.login()` bisa resolve SEBELUM
 * event READY, jadi publish yang dijalankan langsung setelahnya bisa gagal
 * diam-diam (`isReady() === false`) dan board tampak "tidak pernah update".
 * Di sini publish awal + auto-refresh dijadwalkan pada `clientReady` —
 * dipanggil langsung kalau client ternyata sudah ready.
 */
function setClient(client) {
    discordClient = client;
    if (!client) return;

    const onReady = async () => {
        // Sinkronkan semua pemilik role handler di server saat bot siap,
        // sebelum publish awal board announcement.
        if (client.guilds && client.guilds.cache) {
            for (const [, g] of client.guilds.cache) {
                await handler.syncGuildRoleHandlers(g, { force: true, notify: false }).catch(() => null);
            }
        }

        // Ada perubahan yang tertahan saat offline → flush sekarang.
        if (dirtyWhileOffline) {
            dirtyWhileOffline = false;
            publishNow().catch(err =>
                console.warn("⚠️ Board gagal flush setelah ready:", err.message));
        } else {
            publishNow({ silent: true }).catch(() => null);
        }
        // Auto-refresh SELALU dinyalakan di sini — tidak tergantung sukses
        // publish pertama (channel bisa saja belum diatur saat itu).
        startAutoRefresh();
    };

    if (client.isReady()) onReady();
    else client.once("clientReady", onReady);
}

/**
 * Mulai auto-refresh berkala. Aman dipanggil ulang (timer lama diganti).
 * Interval diambil dari env BOARD_REFRESH_MINUTES (default 5 menit).
 */
function startAutoRefresh() {
    stopAutoRefresh();
    refreshTimer = setInterval(() => {
        // Diam kalau board tidak aktif / bot belum siap — publishNow()
        // sendiri sudah no-op rapi untuk kedua kasus itu.
        publishNow({ silent: true }).catch(() => null);
    }, refreshIntervalMs());
    // Jangan tahan proses tetap hidup hanya karena timer ini.
    if (typeof refreshTimer.unref === "function") refreshTimer.unref();
    console.log(`⏰ Board announcement auto-refresh tiap ${refreshIntervalMs() / 60000} menit.`);
}

/** Hentikan auto-refresh (dipakai test & sebelum timer baru). */
function stopAutoRefresh() {
    if (refreshTimer) {
        clearInterval(refreshTimer);
        refreshTimer = null;
    }
}


/**
 * Daftarkan ulang slash command ke Discord.
 *
 * Diperlukan karena pilihan /done ("Job 1..N") dibangun saat deploy. Kalau
 * admin menaikkan batas max job dari panel, Discord masih menyimpan pilihan
 * lama sampai command di-deploy ulang. Return false kalau bot belum online.
 *
 * @returns {Promise<boolean>}
 */
async function redeployCommands() {
    if (!discordClient) return false;
    try {
        const ok = await require("../deploy-commands").deployCommands({ quiet: true });
        if (ok) console.log("🔁 Slash command di-deploy ulang (batas max job berubah).");
        return ok;
    } catch (err) {
        console.error("❌ Deploy ulang command gagal:", err.message);
        return false;
    }
}

/** Channel target: kolom handlerData dulu, lalu config admin panel. */
function resolveChannelId() {
    return handler.getAnnouncementChannel() || config.getConfig().announcementChannelId || null;
}

/**
 * Status board untuk dibaca admin panel.
 * @returns {{channelId: string|null, messageId: string|null, active: boolean, lastPublishAt: number, lastError: string|null}}
 */
function getState() {
    const messageId = handler.getAnnouncementMessage();
    return {
        channelId: resolveChannelId(),
        messageId,
        active: Boolean(resolveChannelId() && messageId),
        lastPublishAt,
        lastError
    };
}

/** Payload board dari data handler saat ini (thumbnail: avatar bot). */
function buildPayload() {
    const thumbnail = discordClient?.user
        ? discordClient.user.displayAvatarURL({ extension: "png", size: 128 })
        : undefined;
    return buildBoard(handler.getAllHandlers(), {
        emoji: config.getStatusEmoji(),
        note: config.getStatusNoteForBoard(),
        thumbnail
    });
}

/**
 * Kirim pesan board baru lalu simpan id-nya.
 * @param {import('discord.js').TextChannel} channel
 */
async function sendNew(channel) {
    const payload = buildPayload();
    const msg = await channel.send({
        ...payload,
        allowedMentions: { parse: [] } // jangan ping semua handler tiap publish
    });
    handler.setAnnouncementMessage(msg.id);
    return msg.id;
}

/**
 * Publish/re-edit board sekarang juga.
 *
 * @param {{silent?: boolean}} [opts] silent: jangan log error (dipakai saat start)
 * @returns {Promise<{ok: boolean, messageId?: string, error?: string}>}
 */
async function publishNow(opts = {}) {
    const silent = Boolean(opts.silent);

    const channelId = resolveChannelId();
    if (!channelId) {
        lastError = null;
        return { ok: false, error: "Channel status belum diatur." };
    }
    if (!discordClient || !discordClient.isReady()) {
        lastError = "Bot belum login.";
        if (!silent) console.warn("⚠️ Status board: bot belum siap, publish dilewati.");
        return { ok: false, error: "Bot belum login." };
    }

    // Hindari publish bertumpuk (mis. tombol admin ditekan saat debounce jalan).
    if (running) {
        queued = true;
        return { ok: false, error: "Publish sedang berjalan." };
    }
    running = true;

    try {
        const channel = await discordClient.channels.fetch(channelId).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            lastError = "Channel status tidak ditemukan atau bukan channel teks.";
            if (!silent) console.warn(`⚠️ Status board: ${lastError} (${channelId})`);
            return { ok: false, error: lastError };
        }

        // Cek izin sebelum menyentuh pesan, supaya error-nya jelas.
        const me = channel.guild ? channel.guild.members.me : null;
        const perms = me ? channel.permissionsFor(me) : null;
        const canSend = perms ? perms.has(PermissionFlagsBits.SendMessages) : true;
        if (!canSend) {
            lastError = `Bot tidak punya izin kirim pesan di #${channel.name || channelId}.`;
            if (!silent) console.warn(`⚠️ Status board: ${lastError}`);
            return { ok: false, error: lastError };
        }

        // Sinkronkan member pemegang role handler sebelum menyusun board.
        // Tombol manual (!silent) memaksa scan ulang ke Discord tanpa menunggu TTL cache.
        if (channel.guild) {
            await handler.syncGuildRoleHandlers(channel.guild, {
                force: !silent,
                notify: false
            }).catch(() => null);
        }

        const payload = buildPayload();
        const messageId = handler.getAnnouncementMessage();

        let message = null;
        if (messageId) {
            message = await channel.messages.fetch(messageId).catch(() => null);
        }

        let finalId;

        if (!message) {
            finalId = await sendNew(channel);
        } else if (message.content || message.embeds.length > 0) {
            // Pesan lama (embed/teks biasa) tidak bisa diedit jadi V2 — Discord
            // menolak campuran legacy field dengan Components V2.
            await message.delete().catch(() => null);
            finalId = await sendNew(channel);
        } else {
            try {
                await message.edit({ ...payload, allowedMentions: { parse: [] } });
                finalId = message.id;
            } catch (err) {
                // Mis. pesan sudah dihapus manual / izin edit dicabut → kirim baru.
                console.warn("⚠️ Status board: edit gagal, kirim pesan baru:", err.message);
                finalId = await sendNew(channel);
            }
        }

        lastPublishAt = Date.now();
        lastError = null;
        return { ok: true, messageId: finalId };

    } catch (err) {
        lastError = err.message || String(err);
        if (!silent) console.error("❌ Status board publish gagal:", err);
        return { ok: false, error: lastError };
    } finally {
        running = false;
        if (queued) {
            queued = false;
            scheduleNext(DEBOUNCE_MS);
        }
    }
}

/** Jadwalkan publish setelah DEBOUNCE_MS, tanpa menumpuk timer. */
function scheduleNext(delay) {
    if (timer) return;
    timer = setTimeout(() => {
        timer = null;
        publishNow().catch(() => null);
    }, Math.max(0, delay));
    // Jangan tahan proses tetap hidup hanya karena board (penting untuk CLI).
    if (typeof timer.unref === "function") timer.unref();
}

/**
 * Tandai data handler berubah → publish dijadwalkan.
 * No-op total kalau fitur belum diaktifkan, jadi aman dipanggil dari
 * semua fungsi mutasi handlerData.
 */
function markDirty() {
    if (!resolveChannelId()) return;

    // Bot belum ready (mis. perubahan masuk saat masih login): JANGAN buang —
    // tandai, nanti di-flush oleh handler clientReady di setClient().
    if (!discordClient || !discordClient.isReady()) {
        dirtyWhileOffline = true;
        return;
    }

    const since = Date.now() - lastPublishAt;
    const wait = since < MIN_INTERVAL_MS ? MIN_INTERVAL_MS - since : DEBOUNCE_MS;
    scheduleNext(wait);
}

/**
 * Cabut board: hapus pesan di channel lalu lupakan id-nya.
 * @returns {Promise<{ok: boolean, deleted: boolean, error?: string}>}
 */
async function detach() {
    const channelId = resolveChannelId();
    const messageId = handler.getAnnouncementMessage();

    if (timer) {
        clearTimeout(timer);
        timer = null;
    }
    stopAutoRefresh();

    handler.setAnnouncementMessage(null);

    if (!channelId || !messageId || !discordClient || !discordClient.isReady()) {
        return { ok: true, deleted: false };
    }

    try {
        const channel = await discordClient.channels.fetch(channelId).catch(() => null);
        if (!channel || !channel.isTextBased()) return { ok: true, deleted: false };

        const message = await channel.messages.fetch(messageId).catch(() => null);
        if (!message) return { ok: true, deleted: false };

        await message.delete().catch(() => null);
        lastPublishAt = 0;
        lastError = null;
        return { ok: true, deleted: true };
    } catch (err) {
        lastError = err.message || String(err);
        return { ok: false, deleted: false, error: lastError };
    }
}

module.exports = {
    setClient,
    startAutoRefresh,
    stopAutoRefresh,
    redeployCommands,
    markDirty,
    publishNow,
    detach,
    getState,
    DEBOUNCE_MS,
    MIN_INTERVAL_MS,
    DEFAULT_REFRESH_MINUTES,
    MessageFlags
};
