const handler = require("../Data/handlerData");
const config = require("../Data/config");
const { buildStatusBoard } = require("../lib/statusBoard");

module.exports = {
    name: "status",
    description: "Check all handler status",

    async execute(interaction) {
        try {
            if (!interaction.guild) {
                return interaction.reply({
                    content: "❌ Command ini hanya bisa digunakan di server.",
                    flags: 64
                });
            }

            await interaction.deferReply({ flags: 64 });

            // Sinkronkan pemegang role handler dari server agar member ber-role
            // langsung terdeteksi sebagai Offline sebelum mereka /join.
            await handler.syncGuildRoleHandlers(interaction.guild, { notify: true }).catch(() => null);

            // Builder yang sama dipakai board announcement (admin/handlerBoard.js),
            // jadi tampilan /status dan board selalu konsisten — termasuk emoji
            // grup yang dicustom dari admin panel.
            const payload = buildStatusBoard(handler.getAllHandlers(), {
                ephemeral: true,
                emoji: config.getStatusEmoji(),
                note: config.getStatusNoteForBoard()
            });

            await interaction.editReply({
                components: payload.components,
                flags: payload.flags
            });

        } catch (error) {
            console.error("STATUS ERROR:", error);

            try {
                if (interaction.replied) {
                    await interaction.followUp({ content: "❌ Terjadi error pada sistem.", flags: 64 });
                } else if (interaction.deferred) {
                    await interaction.editReply({ content: "❌ Terjadi error pada sistem." });
                } else {
                    await interaction.reply({ content: "❌ Terjadi error pada sistem.", flags: 64 });
                }
            } catch (replyErr) {
                console.error("❌ Gagal kirim balasan error /status:", replyErr);
            }
        }
    }
};
