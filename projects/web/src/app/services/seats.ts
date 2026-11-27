import type { SeatGrant } from '../../shared/protocol';

const key = (tableId: string) => `acquire.seat.${tableId}`;

export function clearSeat(tableId: string): void {
  localStorage.removeItem(key(tableId));
}

export function loadSeat(tableId: string): null | SeatGrant {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  const raw = localStorage.getItem(key(tableId));
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as SeatGrant;
  } catch {
    return null;
  }
}

/** Seat tokens are the reconnect credential for a player. */
export function saveSeat(grant: SeatGrant): void {
  localStorage.setItem(
    key(grant.tableId),
    JSON.stringify(grant),
  );
}
