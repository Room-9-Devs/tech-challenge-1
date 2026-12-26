import { config } from 'dotenv';
import { resolve } from 'path';

export const ENV_FILE_PATH = resolve(__dirname, '../../.env');

export function loadEnvironment(): void {
  // quiet: a mensagem do dotenv não é JSON e quebraria os logs estruturados
  config({ path: ENV_FILE_PATH, quiet: true });
}

export function requireEnvironmentVariable(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}. Define it before starting the application.`,
    );
  }
  return value;
}