// Manual registration (npm run register). The bot also registers on every start.
import 'dotenv/config';
import { validateEnv } from '../../../config/env.js';
import { registerSlashCommands } from './registerSlashCommands.js';

validateEnv(['DISCORD_TOKEN', 'APP_ID']);

registerSlashCommands();
