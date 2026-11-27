import { randomBytes } from 'node:crypto';

import { name } from '../../../../package.json';

export interface ServerConfig {
  /** Host names Angular SSR may render for (SSRF guard). */
  allowedHosts: string[];
  dataDir: string;
  /** How long a game survives with nobody connected. */
  gameIdleMs?: number;
  oidc: {
    clientId: string;
    issuer: string;
  };
  /** Ids (OIDC `sub`) or emails allowed to manage prompt decks. */
  promptsAdmins?: string[];
  /** Display name of the prompts game. */
  promptsTitle?: string;
  publicUrl: string;
  secret: string;
  siteTitle?: string;
}

export const defaultSiteTitle = name;

export function loadConfig(): ServerConfig {
  // Blank values (e.g. `KEY=` in compose) count as unset.
  const secret =
    process.env['SESSION_SECRET']?.trim() || undefined;
  if (!secret) {
    console.warn(
      'SESSION_SECRET is not set; seats and invites reset on restart.',
    );
  }
  const publicUrl = env('PUBLIC_URL', 'http://localhost:4200');
  const extraHosts = (process.env['ALLOWED_HOSTS'] ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  return {
    allowedHosts: [
      new URL(publicUrl).hostname,
      'localhost',
      ...extraHosts,
    ],
    dataDir: env('DATA_DIR', 'data'),
    gameIdleMs: minutes('GAME_IDLE_MINUTES', 15) * 60_000,
    oidc: {
      clientId: env('OIDC_CLIENT_ID', 'acquire'),
      issuer: env('OIDC_ISSUER', 'http://localhost:5556/dex'),
    },
    promptsAdmins: (process.env['PROMPTS_ADMINS'] ?? '')
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean),
    promptsTitle: env('GAME_PROMPTS_TITLE', 'Game of Prompts'),
    publicUrl,
    secret: secret ?? randomBytes(32).toString('hex'),
    siteTitle: env('SITE_TITLE', defaultSiteTitle),
  };
}

function env(name: string, fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

function minutes(name: string, fallback: number): number {
  const value = Number(process.env[name]?.trim() || fallback);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}
