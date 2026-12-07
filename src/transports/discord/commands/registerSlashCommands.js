import { REST, Routes } from 'discord.js';
import { commandDefinitions } from './definitions.js';
import { logger } from '../../../utils/logger.js';

/**
 * Register all slash commands globally. Discord replaces the whole set, so this
 * is safe to run on every start. Never throws; failures are logged.
 * @returns {Promise<boolean>} whether registration succeeded
 */
export async function registerSlashCommands() {
  try {
    const rest = new REST().setToken(process.env.DISCORD_TOKEN);
    await rest.put(Routes.applicationCommands(process.env.APP_ID), {
      body: commandDefinitions.map((c) => c.toJSON())
    });
    logger.info(`Registered ${commandDefinitions.length} slash commands`);
    return true;
  } catch (error) {
    logger.error('Failed to register slash commands:', error);
    return false;
  }
}
