import type { FastifyInstance } from 'fastify';

import { generateKeyPair } from 'jose';

import { buildApp } from './app';
import { type FakeOidc, startFakeOidc } from './fake-oidc';

describe('HTTP API', () => {
  let app: FastifyInstance;
  let oidc: FakeOidc;

  beforeAll(async () => {
    oidc = await startFakeOidc();
    app = buildApp({
      config: {
        allowedHosts: ['localhost'],
        dataDir: ':memory:',
        oidc: { clientId: oidc.clientId, issuer: oidc.issuer },
        publicUrl: 'http://test',
        secret: 'test-secret',
      },
      logger: false,
      ssr: false,
    });
  });

  afterAll(async () => {
    await app.close();
    await oidc.close();
  });

  const bearer = async (id: string) => ({
    authorization: `Bearer ${await oidc.mint({ id, name: id })}`,
  });

  it('reports health', async () => {
    const health = await app.inject({ url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ ok: true });
  });

  it('rejects unknown avatars and invites', async () => {
    const avatar = await app.inject({
      body: { avatar: '🦄', code: '000-000-000', name: 'Eve' },
      method: 'POST',
      url: '/api/join',
    });
    expect(avatar.statusCode).toBe(401);
    const taken = await app.inject({
      url: '/api/join/avatars?code=000-000-000',
    });
    expect(taken.statusCode).toBe(401);
  });

  it('requires sign-in to host', async () => {
    const create = await app.inject({
      body: { mode: 'classic' },
      method: 'POST',
      url: '/api/games/acquire',
    });
    expect(create.statusCode).toBe(401);
    expect(create.headers['www-authenticate']).toEqual([
      'Bearer realm="acquire"',
    ]);
  });

  it('serves the public sign-in settings', async () => {
    const config = await app.inject({ url: '/api/config' });
    expect(config.json()).toEqual({
      clientId: oidc.clientId,
      issuer: oidc.issuer,
    });
  });

  it('rejects expired, foreign and mis-addressed tokens', async () => {
    const { privateKey } = await generateKeyPair('RS256');
    const tokens = {
      expired: await oidc.mint({}, { expiresIn: '-1m' }),
      forged: await oidc.mint({}, { key: privateKey }),
      wrongAudience: await oidc.mint({}, { audience: 'other' }),
    };
    for (const token of Object.values(tokens)) {
      const response = await app.inject({
        body: { mode: 'classic' },
        headers: { authorization: `Bearer ${token}` },
        method: 'POST',
        url: '/api/games/acquire',
      });
      expect(response.statusCode).toBe(401);
    }
  });

  it('takes no cookies', async () => {
    const response = await app.inject({
      body: { mode: 'classic' },
      headers: await bearer('owner'),
      method: 'POST',
      url: '/api/games/acquire',
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('rejects bad invites and malformed requests', async () => {
    const badPin = await app.inject({
      body: { code: '000-000-000', name: 'Eve' },
      method: 'POST',
      url: '/api/join',
    });
    expect(badPin.statusCode).toBe(401);
    expect(badPin.json()).toEqual({
      error: 'Invalid or expired invite',
    });
    const malformed = await app.inject({
      body: { code: '' },
      method: 'POST',
      url: '/api/join',
    });
    expect(malformed.statusCode).toBe(401);
    expect(malformed.json()).toEqual({
      error: 'An invite code is required',
    });
  });

  it('lets only the host seat themselves and start', async () => {
    await app.ready();
    const as = (id: string) => bearer(id);
    const { tableId: gameId } = (
      await app.inject({
        body: { mode: 'classic' },
        headers: await as('owner'),
        method: 'POST',
        url: '/api/games/acquire',
      })
    ).json() as { tableId: string };

    const status = async (who?: string) =>
      app.inject({
        headers: who ? await as(who) : {},
        url: `/api/games/acquire/${gameId}/host`,
      });
    expect((await status('owner')).json()).toEqual({
      isHost: true,
    });
    expect((await status()).json()).toEqual({ isHost: false });

    const seat = async (who: string) =>
      app.inject({
        body: { name: 'Owner' },
        headers: await as(who),
        method: 'POST',
        url: `/api/games/acquire/${gameId}/seat`,
      });
    expect((await seat('intruder')).statusCode).toBe(403);
    const grant = await seat('owner');
    expect(grant.statusCode).toBe(200);
    expect(grant.json()).toMatchObject({ tableId: gameId });
    expect((await seat('owner')).statusCode).toBe(409);

    const start = async (who: string) =>
      app.inject({
        headers: await as(who),
        method: 'POST',
        url: `/api/games/acquire/${gameId}/start`,
      });
    expect((await start('intruder')).statusCode).toBe(403);
    const alone = await start('owner');
    expect(alone.statusCode).toBe(409);
  });

  it('closes sockets for unknown games', async () => {
    await app.ready();
    const socket = await app.injectWS('/ws/acquire/missing');
    const code = await new Promise<number>((resolve) =>
      socket.addEventListener('close', (e) => resolve(e.code)),
    );
    expect(code).toBe(4404);
  });
});
