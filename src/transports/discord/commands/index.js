import { registerCommand } from '../commandHandler.js';
import { logger } from '../../../utils/logger.js';
import { handleJoin, handleLeave } from './voice.js';
import {
  handlePlay,
  handleContinue,
  handlePause,
  handleResume,
  handleSkip,
  handleStop
} from './playback.js';
import {
  handleQueue,
  handleNowPlaying,
  handleRemove,
  handleShuffle,
  handleClear
} from './queue.js';
import { handleLoop, handleVolume, handleSeek } from './settings.js';
import { handleWebUI } from './utility.js';

export function registerAllCommands() {
  // Voice
  registerCommand('join', handleJoin);
  registerCommand('leave', handleLeave);

  // Playback
  registerCommand('play', handlePlay);
  registerCommand('continue', handleContinue);
  registerCommand('pause', handlePause);
  registerCommand('resume', handleResume);
  registerCommand('skip', handleSkip);
  registerCommand('stop', handleStop);

  // Queue
  registerCommand('queue', handleQueue);
  registerCommand('nowplaying', handleNowPlaying);
  registerCommand('remove', handleRemove);
  registerCommand('shuffle', handleShuffle);
  registerCommand('clear', handleClear);

  // Settings
  registerCommand('loop', handleLoop);
  registerCommand('volume', handleVolume);
  registerCommand('seek', handleSeek);

  // Utility
  registerCommand('webui', handleWebUI);

  logger.info('All commands registered');
}
