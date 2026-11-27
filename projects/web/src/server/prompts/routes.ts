import type { FastifyInstance, FastifyRequest } from 'fastify';

import { z } from 'zod';

import type { Me } from '../../shared/protocol';
import type { RouteContext } from '../tables/types';

import { requireHost } from '../auth';
import { HttpError } from '../tables/hub';
import {
  addCards,
  createDeck,
  deckCards,
  listDecks,
  setCardRetired,
  updateDeck,
} from './db';

const CardText = z.string().trim().min(1).max(300);
const DeckBody = z.object({
  attribution: z.string().trim().max(500).default(''),
  prompts: z.array(CardText).max(2000).default([]),
  responses: z.array(CardText).max(5000).default([]),
  title: z.string().trim().min(1).max(80),
});
const CardsBody = z.object({
  type: z.enum(['prompt', 'response']),
  texts: z.array(CardText).min(1).max(2000),
});
const DeckPatch = z
  .object({
    attribution: z.string().trim().max(500),
    title: z.string().trim().min(1).max(80),
  })
  .partial();

export function registerPromptsRoutes(
  app: FastifyInstance,
  context: RouteContext,
  isAdmin: (user: Me) => boolean,
): void {
  const admin = (request: FastifyRequest) => {
    const user = requireHost(request);
    if (!isAdmin(user)) {
      throw new HttpError(403, 'Admins only');
    }
    return user;
  };
  const id = (request: FastifyRequest) =>
    z.coerce
      .number()
      .int()
      .parse((request.params as { id: string }).id);
  const guard = { preHandler: context.host };

  app.get('/api/prompts/decks', async () => ({
    decks: listDecks(context.db()),
  }));

  app.get('/api/prompts/me', guard, async (request) => ({
    admin: isAdmin(requireHost(request)),
  }));

  app.post('/api/prompts/decks', guard, async (request) => {
    admin(request);
    const body = DeckBody.parse(request.body);
    const db = context.db();
    return db.transaction(() => {
      const deckId = createDeck(
        db,
        body.title,
        body.attribution,
      );
      addCards(db, deckId, 'prompt', body.prompts);
      addCards(db, deckId, 'response', body.responses);
      return { id: deckId };
    })();
  });

  app.patch('/api/prompts/decks/:id', guard, async (request) => {
    admin(request);
    const ok = updateDeck(
      context.db(),
      id(request),
      DeckPatch.parse(request.body),
    );
    if (!ok) {
      throw new HttpError(404, 'No such deck');
    }
    return { ok };
  });

  app.get(
    '/api/prompts/decks/:id/cards',
    guard,
    async (request) => {
      admin(request);
      return { cards: deckCards(context.db(), id(request)) };
    },
  );

  app.post(
    '/api/prompts/decks/:id/cards',
    guard,
    async (request) => {
      admin(request);
      const body = CardsBody.parse(request.body);
      const deckId = id(request);
      if (
        !listDecks(context.db()).some((d) => d.id === deckId)
      ) {
        throw new HttpError(404, 'No such deck');
      }
      addCards(context.db(), deckId, body.type, body.texts);
      return { ok: true };
    },
  );

  app.patch('/api/prompts/cards/:id', guard, async (request) => {
    admin(request);
    const { retired } = z
      .object({ retired: z.boolean() })
      .parse(request.body);
    if (!setCardRetired(context.db(), id(request), retired)) {
      throw new HttpError(404, 'No such card');
    }
    return { ok: true };
  });
}
