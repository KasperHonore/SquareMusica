import { client } from './client.js';
import { isConnected, joinChannel, setChannelCache } from './voiceManager.js';
import { musicManager } from '../../core/musicManager.js';
import { logger } from '../../utils/logger.js';

/**
 * Voice channels of the guild with at least one non-bot member in them.
 * Read from the voice-state cache (GuildVoiceStates intent), sorted like the
 * Discord channel list.
 * @param {import('discord.js').Guild} guild
 * @returns {{ id: string, name: string, members: number }[]}
 */
export function listOccupiedVoiceChannels(guild) {
  const counts = new Map();
  for (const state of guild.voiceStates.cache.values()) {
    if (!state.channelId) continue;
    if (state.id === client.user?.id || state.member?.user?.bot) continue;
    counts.set(state.channelId, (counts.get(state.channelId) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, members]) => ({ channel: guild.channels.cache.get(id), members }))
    .filter(({ channel }) => channel?.isVoiceBased())
    .sort((a, b) => a.channel.rawPosition - b.channel.rawPosition)
    .map(({ channel, members }) => ({ id: channel.id, name: channel.name, members }));
}

async function join(channel) {
  await joinChannel(channel);
  musicManager.setGuildId(channel.guild.id);
  setChannelCache(channel.guild.id, channel);
  musicManager.emitVoiceContext();
  musicManager.emitState();
}

/**
 * Make sure the bot is in a voice channel before web playback starts.
 *
 * Order: already connected → the channel picked by the user (channelId) → the
 * web user's own voice channel → the only occupied channel. With several
 * occupied channels the caller gets the list to let the user pick.
 *
 * @param {{ discordId?: string|null, channelId?: string|null }} options
 * @returns {Promise<{ ok: true } | { choose: { id: string, name: string, members: number }[] } | { error: string }>}
 */
export async function ensureVoiceForPlayback({ discordId, channelId } = {}) {
  const guildId = musicManager.guildId || process.env.GUILD_ID;
  if (isConnected(guildId)) return { ok: true };

  if (!client.isReady()) {
    return { error: 'Bot is still starting up. Please wait a moment and try again.' };
  }
  if (!guildId) return { error: 'Server is not configured with a target guild.' };

  try {
    const guild = await client.guilds.fetch(guildId);

    if (channelId) {
      const channel = guild.channels.cache.get(String(channelId));
      if (!channel?.isVoiceBased()) return { error: 'That voice channel does not exist.' };
      await join(channel);
      return { ok: true };
    }

    if (discordId) {
      const member = await guild.members.fetch(discordId).catch(() => null);
      if (member?.voice?.channel) {
        await join(member.voice.channel);
        return { ok: true };
      }
    }

    const occupied = listOccupiedVoiceChannels(guild);
    if (occupied.length === 0) {
      return { error: 'Nobody is in a voice channel. Join one in Discord first.' };
    }
    if (occupied.length === 1) {
      await join(guild.channels.cache.get(occupied[0].id));
      return { ok: true };
    }
    return { choose: occupied };
  } catch (err) {
    logger.error('[AutoJoin] Voice join failed:', err);
    return { error: 'Failed to join the voice channel. Please try again.' };
  }
}
