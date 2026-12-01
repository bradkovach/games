import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import {
  type AcquireGameMode,
  type AcquireResults,
  type ChainId,
  type ChainSummary,
  Constants,
  type PlayerSummary,
  rankPlayers,
} from '@bradkovach/engines/acquire';

import { formatTicker } from '../../../components/ticker/ticker';
import {
  type Medal,
  stockMedals,
} from '../info-table/info-table';

const MEDAL_NAMES: Record<Medal, string> = {
  1: 'majority holder',
  2: 'minority holder',
  3: 'third-largest holder',
};

interface ChainLine {
  bonus: number;
  chain: ChainId;
  medal: Medal | undefined;
  price: number;
  sale: number;
  shares: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-results-panel',
  styles: `
    :host {
      display: block;
      overflow-x: auto;
    }
    table {
      font-variant-numeric: tabular-nums;
    }
    .toggle {
      align-items: center;
      background: none;
      border: 0;
      border-radius: 0;
      color: inherit;
      cursor: pointer;
      display: inline-flex;
      font: inherit;
      gap: 0.3rem;
      padding: 0;
      text-align: left;
    }
    .toggle:hover {
      background: none;
      color: var(--accent);
    }
    .chevron {
      display: inline-block;
      font-size: 0.75em;
      transform: rotate(-90deg);
      transition: transform 0.15s;
    }
    .toggle[aria-expanded='true'] .chevron {
      transform: none;
    }
    tr.detail th,
    tr.detail td {
      font-size: 0.8rem;
      font-weight: 400;
      padding-block: 0.15rem;
    }
    /* Match the coin's height so rows without one don't shrink. */
    tr.detail td {
      box-sizing: content-box;
      height: 1.5rem;
      line-height: 1.5rem;
    }
    tr.detail td.num {
      white-space: nowrap;
    }
    tr.detail .coin {
      margin-right: 0.3rem;
      vertical-align: top;
    }
    .none {
      color: var(--muted);
    }
    @media (prefers-reduced-motion: reduce) {
      .chevron {
        transition: none;
      }
    }
  `,
  template: `
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Player</th>
          <th class="num">Cash</th>
          <th class="num">+ Bonuses</th>
          <th class="num">+ Stock sales</th>
          <th class="num">= Net worth</th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.id) {
          @let open = expanded().has(row.id);
          <tr [style.font-weight]="row.place === 1 ? 700 : 400">
            <td>{{ row.place === 1 ? '🏆' : row.place }}</td>
            <td>
              @if (row.lines.length) {
                <button
                  type="button"
                  class="toggle"
                  [attr.aria-expanded]="open"
                  [attr.aria-label]="
                    (open ? 'Hide' : 'Show') +
                    ' ' +
                    name()(row.id) +
                    '’s chains'
                  "
                  (click)="toggle(row.id)"
                >
                  <span class="chevron" aria-hidden="true"
                    >▼</span
                  >
                  {{ name()(row.id) }}
                </button>
              } @else {
                {{ name()(row.id) }}
              }
            </td>
            <td class="num">{{ money(row.startCash) }}</td>
            <td class="num">{{ money(row.bonuses) }}</td>
            <td class="num">{{ money(row.sales) }}</td>
            <td class="num">{{ money(row.cash) }}</td>
          </tr>
          @if (open) {
            @for (line of row.lines; track line.chain) {
              <tr class="detail">
                <td></td>
                <th
                  scope="row"
                  class="chain narrow chain-{{ line.chain }}"
                >
                  {{ names[line.chain] }}
                </th>
                <td class="num px-0">
                  @if (line.medal; as medal) {
                    <span
                      class="coin medal-{{ medal }}"
                      [title]="
                        line.shares +
                        ' shares, ' +
                        medalNames[medal]
                      "
                      [attr.aria-label]="
                        line.shares +
                        ' shares, ' +
                        medalNames[medal]
                      "
                      >{{ line.shares }}</span
                    >
                  }
                </td>
                <td class="num">
                  @if (line.medal; as medal) {
                    {{ money(line.bonus) }}
                  } @else {
                    <span class="none">–</span>
                  }
                </td>
                <td
                  class="num"
                  [title]="
                    line.shares + ' × ' + money(line.price)
                  "
                >
                  {{ line.sale ? money(line.sale) : '–' }}
                </td>
                <td></td>
              </tr>
            }
          }
        }
      </tbody>
    </table>
  `,
})
export class ResultsPanelComponent {
  /** Final chain sizes and prices, to rank and value holdings. */
  readonly chains = input<ChainSummary[]>([]);
  readonly mode = input<AcquireGameMode>('classic');
  readonly name = input<(id: string) => string>((id) => id);
  /** Final holdings, revealed once the game is over. */
  readonly players = input<PlayerSummary[]>([]);
  readonly results = input.required<AcquireResults>();

  protected readonly expanded = signal<ReadonlySet<string>>(
    new Set(),
  );
  protected readonly medalNames = MEDAL_NAMES;
  protected readonly names: Record<ChainId, string> =
    Constants.CHAIN_NAMES;
  protected readonly rows = computed(() => {
    const results = this.results();
    const chains = this.chains();
    const players = this.players();
    const medals = stockMedals(players, chains, this.mode());
    const prices = new Map(
      chains
        .filter((c) => c.active)
        .map((c) => [c.chain, c.price]),
    );
    return rankPlayers(results.finalCash).map((row) => {
      const stock = players.find((p) => p.id === row.id)?.stock;
      const lines: ChainLine[] = Constants.CHAINS.map(
        (chain) => {
          const shares = stock?.[chain] ?? 0;
          const price = prices.get(chain) ?? 0;
          return {
            bonus: results.bonuses[chain]?.[row.id] ?? 0,
            chain,
            medal: medals[chain]?.[row.id],
            price,
            sale: shares * price,
            shares,
          };
        },
      ).filter((line) => line.bonus > 0 || line.sale > 0);
      const bonuses = Object.values(results.bonuses).reduce(
        (sum, payouts) => sum + (payouts?.[row.id] ?? 0),
        0,
      );
      const sales = results.sales[row.id] ?? 0;
      return {
        ...row,
        bonuses,
        lines,
        sales,
        startCash: row.cash - bonuses - sales,
      };
    });
  });

  protected readonly money = (value: number) =>
    formatTicker(value, 'currency');

  protected toggle(id: string): void {
    this.expanded.update((open) => {
      const next = new Set(open);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }
}
