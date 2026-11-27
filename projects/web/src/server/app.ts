import type { WebSocket } from 'ws';

import {
  AngularNodeAppEngine,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import Fastify, {
  type FastifyInstance,
  type FastifyRequest,
} from 'fastify';
import { existsSync } from 'node:fs';
import { ZodError } from 'zod';

import type { GameModule } from './tables/types';

import {
  AvatarsQuerySchema,
  ClientMessageSchema,
  HostSeatSchema,
  JoinRequestSchema,
  type ServerMessage,
} from '../shared/protocol';
import { routes } from '../shared/routes';
import { acquireModule } from './acquire';
import {
  authenticate,
  type AuthServices,
  createHostVerifier,
  registerAuth,
  requireHost,
  type Strategy,
} from './auth';
import {
  defaultSiteTitle,
  loadConfig,
  type ServerConfig,
} from './config';
import { createPromptsModule } from './prompts';
import { findScreenshots } from './screenshots';
import {
  type Connection,
  HttpError,
  TableHub,
} from './tables/hub';
import { TableStore } from './tables/store';

export interface AppOptions {
  /** Built browser bundle to serve statically, if present. */
  browserDistFolder?: string;
  config?: ServerConfig;
  /** Request logging; defaults to on. */
  logger?: boolean;
  /** Disable SSR (used by tests). */
  ssr?: boolean;
}

/** Builds the Fastify app. Storage opens on listen or first use. */
export function buildApp(
  options: AppOptions = {},
): FastifyInstance {
  const config = options.config ?? loadConfig();
  /** Every game this server hosts, by slug. */
  const GAMES: GameModule[] = [
    acquireModule,
    createPromptsModule(config),
  ];
  const app = Fastify({
    logger: options.logger === false ? false : { level: 'info' },
    trustProxy: true,
  });
  let hub: TableHub | undefined;
  let store: TableStore | undefined;
  const services = () => {
    store ??= new TableStore(config.dataDir, GAMES);
    hub ??= new TableHub(
      store,
      GAMES,
      config.secret,
      config.publicUrl,
      config.gameIdleMs,
      findScreenshots(
        // `ng serve` has no browser dist; it serves `public` as-is.
        [options.browserDistFolder, 'projects/web/public'],
        GAMES.map((g) => g.slug),
        config.publicUrl,
      ),
    );
    return { hub, store };
  };

  // Open storage when serving so a bad data directory shows up in
  // the logs at startup and old games get their cleanup timers.
  app.addHook('onListen', async () => {
    try {
      services();
    } catch (error) {
      app.log.error(error);
    }
  });
  app.addHook('onClose', async () => hub?.dispose());

  app.register(fastifyWebsocket, {
    options: { maxPayload: 64 * 1024 },
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply
        .code(error.status)
        .send({ error: error.message });
    }
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: 'Invalid request',
        issues: error.issues,
      });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return reply
        .code(status)
        .send({ error: (error as Error).message });
    }
    request.log.error(error);
    return reply.code(500).send({ error: 'Internal error' });
  });

  app.register(async (scoped) => {
    scoped.get(routes.api.site(), async () => ({
      siteTitle: config.siteTitle ?? defaultSiteTitle,
    }));
    registerAuth(scoped, config);
    const verifyHost = createHostVerifier(config, (user) =>
      services().store.upsertUser(user),
    );
    const auth = (...strategies: Strategy[]) =>
      authenticate(
        {
          gameForInvite: (code) =>
            services().hub.gameForInvite(code),
          seatForToken: (gameId, token) =>
            services().hub.authenticateSeat(gameId, token),
          verifyHost,
        } satisfies AuthServices,
        ...strategies,
      );

    const base = '/api/games/:gameSlug';
    const table = `${base}/:tableId`;
    const params = (request: FastifyRequest) => {
      const { tableId, gameSlug } = request.params as {
        tableId?: string;
        gameSlug: string;
      };
      if (tableId) {
        services().hub.assertSlug(tableId, gameSlug);
      }
      return { tableId: tableId ?? '', gameSlug };
    };

    scoped.get('/api/games', async () => {
      return services().hub.games();
    });

    scoped.get(base, async (request) => {
      const { gameSlug } = params(request);
      const summary = services()
        .hub.games()
        .find((g) => g.slug === gameSlug);
      if (!summary) {
        throw new HttpError(404, 'Unknown game');
      }
      return summary;
    });

    scoped.post(
      base,
      { preHandler: auth('host') },
      async (request) => {
        const { gameSlug } = params(request);
        return services().hub.createTable(
          requireHost(request),
          gameSlug,
          request.body,
        );
      },
    );

    scoped.patch(
      table,
      { preHandler: auth('host') },
      async (request) => {
        const { tableId, gameSlug } = params(request);
        return services().hub.patchTable(
          tableId,
          gameSlug,
          requireHost(request).id,
          request.body,
        );
      },
    );

    scoped.get(
      `${table}/host`,
      { preHandler: auth('host', 'token', 'anonymous') },
      async (request) => {
        const { tableId } = params(request);
        return services().hub.hostStatus(
          tableId,
          request.auth?.kind === 'host'
            ? request.auth.user.id
            : undefined,
        );
      },
    );

    scoped.post(
      `${table}/invites`,
      { preHandler: auth('host') },
      async (request) => {
        const { tableId } = params(request);
        return services().hub.invite(
          tableId,
          requireHost(request).id,
        );
      },
    );

    scoped.post(
      `${table}/seat`,
      { preHandler: auth('host') },
      async (request) => {
        const { tableId } = params(request);
        const { name, avatar } = HostSeatSchema.parse(
          request.body,
        );
        return services().hub.seatHost(
          tableId,
          requireHost(request).id,
          name,
          avatar,
        );
      },
    );

    scoped.post(
      `${table}/start`,
      { preHandler: auth('host') },
      async (request) => {
        const { tableId } = params(request);
        services().hub.start(tableId, requireHost(request).id);
        return { ok: true };
      },
    );

    scoped.post(
      '/api/join',
      { preHandler: auth('pin') },
      async (request) => {
        const body = JoinRequestSchema.parse(request.body);
        return services().hub.join(
          body.code,
          body.name,
          body.avatar,
        );
      },
    );

    scoped.get(
      '/api/join/avatars',
      { preHandler: auth('pin') },
      async (request) => {
        const { code } = AvatarsQuerySchema.parse(request.query);
        return { taken: services().hub.avatarsTaken(code) };
      },
    );

    scoped.get('/api/health', async () => {
      services().store.ping();
      return { ok: true };
    });

    for (const game of GAMES) {
      game.routes?.(scoped, {
        db: () => services().store.db,
        host: auth('host'),
      });
      game.mcp?.(scoped, {
        path: `/mcp/${game.slug}`,
        allowedHosts: config.allowedHosts,
        hub: () => services().hub,
      });
    }

    scoped.get(
      '/ws/:gameSlug/:tableId',
      { websocket: true },
      (socket, request) => {
        const { tableId, gameSlug } = request.params as {
          tableId: string;
          gameSlug: string;
        };
        handleSocket(socket, gameSlug, tableId, services().hub);
      },
    );

    if (
      options.browserDistFolder &&
      existsSync(options.browserDistFolder)
    ) {
      await scoped.register(fastifyStatic, {
        index: false,
        maxAge: '1y',
        redirect: false,
        root: options.browserDistFolder,
        wildcard: false,
      });
    }
  });

  if (options.ssr !== false) {
    const angularApp = new AngularNodeAppEngine({
      allowedHosts: config.allowedHosts,
    });
    app.setNotFoundHandler(async (request, reply) => {
      const response = await angularApp.handle(request.raw);
      if (!response) {
        return reply.code(404).send({ error: 'Not found' });
      }
      reply.hijack();
      await writeResponseToNodeResponse(response, reply.raw);
    });
  }

  return app;
}

