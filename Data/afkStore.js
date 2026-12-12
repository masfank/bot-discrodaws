"use strict";

/**
 * Data/afkStore.js — penyimpanan status AFK member per server.
 *
 * Disimpan di DATA_DIR/afk.json agar tetap awet saat restart / deploy Railway.
 */

const fs = require("fs");
const path = require("path");

const DATA_FILE_NAME = "afk.json";
const dataDir = process.env.DATA_DIR && process.env.DATA_DIR.trim() !== ""
    ? process.env.DATA_DIR
    : __dirname;
const STORE_PATH = path.join(dataDir, DATA_FILE_NAME);

const DEFAULT_REASON = "Sedang AFK";
const MAX_REASON_LENGTH = 200;

function ensureDataDir() {
    try {
        fs.mkdirSync(dataDir, { recursive: true });
    } catch (err) {
        if (err.code !== "EEXIST") console.error("ENSURE DATA DIR ERROR:", err);
    }
}

function loadStore() {
    try {
        const parsed = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

let cache = loadStore();

function saveStore() {
    try {
        ensureDataDir();
        fs.writeFileSync(STORE_PATH, JSON.stringify(cache, null, 2), "utf8");
    } catch (err) {
        console.error("SAVE AFK STORE ERROR:", err);
    }
}

function makeKey(guildId, userId) {
    return `${String(guildId)}:${String(userId)}`;
}

/**
 * Set status AFK untuk user di guild tertentu.
 * @param {string} guildId
 * @param {string} userId
 * @param {string} [reason]
 * @returns {{reason: string, since: number}}
 */
function setAfk(guildId, userId, reason) {
    const clean = typeof reason === "string" ? reason.trim().slice(0, MAX_REASON_LENGTH) : "";
    const entry = {
        reason: clean || DEFAULT_REASON,
        since: Date.now()
    };
    cache[makeKey(guildId, userId)] = entry;
    saveStore();
    return entry;
}

/**
 * Ambil status AFK user di guild tertentu (null jika tidak AFK).
 * @param {string} guildId
 * @param {string} userId
 * @returns {{reason: string, since: number}|null}
 */
function getAfk(guildId, userId) {
    return cache[makeKey(guildId, userId)] || null;
}

/**
 * Hapus status AFK user.
 * @param {string} guildId
 * @param {string} userId
 * @returns {{reason: string, since: number}|null} entry sebelumnya, atau null jika tidak AFK
 */
function clearAfk(guildId, userId) {
    const key = makeKey(guildId, userId);
    const prev = cache[key] || null;
    if (!prev) return null;
    delete cache[key];
    saveStore();
    return prev;
}

module.exports = {
    DEFAULT_REASON,
    MAX_REASON_LENGTH,
    setAfk,
    getAfk,
    clearAfk
};
