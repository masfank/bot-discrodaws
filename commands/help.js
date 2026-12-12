const { card, COLORS } = require("../lib/card");

// Satu blok teks, satu baris per command — ringkas, gampang discan.
const HELP_TEXT = [
    "**/join** `max_job` `ready_job` — daftar jadi handler",
    "**/leave** — keluar dari status handler",
    "**/take** `order` `how_many` `world` `customer` — ambil job",
    "**/done** `job` `bukti` — selesaikan job + upload bukti",
    "**/status** — status semua handler",
    "**/ranking** — leaderboard handler",
    "**/review** `rating` `comment` `[handler]` — review jasa yang sudah selesai (buyer)",
    "**/afk** `[reason]` — set status AFK (otomatis dicabut saat chat lagi)",
    "**/autopost** `[channel]` — buka panel AutoPost",
    "**/help** — daftar command"
].join("\n");

module.exports = {
    name: "help",
    description: "Show command list",

    async execute(interaction) {
        const payload = card({
            heading: "## 📋 AIO Helper — Commands",
            thumbnail: interaction.client.user.displayAvatarURL({ extension: "png", size: 128 }),
            lines: [HELP_TEXT],
            footer: "AIO Helper • /help",
            color: COLORS.primary
        });

        try {
            await interaction.reply(payload);
        } catch (error) {
            console.error("❌ HELP ERROR:", error);
        }
    }
};
