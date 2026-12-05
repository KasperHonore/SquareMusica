import { MessageFlags } from 'discord.js';
import { getQueue } from '../../../services/playback.js';
import { musicManager } from '../../../core/musicManager.js';
import { requireVoiceConnection } from './utils/checks.js';
import { MAX_VOLUME } from '../../../shared/volume.js';
import { parseTime } from '../../../shared/parseTime.js';
import { formatTime } from '../../../shared/formatTime.js';

export async function handleLoop(interaction) {
  if (!(await requireVoiceConnection(interaction))) return;

  const mode = interaction.options.getString('mode');
  const q = getQueue();

  q.loopMode = mode;
  musicManager.emitState();

  const modeText = {
    off: 'Loop disabled',
    track: 'Looping current track',
    queue: 'Looping entire queue'
  };

  await interaction.reply(modeText[mode]);
}

export async function handleVolume(interaction) {
  const level = interaction.options.getInteger('level');

  if (level === null) {
    const { volume } = musicManager.getPlayerState();
    return interaction.reply({ content: `Volume: **${volume}%**`, flags: MessageFlags.Ephemeral });
  }

  if (!(await requireVoiceConnection(interaction))) return;

  musicManager.setVolume(level);
  await interaction.reply(`Volume set to **${Math.min(level, MAX_VOLUME)}%**`);
}

export async function handleSeek(interaction) {
  if (!(await requireVoiceConnection(interaction))) return;

  const seconds = parseTime(interaction.options.getString('position'));
  if (seconds === null) {
    return interaction.reply({
      content: 'Use a position like `1:30` or `90`.',
      flags: MessageFlags.Ephemeral
    });
  }

  await interaction.deferReply();
  const success = await musicManager.seek(seconds);
  await interaction.editReply(
    success ? `Jumped to **${formatTime(seconds)}**` : 'Cannot seek to that position.'
  );
}
