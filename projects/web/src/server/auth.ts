import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from 'fastify';

import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';

import type { Me } from '../shared/protocol';
import type { ServerConfig } from './config';
import type { SeatRow } from './tables/store';

import { HttpError } from './tables/hub';

/** What a successful strategy proves about the caller. */
export type AuthResult =
  | { kind: 'anonymous' }
  | { kind: 'host'; user: Me }
  | { kind: 'token'; seat: SeatRow }
  | { tableId: string; code: string; kind: 'pin'; };

/** The lookups strategies need; the app wires these to the hub. */
export interface AuthServices {
  /** The game an invite PIN or link points to, if valid. */
  gameForInvite(code: string): null | string;
  seatForToken(tableId: string, token: string): null | SeatRow;
  verifyHost(token: string): Promise<Me>;
}

export type Strategy = 'anonymous' | 'host' | 'pin' | 'token';

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthResult | null;
  }
}

type Outcome =
  /** No credential of this kind was presented. */
  | 'absent'
  | AuthResult
  /** A credential was presented but is no good. */
  | { error: string };

const CHALLENGES: Record<Strategy, string | undefined> = {
  anonymous: undefined,
  host: 'Bearer realm="acquire"',
  pin: 'Pin realm="acquire"',
  token: 'Seat realm="acquire"',
};

const MISSING: Record<Strategy, string | undefined> = {
  anonymous: undefined,
  host: 'Sign in first',
  pin: 'An invite code is required',
  token: 'A seat token is required',
};

const ClaimsSchema = z.object({
  name: z.string().optional(),
  email: z.string().optional(),
  sub: z.string().min(1),
});

/**
 * Fastify preHandler that tries each strategy in order. A strategy
 * that finds no credential is skipped; one that finds a bad
 * credential rejects the request, so a request can't quietly fall
 * back to a weaker kind of access. The first match is placed on
 * `request.auth`.
 */
export function authenticate(
  services: AuthServices,
  ...strategies: Strategy[]
) {
  return async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> => {
    for (const strategy of strategies) {
      const outcome = await attempt(services, strategy, request);
      if (outcome === 'absent') {
        continue;
      }
      if ('error' in outcome) {
        return deny(reply, strategies, outcome.error);
      }
      request.auth = outcome;
      return;
    }
    const wanted = strategies.flatMap((s) =>
      MISSING[s] ? [MISSING[s]] : [],
    );
    return deny(reply, strategies, wanted.join(' or '));
  };
}

/** Builds a verifier for ID tokens issued by `config.oidc`. */
export function createHostVerifier(
  config: ServerConfig,
  onUser: (user: Me) => void,
): (token: string) => Promise<Me> {
  const { clientId, issuer } = config.oidc;
  let keys: ReturnType<typeof createRemoteJWKSet> | undefined;
  const seen = new Map<string, string>();

  const jwks = async () => {
    if (keys) {
      return keys;
    }
    const url = `${issuer.replace(/\/$/, '')}/.well-known/openid-configuration`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Discovery ${response.status}`);
    }
    const document = (await response.json()) as {
      jwks_uri?: string;
    };
    if (!document.jwks_uri) {
      throw new Error('No jwks_uri');
    }
    keys = createRemoteJWKSet(new URL(document.jwks_uri));
    return keys;
  };

  return async (token) => {
    let provider: Awaited<ReturnType<typeof jwks>>;
    try {
      provider = await jwks();
    } catch {
      throw new HttpError(
        503,
        'Sign-in provider is unavailable',
      );
    }
    const { payload } = await jwtVerify(token, provider, {
      audience: clientId,
      issuer,
    });
    const claims = ClaimsSchema.parse(payload);
    const user: Me = {
      id: claims.sub,
      name: claims.name ?? claims.email ?? 'Host',
      email: claims.email,
    };
    const fingerprint = `${user.name}\n${user.email ?? ''}`;
    if (seen.get(user.id) !== fingerprint) {
      seen.set(user.id, fingerprint);
      onUser(user);
    }
    return user;
  };
}

/** Public sign-in settings for the browser's OIDC client. */
export function registerAuth(
  app: FastifyInstance,
  config: ServerConfig,
): void {
  app.decorateRequest('auth', null);
  app.get('/api/config', async () => ({
    clientId: config.oidc.clientId,
    issuer: config.oidc.issuer,
  }));
}

/** The signed-in host, for routes guarded by the host strategy. */
export function requireHost(request: FastifyRequest): Me {
  if (request.auth?.kind !== 'host') {
    throw new HttpError(401, 'Sign in first');
  }
  return request.auth.user;
}

async function attempt(
  services: AuthServices,
  strategy: Strategy,
  request: FastifyRequest,
): Promise<Outcome> {
  const header = request.headers.authorization ?? '';
  switch (strategy) {
    case 'anonymous':
      return { kind: 'anonymous' };
    case 'host': {
      const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
      if (!token) {
        return 'absent';
      }
      try {
        return {
          kind: 'host',
          user: await services.verifyHost(token),
        };
      } catch (error) {
        if (error instanceof HttpError) {
          throw error;
        }
        request.log.info({ error }, 'Host token rejected');
        return {
          error: 'Your sign-in is invalid or has expired',
        };
      }
    }
    case 'pin': {
      const { code } = {
        ...(request.query as undefined | { code?: unknown }),
        ...(request.body as undefined | { code?: unknown }),
      };
      if (typeof code !== 'string' || !code) {
        return 'absent';
      }
      const tableId = services.gameForInvite(code);
      return tableId
        ? { tableId, code, kind: 'pin' }
        : { error: 'Invalid or expired invite' };
    }
    case 'token': {
      const raw = request.headers['x-seat-token'];
      const token =
        (typeof raw === 'string' ? raw : undefined) ??
        /^Seat\s+(\S+)$/i.exec(header)?.[1];
      const { tableId } = (request.params ?? {}) as {
        tableId?: string;
      };
      if (!token) {
        return 'absent';
      }
      const seat = tableId
        ? services.seatForToken(tableId, token)
        : null;
      return seat
        ? { kind: 'token', seat }
        : { error: 'Invalid seat' };
    }
  }
}

function deny(
  reply: FastifyReply,
  strategies: Strategy[],
  message: string,
) {
  const challenges = strategies.flatMap((s) =>
    CHALLENGES[s] ? [CHALLENGES[s]] : [],
  );
  return reply
    .code(401)
    .header('www-authenticate', challenges)
    .send({ error: message });
}
