import { MessageFlags } from 'discord.js';
import { joinChannel, leaveChannel, getConnection, setChannelCache } from '../voiceManager.js';
import { musicManager } from '../../../core/musicManager.js';
import { logger } from '../../../utils/logger.js';

export async function handleJoin(interaction) {
  // Fetch the guild and member to get current voice state
  const guild = await interaction.client.guilds.fetch(interaction.guildId);
  const member = await guild.members.fetch(interaction.user.id);
  const voiceChannel = member.voice?.channel;

  if (!voiceChannel) {
    return interaction.reply({
      content: 'You need to be in a voice channel!',
      flags: MessageFlags.Ephemeral
    });
  }

  try {
    await interaction.deferReply();
    await joinChannel(voiceChannel);
    musicManager.setGuildId(interaction.guildId);
    setChannelCache(interaction.guildId, voiceChannel);
    musicManager.emitVoiceContext();
    musicManager.emitState();
    await interaction.editReply(`Joined **${voiceChannel.name}**`);
  } catch (error) {
    logger.error('Join error:', error);
    await interaction.editReply('Failed to join voice channel.');
  }
}

export async function handleLeave(interaction) {
  const connection = getConnection(interaction.guildId);

  if (!connection) {
    return interaction.reply({
      content: "I'm not in a voice channel!",
      flags: MessageFlags.Ephemeral
    });
  }

  leaveChannel(interaction.guildId);
  setChannelCache(interaction.guildId, null);
  musicManager.stop();
  musicManager.emitVoiceContext();
  musicManager.emitState();
  await interaction.reply('Left the voice channel.');
}
