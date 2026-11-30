import type {
  AcquireGameMode,
  AcquireResults,
  AcquireSettings,
  ChainCounts,
  ChainId,
  Phases,
  PlayerId,
  PlayerInfo,
  TileAddress,
} from './schemas';
import type { PlayerView } from './views';

export interface AcquireState {
  bank: ChainCounts;
  /** Placed tiles; `null` marks an unincorporated tile. */
  board: Partial<Record<TileAddress, ChainId | null>>;
  cash: Record<PlayerId, number>;
  discarded: TileAddress[];
  endDeclared: boolean;
  hands: Record<PlayerId, TileAddress[]>;
  phase: Phases.Any;
  /** Players in turn order. */
  players: PlayerInfo[];
  results?: AcquireResults;
  settings: AcquireSettings;
  stock: Record<PlayerId, ChainCounts>;
}
export interface BuyOption {
  bank: number;
  chain: ChainId;
  /** Most shares of this chain alone the player can afford. */
  max: number;
  price: number;
}

export interface DisposeOption {
  acquired: ChainId;
  /** Shares of the acquired chain the player holds. */
  owned: number;
  price: number;
  survivor: ChainId;
  /** Largest even trade the survivor's bank can cover. */
  tradeMax: number;
}
/** What a seated player may do right now, from their view. */

export interface LegalMoves {
  buy?: {
    /** Whether any chain is on the board at all. */
    anyActive: boolean;
    cash: number;
    chains: BuyOption[];
    max: number;
  };
  declareEnd: boolean;
  dispose?: DisposeOption;
  found?: ChainId[];
  /** True when the game is waiting on this player. */
  myTurn: boolean;
  pass?: boolean;
  phase: PlayerView['phase']['kind'];
  pickAcquired?: ChainId[];
  pickSurvivor?: ChainId[];
  place?: TilePlay[];
}

export interface ScoreInput {
  /** Tile count per chain; chains smaller than 2 are inactive. */
  chainSizes: Partial<Record<ChainId, number>>;
  mode: AcquireGameMode;
  players: {
    id: PlayerId;
    cash: number;
    holdings: Partial<Record<ChainId, number>>;
  }[];
}
export interface TilePlay {
  chains: ChainId[];
  effect: 'found' | 'grow' | 'independent' | 'merge';
  tile: TileAddress;
}
