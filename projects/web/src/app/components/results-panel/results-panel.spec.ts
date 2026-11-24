import { TestBed } from '@angular/core/testing';

import { ResultsPanelComponent } from './results-panel';

const chain = (id: string, size: number, price: number) => ({
  active: true,
  bank: 0,
  chain: id,
  price,
  safe: false,
  size,
});

async function render() {
  const fixture = TestBed.createComponent(ResultsPanelComponent);
  fixture.componentRef.setInput('results', {
    bonuses: {
      festival: { a: 8000, b: 4000 },
      tower: { b: 3000 },
    },
    finalCash: { a: 21600, b: 14700, c: 6800 },
    sales: { a: 8000, b: 6600, c: 800 },
    winners: ['a'],
  });
  fixture.componentRef.setInput('chains', [
    chain('festival', 11, 800),
    chain('tower', 2, 200),
  ]);
  fixture.componentRef.setInput('players', [
    {
      handCount: 0,
      id: 'a',
      name: 'a',
      stock: { festival: 10 },
    },
    {
      handCount: 0,
      id: 'b',
      name: 'b',
      stock: { festival: 6, tower: 9 },
    },
    { handCount: 0, id: 'c', name: 'c', stock: { festival: 1 } },
  ]);
  await fixture.whenStable();
  return fixture;
}

const text = (cells: Iterable<Element>) =>
  [...cells].map((c) =>
    c.textContent?.replace(/\s+/g, ' ').trim(),
  );

describe('ResultsPanelComponent', () => {
  it('shows cash, bonuses and sales adding up to net worth', async () => {
    const el = (await render()).nativeElement as HTMLElement;
    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(3);
    expect(
      text(rows[0].querySelectorAll('td')).slice(2),
    ).toEqual(['$5,600', '$8,000', '$8,000', '$21,600']);
    expect(
      text(rows[1].querySelectorAll('td')).slice(2),
    ).toEqual(['$1,100', '$7,000', '$6,600', '$14,700']);
  });

  it('discloses each chain’s bonus and sale for a player', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;
    const toggle =
      el.querySelectorAll<HTMLButtonElement>('tbody button')[1];
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const details = [...el.querySelectorAll('tr.detail')];
    expect(details.map((r) => text(r.children))).toEqual([
      ['', 'Tower', '9', '$3,000', '$1,800', ''],
      ['', 'Festival', '6', '$4,000', '$4,800', ''],
    ]);
    expect(
      [...el.querySelectorAll('tr.detail .coin')].map(
        (c) => c.className,
      ),
    ).toEqual(['coin medal-1', 'coin medal-2']);

    toggle.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('tr.detail')).toHaveLength(0);
  });

  it('shows a sale without a bonus when a holder ranks out', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;
    el.querySelectorAll<HTMLButtonElement>(
      'tbody button',
    )[2].click();
    await fixture.whenStable();
    expect(
      text(el.querySelector('tr.detail')!.children),
    ).toEqual(['', 'Festival', '', '–', '$800', '']);
  });
});
