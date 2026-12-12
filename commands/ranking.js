const handler = require("../Data/handlerData");
const guard = require("../lib/guard");
const { buildLeaderboard } = require("../lib/leaderboard");

module.exports = {
    name: "ranking",
    description: "Show LeaderBoard Handler",

    async execute(interaction) {
        try {
            await interaction.deferReply({ flags: 64 });
            if (!interaction.guild) {
                return interaction.editReply({
                    content: "❌ Command ini hanya bisa digunakan di server."
                });
            }

            // Guard: khusus handler (superuser selalu lolos).
            if (!(await guard.requireHandler(interaction))) return;

            // Sinkronkan pemegang role handler dari server agar member ber-role
            // langsung muncul walau belum pernah menjalankan /join.
            await handler.syncGuildRoleHandlers(interaction.guild, { notify: true }).catch(() => null);

            // Leaderboard permanent ada di board announcement gabungan
            // (admin/handlerBoard.js). /ranking cukup menampilkan preview
            // ephemeral untuk dirinya sendiri, tanpa menulis pesan baru.
            const payload = buildLeaderboard(handler.getAllHandlers(), {
                ephemeral: true
            });

            await interaction.editReply(payload);

        } catch (error) {
            console.error("❌ RANKING ERROR:", error);
            try {
                if (interaction.deferred || interaction.replied) {
                    await interaction.editReply({ content: "❌ Terjadi error pada sistem." });
                } else {
                    await interaction.reply({ content: "❌ Terjadi error pada sistem.", flags: 64 });
                }
            } catch (replyErr) {
                console.error("❌ Gagal kirim balasan error /ranking:", replyErr);
            }
        }
    }
};
