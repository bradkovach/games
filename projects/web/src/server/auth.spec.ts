import Fastify from 'fastify';

import type { SeatRow } from './tables/store';

import {
  authenticate,
  type AuthServices,
  type Strategy,
} from './auth';

const seat = { player_id: 'p1', table_id: 'g1' } as SeatRow;

const services: AuthServices = {
  gameForInvite: (code) => (code === 'good-pin' ? 'g1' : null),
  seatForToken: (gameId, token) =>
    gameId === 'g1' && token === 'seat-1' ? seat : null,
  verifyHost: async (token) => {
    if (token !== 'jwt-1') {
      throw new Error('bad token');
    }
    return { id: 'u1', name: 'Hana' };
  },
};

function build(...strategies: Strategy[]) {
  const app = Fastify();
  app.decorateRequest('auth', null);
  app.post(
    '/games/:tableId',
    { preHandler: authenticate(services, ...strategies) },
    async (request) => ({ kind: request.auth?.kind }),
  );
  return app;
}

const call = (
  app: ReturnType<typeof build>,
  headers: Record<string, string> = {},
  body: object = {},
) =>
  app.inject({
    body,
    headers,
    method: 'POST',
    url: '/games/g1',
  });

describe('authenticate', () => {
  it('accepts each strategy it is given', async () => {
    const app = build('host', 'token', 'pin');
    expect(
      (
        await call(app, { authorization: 'Bearer jwt-1' })
      ).json(),
    ).toEqual({ kind: 'host' });
    expect(
      (await call(app, { authorization: 'Seat seat-1' })).json(),
    ).toEqual({ kind: 'token' });
    expect(
      (await call(app, {}, { code: 'good-pin' })).json(),
    ).toEqual({ kind: 'pin' });
  });

  it('lets the first matching strategy win', async () => {
    const app = build('token', 'host');
    const response = await call(app, {
      authorization: 'Bearer jwt-1',
      'x-seat-token': 'seat-1',
    });
    expect(response.json()).toEqual({ kind: 'token' });
  });

  it('fails fast on a bad credential instead of falling through', async () => {
    const app = build('host', 'anonymous');
    const response = await call(app, {
      authorization: 'Bearer nope',
    });
    expect(response.statusCode).toBe(401);
  });

  it('falls through when a credential is absent', async () => {
    const app = build('host', 'anonymous');
    expect((await call(app)).json()).toEqual({
      kind: 'anonymous',
    });
  });

  it('challenges with every scheme it tried', async () => {
    const response = await call(build('host', 'token', 'pin'));
    expect(response.statusCode).toBe(401);
    expect(response.headers['www-authenticate']).toEqual([
      'Bearer realm="acquire"',
      'Seat realm="acquire"',
      'Pin realm="acquire"',
    ]);
  });
});
