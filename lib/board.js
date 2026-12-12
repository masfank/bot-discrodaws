"use strict";

/**
 * lib/board.js
 *
 * Board gabungan untuk SATU channel announcement: status handler + leaderboard
 * dalam satu pesan Components V2. Menggantikan dua pesan terpisah (board status
 * + embed ranking) menjadi satu card.
 *
 * Padat:
 *   - satu baris per handler (bukan dua baris per handler)
 *   - ranking ditulis sebagai chip sebaris, bukan blok 2 baris per orang
 *   - semua blok digabung jadi SATU TextDisplay per bagian (hemat separator)
 *
 * Batas keras Discord: content TextDisplay 1..4000 karakter, dan total pesan
 * V2 rampung di bawah 40 komponen. Karena itu isi dipangkas dengan urutan
 * handler dalam grup (sisa slot paling sedikit dulu), dan ranking dibatasi.
 */

const { card, COLORS } = require("./card");
const { groupHandlers, resolveNote, legendLines } = require("./statusBoard");

/** Jumlah handler yang ditampilkan di bagian status. */
const STATUS_LIMIT = 20;
/** Jumlah baris ranking (chip sebaris). */
const RANK_LIMIT = 8;
const MEDALS = ["🥇", "🥈", "🥉"];
/** Batas aman panjang satu blok teks (Discord: 4000). */
const BLOCK_LIMIT = 3900;

/**
 * Bangun payload V2 board announcement gabungan (status + ranking).
 *
 * @param {Record<string, object>} handlers hasil handler.getAllHandlers()
 * @param {{emoji?: Record<string, string>, note?: string, ephemeral?: boolean}} [opts]
 * @returns {{components: import('discord.js').ContainerBuilder[], flags: number}}
 */
function buildBoard(handlers, opts = {}) {
    const groups = groupHandlers(handlers, opts.emoji);
    const total = groups.reduce((n, g) => n + g.entries.length, 0);
    const note = resolveNote(opts.note);
    const ephemeral = Boolean(opts.ephemeral);

    if (total === 0) {
        const lines = ["Belum ada handler yang terdaftar."];
        if (note) lines.push(note);
        return card({
            heading: "## 📊 Handler & Ranking",
            thumbnail: opts.thumbnail,
            lines,
            footer: "AIO Helper • status & ranking handler",
            color: COLORS.muted,
            ephemeral
        });
    }

    const lines = [];

    // ── Bagian 1: status handler (satu baris per handler) ──
    const statusBlock = buildStatusBlock(groups);
    if (statusBlock) lines.push(statusBlock);

    // ── Bagian 2: ranking (chip sebaris) ──
    const rankBlock = buildRankBlock(handlers);
    if (rankBlock) lines.push(rankBlock);

    // ── Bagian 3: keterangan tanda (legend) ──
    const legend = legendLines(groups);
    if (legend.length > 0) lines.push(legend.join("\n"));

    // Catatan cara baca status, di blok terpisah paling bawah.
    if (note) lines.push(note);

    return card({
        heading: "## 📊 Handler & Ranking",
        thumbnail: opts.thumbnail,
        lines,
        footer: `AIO Helper • ${total} handler terdaftar`,
        color: COLORS.primary,
        ephemeral
    });
}

/**
 * Blok status: ringkasan hitungan, lalu satu baris per handler.
 * @param {Array} groups hasil groupHandlers()
 * @returns {string} "" kalau tidak ada handler
 */
function buildStatusBlock(groups) {
    // Ringkasan: label + hitungan, biar angkanya jelas bukan cuma emoji.
    const summary = groups
        .filter(g => g.entries.length > 0)
        .map(g => `${g.emoji} **${g.label} ${g.entries.length}**`)
        .join("  ·  ");

    const rows = [];
    let shown = 0;
    let hidden = 0;

    for (const group of groups) {
        if (group.entries.length === 0) continue;

        for (const entry of group.entries) {
            if (shown >= STATUS_LIMIT) {
                hidden++;
                continue;
            }
            rows.push(entryLine(group.emoji, entry));
            shown++;
        }
    }

    if (hidden > 0) rows.push(`-# +${hidden} handler lainnya`);

    return [summary, ...rows].join("\n").slice(0, BLOCK_LIMIT);
}

/**
 * Satu baris per handler: emoji grup, mention, slot (inline code biar
 * angkanya menonjol), layanan.
 * Contoh: `🟢 <@123> · `0/2` · PTHT / PNB`
 */
function entryLine(groupEmoji, entry) {
    const services = entry.services.length > 0
        ? entry.services.join(" / ")
        : "—";
    return `${groupEmoji} <@${entry.userId}> · \`${entry.current}/${entry.max}\` · ${services}`;
}


/**
 * Blok ranking: chip sebaris per peringkat.
 * Contoh: `🥇 <@123> 30 · 🥈 <@456> 12 · …`
 * @param {Record<string, object>} handlers
 * @returns {string} "" kalau tidak ada handler
 */
function buildRankBlock(handlers) {
    const sorted = Object.entries(handlers || {})
        .map(([userId, data]) => ({ userId, totalDone: Number(data && data.totalDone) || 0 }))
        .sort((a, b) => b.totalDone - a.totalDone);

    if (sorted.length === 0) return "";

    const shown = sorted.slice(0, RANK_LIMIT);
    const chips = shown.map((h, i) => {
        const rank = MEDALS[i] || `\`#${i + 1}\``;
        return `${rank} <@${h.userId}> **${h.totalDone}**`;
    });

    // Rank line dipisah sep per baris supaya tidak terlalu lebar di HP.
    const head = "**🏆 Ranking Job**";
    const rest = sorted.length - shown.length;
    const body = chips.join(" · ");
    const tail = rest > 0 ? `\n-# +${rest} handler lainnya` : "";

    return `${head}\n${body}${tail}`.slice(0, BLOCK_LIMIT);
}

module.exports = { buildBoard, STATUS_LIMIT, RANK_LIMIT, MEDALS };
