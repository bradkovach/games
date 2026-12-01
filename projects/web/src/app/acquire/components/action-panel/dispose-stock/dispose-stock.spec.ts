import { TestBed } from '@angular/core/testing';
import { tileAddressToIdx as t } from '@bradkovach/engines/acquire';

import { GameClient } from '../../../../services/game-client';
import { makeTestView, STOCK, stubClient } from '../test-view';
import { DisposeStockComponent } from './dispose-stock';

describe('DisposeStockComponent', () => {
  async function render() {
    const { client, sent } = stubClient();
    TestBed.configureTestingModule({
      providers: [{ provide: GameClient, useValue: client }],
    });
    const fixture = TestBed.createComponent(
      DisposeStockComponent,
    );
    fixture.componentRef.setInput('acquired', 'sackson');
    fixture.componentRef.setInput('survivor', 'tower');
    fixture.componentRef.setInput(
      'view',
      makeTestView({
        // Tower 1A-3A merges Sackson 5A-6A via 4A: 6 tiles.
        board: {
          [t('1A')]: 'tower',
          [t('2A')]: 'tower',
          [t('3A')]: 'tower',
          [t('4A')]: null,
          [t('5A')]: 'sackson',
          [t('6A')]: 'sackson',
        },
        chains: [
          {
            active: true,
            bank: 1,
            chain: 'tower',
            price: 300,
            safe: false,
            size: 8,
          },
          {
            active: false,
            bank: 22,
            chain: 'sackson',
            price: 400,
            safe: false,
            size: 0,
          },
        ],
        me: {
          id: 'a',
          cash: 6000,
          hand: [],
          stock: { ...STOCK, sackson: 5 },
        },
        phase: {
          kind: 'disposeStock',
          playerId: 'a',
          acquired: 'sackson',
          mergemaker: 'a',
          queue: [],
          remaining: [],
          survivor: 'tower',
          tile: t('4A'),
        },
      }),
    );
    TestBed.tick();
    const el = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      el.querySelector<HTMLButtonElement>(
        `button[aria-label="${label}"]`,
      )!;
    return { button, el, fixture, sent };
  }

  it('limits the steppers to the shares held and the bank', async () => {
    const { button, el, fixture, sent } = await render();
    // The survivor's bank holds 1 share, so at most 2 trade in.
    button('Trade two more').click();
    await fixture.whenStable();
    expect(button('Trade two more').disabled).toBe(true);
    // Tower rises to $600 at 6 tiles; 1 Tower for 2 Sackson
    // ($400 each) loses $200.
    const prices = el.querySelector('.prices')?.textContent;
    expect(prices).toContain('$300 → $600/share');
    expect(prices).toContain('−$200');
    expect(el.querySelector('.net')?.textContent).toContain(
      '−$200',
    );
    for (let i = 0; i < 3; i++) {
      button('Sell one more').click();
      await fixture.whenStable();
    }
    expect(button('Sell one more').disabled).toBe(true);
    expect(el.querySelector('.keep')?.textContent?.trim()).toBe(
      '0',
    );
    expect(el.textContent).toContain('Cash +$1,200');
    el.querySelector<HTMLButtonElement>(
      'p button:not(.secondary)',
    )!.click();
    expect(sent).toEqual([
      { type: 'disposeStock', sell: 3, trade: 2 },
    ]);
  });
});
