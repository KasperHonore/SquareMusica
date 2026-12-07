import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/core/musicManager.js', () => ({
  musicManager: {
    guildId: 'g1',
    setGuildId: vi.fn(),
    emitVoiceContext: vi.fn(),
    emitState: vi.fn()
  }
}));
vi.mock('../../src/transports/discord/voiceManager.js', () => ({
  isConnected: vi.fn(() => false),
  joinChannel: vi.fn(async () => ({})),
  setChannelCache: vi.fn()
}));
vi.mock('../../src/transports/discord/client.js', () => ({
  client: { isReady: vi.fn(() => true), user: { id: 'bot' }, guilds: { fetch: vi.fn() } }
}));
vi.mock('../../src/utils/logger.js', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

import { ensureVoiceForPlayback } from '../../src/transports/discord/autoJoin.js';
import { client } from '../../src/transports/discord/client.js';
import { isConnected, joinChannel } from '../../src/transports/discord/voiceManager.js';

function voiceChannel(id, rawPosition) {
  return { id, name: `ch-${id}`, rawPosition, isVoiceBased: () => true, guild: { id: 'g1' } };
}

function makeGuild({ states = [], userChannel = null } = {}) {
  const channels = new Map(
    [voiceChannel('a', 2), voiceChannel('b', 1), voiceChannel('c', 3)].map((c) => [c.id, c])
  );
  return {
    channels: { cache: channels },
    voiceStates: {
      cache: new Map(
        states.map(([userId, channelId, bot = false]) => [
          userId,
          { id: userId, channelId, member: { user: { bot } } }
        ])
      )
    },
    members: {
      fetch: vi.fn(async () => ({
        voice: { channel: userChannel ? channels.get(userChannel) : null }
      }))
    }
  };
}

let guild;

beforeEach(() => {
  vi.clearAllMocks();
  isConnected.mockReturnValue(false);
  client.isReady.mockReturnValue(true);
  guild = makeGuild();
  client.guilds.fetch.mockImplementation(async () => guild);
});

describe('ensureVoiceForPlayback', () => {
  it('does nothing when already connected', async () => {
    isConnected.mockReturnValue(true);
    expect(await ensureVoiceForPlayback({ discordId: 'u1' })).toEqual({ ok: true });
    expect(joinChannel).not.toHaveBeenCalled();
  });

  it("joins the web user's own channel first", async () => {
    guild = makeGuild({
      states: [
        ['x', 'a'],
        ['y', 'c']
      ],
      userChannel: 'c'
    });
    expect(await ensureVoiceForPlayback({ discordId: 'u1' })).toEqual({ ok: true });
    expect(joinChannel).toHaveBeenCalledWith(guild.channels.cache.get('c'));
  });

  it('joins the only occupied channel, ignoring bots', async () => {
    guild = makeGuild({
      states: [
        ['x', 'a'],
        ['bot', 'b'],
        ['otherbot', 'c', true]
      ]
    });
    expect(await ensureVoiceForPlayback({ discordId: 'u1' })).toEqual({ ok: true });
    expect(joinChannel).toHaveBeenCalledWith(guild.channels.cache.get('a'));
  });

  it('asks to choose when several channels are occupied, in channel-list order', async () => {
    guild = makeGuild({
      states: [
        ['x', 'a'],
        ['y', 'b'],
        ['z', 'b']
      ]
    });
    expect(await ensureVoiceForPlayback({ discordId: 'u1' })).toEqual({
      choose: [
        { id: 'b', name: 'ch-b', members: 2 },
        { id: 'a', name: 'ch-a', members: 1 }
      ]
    });
    expect(joinChannel).not.toHaveBeenCalled();
  });

  it('joins the chosen channel', async () => {
    expect(await ensureVoiceForPlayback({ channelId: 'b' })).toEqual({ ok: true });
    expect(joinChannel).toHaveBeenCalledWith(guild.channels.cache.get('b'));
  });

  it('rejects an unknown chosen channel', async () => {
    expect(await ensureVoiceForPlayback({ channelId: 'zzz' })).toEqual({
      error: 'That voice channel does not exist.'
    });
  });

  it('errors when nobody is in a voice channel', async () => {
    const result = await ensureVoiceForPlayback({ discordId: 'u1' });
    expect(result.error).toMatch(/Nobody is in a voice channel/);
  });
});
