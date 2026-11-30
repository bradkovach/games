import type { PlayerView } from '@bradkovach/engines/game-of-prompts';

import { type Connection, TableHub } from '../tables/hub';
import { TableStore } from '../tables/store';
import { createPromptsModule } from './index';

describe('prompts module', () => {
  const host = { id: 'u1', name: 'Host' };
  const module = createPromptsModule({
    promptsAdmins: ['u1'],
    promptsTitle: 'Test Prompts',
  });
  let store: TableStore;
  let hub: TableHub;

  beforeEach(() => {
    store = new TableStore(':memory:', [module]);
    hub = new TableHub(store, [module], 'secret', 'http://test');
  });

  it('seeds the bundled deck and uses the configured title', () => {
    expect(module.title).toBe('Test Prompts');
    const decks = store.db
      .prepare('SELECT attribution FROM prompts_decks')
      .all() as { attribution: string }[];
    expect(decks).toHaveLength(1);
    expect(decks[0].attribution).toContain('CC BY-NC-SA');
  });

  it('plays a round and replays it from storage', async () => {
    const { tableId } = hub.createTable(host, 'prompts', {
      handSize: 5,
    });
    const seats = [hub.seatHost(tableId, host.id, 'Host')];
    const invite = await hub.invite(tableId, host.id);
    seats.push(
      hub.join(invite.pin, 'B'),
      hub.join(invite.pin, 'C'),
    );
    const views = new Map<string, PlayerView>();
    const connections = seats.map((s) => {
      const c: Connection = {
        playerId: s.playerId,
        send: (m) => {
          if (m.type === 'state') {
            views.set(s.playerId, m.view as PlayerView);
          }
        },
      };
      hub.connect(tableId, c);
      return c;
    });
    hub.start(tableId, host.id);
    const czarId = views.get(seats[0].playerId)!.czarId;
    const pick = views.get(czarId)!.pick;
    for (const [i, c] of connections.entries()) {
      const id = seats[i].playerId;
      if (id === czarId) {
        continue;
      }
      const hand = views.get(id)!.hand;
      hub.handle(tableId, c, {
        type: 'action',
        id: 1,
        command: {
          type: 'play',
          cardIds: hand.slice(0, pick),
        },
      } as never);
    }
    expect(views.get(czarId)!.phase).toBe('judging');
    expect(views.get(czarId)!.plays).toHaveLength(2);

    const reloaded = new TableHub(
      store,
      [module],
      'secret',
      'http://test',
    );
    let replay: PlayerView | undefined;
    reloaded.connect(tableId, {
      playerId: czarId,
      send: (m) => {
        if (m.type === 'state') {
          replay = m.view as PlayerView;
        }
      },
    });
    expect(replay?.phase).toBe('judging');
    expect(replay?.promptId).toBe(views.get(czarId)!.promptId);
  });
});
