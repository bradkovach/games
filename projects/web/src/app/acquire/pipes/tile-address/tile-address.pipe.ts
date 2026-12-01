import { Pipe, PipeTransform } from '@angular/core';
import {
  type TileAddress,
  type TileIdx,
  tileIdxToAddress,
} from '@bradkovach/engines/acquire';

/** Shows a tile index as its board label, e.g. `5C`. */
@Pipe({ name: 'tileAddress' })
export class TileAddressPipe implements PipeTransform {
  transform(tile: TileIdx): TileAddress {
    return tileIdxToAddress(tile);
  }
}
