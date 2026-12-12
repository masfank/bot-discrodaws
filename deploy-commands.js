/**
 * deploy-commands.js — daftarkan slash command ke Discord.
 *
 * Dipakai dua cara:
 *   1. Manual:  node deploy-commands.js
 *   2. Otomatis saat mode host Android (index.js memanggilnya sekali di start
 *      supaya user tidak perlu akses terminal).
 */
require("dotenv").config();
const { REST, Routes, SlashCommandBuilder, ChannelType } = require("discord.js");
const config = require("./Data/config");

// Discord membatasi 25 pilihan per option. Batas max job di aplikasi 10, jadi
// aman. Pilihan /done dibuat mengikuti batas dari admin panel supaya handler
// bisa memilih job ke-3, ke-4, dst. setelah batasnya dinaikkan.
const MAX_JOB_LIMIT = config.HARD_MAX_JOB;

/** Pilihan "Job 1..N" mengikuti batas yang aktif di config. */
function jobChoices() {
    const limit = Math.min(config.getMaxJobLimit(), MAX_JOB_LIMIT);
    return Array.from({ length: limit }, (_, i) => ({
        name: `Job ${i + 1}`,
        value: i + 1
    }));
}

// deploy-commands bisa dijalankan mandiri (tanpa index.js), jadi config perlu
// dimuat sendiri. Kalau sudah dimuat, loadConfig() aman dipanggil ulang.
config.loadConfig();

const commands = [
    // /help tanpa input
    new SlashCommandBuilder()
        .setName("help")
        .setDescription("Show command list."),

    // /join dengan 2 input
    new SlashCommandBuilder()
        .setName("join")
        .setDescription("Join as handler")
        .addIntegerOption(option =>
            option.setName("job")
                .setDescription("How Many Job You Can Do Maks Job 2.")
                .setRequired(true)
        )
        .addStringOption(option =>
            option.setName("ready_job")
                .setDescription("What Jobs Are Available ? [ Example : PTHT / PNB / ETC ]")
                .setRequired(true)
        ),

    // /leave tanpa input
    new SlashCommandBuilder()
        .setName("leave")
        .setDescription("Done Leave/Not Ready."),

    // /take dengan 4 input
    new SlashCommandBuilder()
        .setName("take")
        .setDescription("Take Job")
        .addStringOption(option =>
            option.setName("order")
                .setDescription("What Customer Orders ?")
                .setRequired(true)
        )
        .addStringOption(option =>
            option.setName("how_many")
                .setDescription("How Many Times Or How Many Hours")
                .setRequired(true)
        )
        .addStringOption(option =>
            option.setName("world")
                .setDescription("Name World :")
                .setRequired(true)
        )
        .addUserOption(option =>
            option
                .setName("customer")
                .setDescription("Tag Account Customer")
                .setRequired(true)
        ),

    // /done dengan 2 input wajib
    new SlashCommandBuilder()
        .setName("done")
        .setDescription("Done job")
        .addIntegerOption(option =>
            option.setName("job")
                .setDescription("Select Completed Jobs.")
                .setRequired(true)
                .addChoices(...jobChoices())
        )
        .addAttachmentOption(option =>
            option.setName("proof")
                .setDescription("Upload A Photo Of Proof Of Job Completion.")
                .setRequired(true)
        ),

    // /status tanpa input
    new SlashCommandBuilder()
        .setName("status")
        .setDescription("Check status handler"),

    // /rangking tanpa input
    new SlashCommandBuilder()
        .setName("ranking")
        .setDescription("See Rank Handler"),


    // /review untuk buyer setelah jasa selesai (/done)
    new SlashCommandBuilder()
        .setName("review")
        .setDescription("Review jasa yang sudah selesai")
        .addIntegerOption(option =>
            option.setName("rating")
                .setDescription("Rating 1-5 bintang")
                .setRequired(true)
                .addChoices(
                    { name: "⭐⭐⭐⭐⭐ (5)", value: 5 },
                    { name: "⭐⭐⭐⭐ (4)", value: 4 },
                    { name: "⭐⭐⭐ (3)", value: 3 },
                    { name: "⭐⭐ (2)", value: 2 },
                    { name: "⭐ (1)", value: 1 }
                )
        )
        .addStringOption(option =>
            option.setName("comment")
                .setDescription("Komentar / pengalaman kamu")
                .setRequired(true)
                .setMaxLength(500)
        )
        .addUserOption(option =>
            option.setName("handler")
                .setDescription("Handler yang direview (opsional, default pesanan terakhir)")
                .setRequired(false)
        ),

    // /afk untuk set status AFK beserta alasan
    new SlashCommandBuilder()
        .setName("afk")
        .setDescription("Set status AFK dengan alasan")
        .addStringOption(option =>
            option.setName("reason")
                .setDescription("Alasan AFK (opsional)")
                .setRequired(false)
                .setMaxLength(200)
        ),

    // /autopost dengan opsi channel target (owner-only di handler)
    new SlashCommandBuilder()
        .setName("autopost")
        .setDescription("Buka panel AutoPost")
        .addChannelOption(option =>
            option
                .setName("channel")
                .setDescription("Channel tempat panel AutoPost dipasang (default: channel ini)")
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false)
        ),
].map(cmd => cmd.toJSON());

/**
 * Kirim definisi command ke Discord.
 * @param {{quiet?: boolean}} opts
 * @returns {Promise<boolean>} true kalau berhasil
 */
async function deployCommands(opts = {}) {
    if (!process.env.TOKEN || !process.env.CLIENT_ID || !process.env.GUILD_ID) {
        if (!opts.quiet) {
            console.error("❌ Env belum lengkap. Butuh: TOKEN, CLIENT_ID, GUILD_ID");
        }
        return false;
    }

    const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);
    try {
        if (!opts.quiet) console.log("Deploying commands...");
        await rest.put(
            Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
            { body: commands }
        );
        console.log("✅ Semua commands berhasil di-deploy!");
        return true;
    } catch (err) {
        // Mode host: jangan hentikan bot hanya karena deploy gagal (mis. rate limit).
        console.error("❌ Deploy commands gagal:", err.message);
        return false;
    }
}

module.exports = { deployCommands, commands };

// Dijalankan langsung (bukan di-require) → mode CLI.
if (require.main === module) {
    deployCommands().then(ok => { if (!ok) process.exitCode = 1; });
}
