const afkStore = require("../Data/afkStore");
const { card, ago, COLORS } = require("../lib/card");

module.exports = {
    name: "afk",
    description: "Set status AFK dengan alasan",

    async execute(interaction) {
        try {
            if (!interaction.guild) {
                return interaction.reply({
                    content: "❌ Command ini hanya bisa dipakai di server.",
                    flags: 64
                });
            }

            const reason = interaction.options.getString("reason") || "";
            const entry = afkStore.setAfk(interaction.guild.id, interaction.user.id, reason);

            const payload = card({
                heading: "## 💤 Status AFK Aktif",
                thumbnail: interaction.user.displayAvatarURL({ extension: "png", size: 128 }),
                fields: [
                    { label: "👤 User", value: `${interaction.user}` },
                    { label: "📝 Alasan", value: entry.reason },
                    { label: "⏰ Sejak", value: ago(entry.since) }
                ],
                footer: "AIO Helper • AFK otomatis dicabut saat kamu mengirim pesan",
                color: COLORS.warning
            });

            await interaction.reply({
                ...payload,
                allowedMentions: { parse: [] }
            });
        } catch (error) {
            console.error("❌ AFK ERROR:", error);
            try {
                if (interaction.deferred || interaction.replied) {
                    await interaction.editReply({ content: "❌ System error occurred." });
                } else {
                    await interaction.reply({ content: "❌ System error occurred.", flags: 64 });
                }
            } catch (replyErr) {
                console.error("❌ Gagal kirim balasan error /afk:", replyErr);
            }
        }
    }
};
