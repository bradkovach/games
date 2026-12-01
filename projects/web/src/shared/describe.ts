import {
  ChainId,
  Constants,
  Events,
  tileIdxToAddress,
} from '@bradkovach/engines/acquire';

const chain = (id: ChainId) => Constants.CHAIN_NAMES[id];
const money = (n: number) => `$${n.toLocaleString()}`;
const addresses = (tiles: readonly number[]) =>
  tiles.map(tileIdxToAddress).join(', ');

/** Human-readable log line for an (already redacted) event. */
export function describeEvent(
  event: Events.Any,
  names: ReadonlyMap<string, string>,
): null | string {
  const who = (id: string) => names.get(id) ?? 'Someone';
  switch (event.type) {
    case 'bonusesPaid': {
      const paid = Object.entries(event.payouts)
        .map(([id, amount]) => `${who(id)} ${money(amount)}`)
        .join(', ');
      const label = event.final ? 'Final bonuses' : 'Bonuses';
      return `${label} for ${chain(event.chain)}: ${paid || 'none'}`;
    }
    case 'chainFounded':
      return `${who(event.playerId)} founded ${chain(event.chain)}`;
    case 'gameEndDeclared':
      return `${who(event.playerId)} declared the game over`;
    case 'gameEnded':
      return `Game over! Winner: ${event.results.winners.map(who).join(' & ')}`;
    case 'gamePhaseSet':
    case 'gamePlayerOrderSet':
    case 'mergeCompleted':
    case 'tileDrawn':
      return null;
    case 'gameStarted':
      return `Game started (${event.settings.mode} mode${
        event.settings.secretHoldings ? ', secret holdings' : ''
      })`;
    case 'mergeChainAcquired':
      return `${chain(event.survivor)} acquired ${chain(event.chain)}`;
    case 'mergeChainExpanded':
      return `${chain(event.chain)} grew to include ${addresses(event.tiles)}`;
    case 'mergeStarted':
      return `${who(event.playerId)} merged ${event.chains
        .map(chain)
        .join(' + ')} with ${tileIdxToAddress(event.tile)}`;
    case 'stockDisposed':
      return event.sell === undefined
        ? `${who(event.playerId)} handled their ${chain(event.chain)} stock`
        : `${who(event.playerId)} sold ${event.sell}, traded ${event.trade} ${chain(event.chain)}`;
    case 'stockPurchased':
      return event.purchases
        ? `${who(event.playerId)} bought ${Object.entries(
            event.purchases,
          )
            .map(([c, n]) => `${n} ${chain(c as ChainId)}`)
            .join(', ')}`
        : `${who(event.playerId)} bought stock`;
    case 'tilePlaced':
      return `${who(event.playerId)} placed ${tileIdxToAddress(event.tile)}`;
    case 'tilesDiscarded':
      return `${who(event.playerId)} discarded ${addresses(event.tiles)}`;
    case 'turnPassed':
      return `${who(event.playerId)} had no playable tile`;
    case 'turnStarted':
      return `${who(event.playerId)} drew ${tileIdxToAddress(event.tile)} for turn order`;
  }
}