function handleSocket(
  socket: WebSocket,
  gameSlug: string,
  gameId: string,
  hub: TableHub,
) {
  if (!hub.exists(gameId, gameSlug)) {
    socket.close(4404, 'Game not found');
    return;
  }
  let connection: Connection | undefined;
  let disconnect: (() => void) | undefined;
  const send = (message: ServerMessage) => {
    if (socket.readyState === socket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  };

  socket.on('message', (data) => {
    let json: unknown;
    try {
      json = JSON.parse(String(data));
    } catch {
      return socket.close(4400, 'Invalid JSON');
    }
    const parsed = ClientMessageSchema.safeParse(json);
    if (!parsed.success) {
      return send({
        type: 'error',
        id: '',
        message: 'Invalid message',
      });
    }
    const message = parsed.data;
    if (message.type === 'hello') {
      if (connection) {
        return;
      }
      let playerId: null | string = null;
      if (message.seatToken) {
        const seat = hub.authenticateSeat(
          gameId,
          message.seatToken,
        );
        if (!seat) {
          return socket.close(4401, 'Invalid seat');
        }
        playerId = seat.player_id;
      }
      connection = { playerId, send };
      disconnect = hub.connect(gameId, connection);
      return;
    }
    if (!connection) {
      return socket.close(4401, 'Say hello first');
    }
    hub.handle(gameId, connection, message);
  });

  socket.on('close', () => disconnect?.());
}
