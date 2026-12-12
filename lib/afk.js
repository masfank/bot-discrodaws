"use strict";

/**
 * lib/afk.js — handler event messageCreate untuk fitur AFK.
 *
 * 1. Jika pengirim pesan sedang AFK → cabut status AFK & sambut kembali.
 * 2. Jika pesan me-mention user yang sedang AFK → balas dengan alasan & waktu AFK.
 */

const afkStore = require("../Data/afkStore");
const { card, ago, COLORS } = require("./card");

/**
 * Proses pesan masuk untuk auto-unAFK dan notifikasi mention AFK.
 * @param {import("discord.js").Message} message
 */
async function handleAfkMessage(message) {
    if (!message || !message.guild || !message.author || message.author.bot) return;

    const guildId = message.guild.id;
    const authorId = message.author.id;

    // 1. Cabut status AFK pengirim jika dia kembali mengirim pesan.
    const selfAfk = afkStore.clearAfk(guildId, authorId);
    if (selfAfk) {
        const welcome = card({
            lines: [`👋 Selamat datang kembali ${message.author}, status AFK kamu sudah dicabut (AFK sejak ${ago(selfAfk.since)}).`],
            color: COLORS.success
        });
        await message.reply({
            ...welcome,
            allowedMentions: { parse: [], repliedUser: false }
        }).catch(() => null);
    }

    // 2. Cek apakah pesan me-mention member yang sedang AFK.
    const mentioned = message.mentions && message.mentions.users;
    if (!mentioned || mentioned.size === 0) return;

    const afkLines = [];
    const seen = new Set();

    for (const user of mentioned.values()) {
        if (!user || user.bot || user.id === authorId || seen.has(user.id)) continue;
        seen.add(user.id);

        const entry = afkStore.getAfk(guildId, user.id);
        if (!entry) continue;

        afkLines.push(`💤 <@${user.id}> sedang AFK (${ago(entry.since)})\n> **Alasan:** ${entry.reason}`);
    }

    if (afkLines.length === 0) return;

    const notice = card({
        lines: afkLines,
        color: COLORS.warning
    });

    await message.reply({
        ...notice,
        allowedMentions: { parse: [], repliedUser: false }
    }).catch(() => null);
}

module.exports = { handleAfkMessage };
