import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { pages } from '../../../shared/routes';
import { ChatPanelComponent } from '../../components/chat-panel/chat-panel';
import { PanelComponent } from '../../components/panel/panel';
import { PreferencesPanelComponent } from '../../components/preferences-panel';
import { GameClient } from '../../services/game-client';
import { keepScreenAwake } from '../../services/screen-wake';
import { BoardComponent } from '../components/board/board';
import { InfoTableComponent } from '../components/info-table/info-table';
import { LogPanelComponent } from '../components/log-panel/log-panel';
import { ResultsPanelComponent } from '../components/results-panel/results-panel';
import { StatusBarComponent } from '../components/status-bar/status-bar';

/** Public board for a shared screen; never receives private data. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BoardComponent,
    ChatPanelComponent,
    InfoTableComponent,
    LogPanelComponent,
    PanelComponent,
    PreferencesPanelComponent,
    ResultsPanelComponent,
    RouterLink,
    StatusBarComponent,
  ],
  providers: [GameClient],
  selector: 'app-spectator',
  styleUrl: './frame.css',
  template: `
    @if (client.view(); as view) {
      <div class="frame">
        <div class="board-area">
          <app-board
            [board]="view.board"
            [lastTile]="lastTile()"
          />
        </div>
        <app-status-bar
          class="status"
          [name]="activeName()"
          [avatar]="client.avatars().get(activePlayer() ?? '')"
          [cue]="view.results ? 'Game over' : 'to play'"
        />
        <aside class="side">
          @if (view.results; as results) {
            <section class="panel actions">
              <h3>Final standings</h3>
              <app-results-panel
                [results]="results"
                [name]="nameOf"
                [chains]="view.chains"
                [players]="view.players"
                [mode]="view.settings.mode"
              />
            </section>
          }
          <div class="scroll">
            <section class="panel">
              <app-info-table
                [chains]="view.chains"
                [players]="view.players"
                [gameMode]="view.settings.mode"
                [active]="activePlayer()"
                [avatars]="client.avatars()"
                [bagCount]="view.bagCount"
              />
            </section>
            <app-panel key="log" heading="Log">
              <app-log-panel
                [events]="client.log()"
                [names]="client.names()"
              />
            </app-panel>
            @if (client.chat().length > 0) {
              <app-panel key="chat" heading="Table talk">
                <app-chat-panel
                  [messages]="client.chat()"
                  [names]="client.names()"
                  [avatars]="client.avatars()"
                />
              </app-panel>
            }
            <app-panel key="prefs" heading="Preferences">
              <app-preferences-panel />
            </app-panel>
          </div>
        </aside>
      </div>
    } @else if (client.lobby(); as lobby) {
      <section class="panel page">
        <h2>Waiting for the game to start</h2>
        <p>{{ lobby.players.length }} player(s) seated.</p>
        <a [routerLink]="lobbyUrl()">Back to the lobby</a>
      </section>
    } @else if (client.error(); as error) {
      <p class="error page">{{ error }}</p>
    } @else {
      <p class="muted page">Connecting…</p>
    }
  `,
})
export class SpectatorPage implements OnInit {
  readonly gameSlug = input.required<string>();
  readonly tableId = input.required<string>();
  protected readonly client = inject(GameClient);
  protected readonly activePlayer = computed(() => {
    const phase = this.client.view()?.phase;
    return phase && 'playerId' in phase ? phase.playerId : null;
  });
  protected readonly activeName = computed(() => {
    const id = this.activePlayer();
    return (id && this.client.names().get(id)) ?? '—';
  });
  protected readonly lastTile = computed(() => {
    const placed = this.client
      .log()
      .filter((e) => e.type === 'tilePlaced');
    return placed.at(-1)?.tile ?? null;
  });
  protected readonly lobbyUrl = computed(() =>
    pages.game.table({
      tableId: this.tableId(),
      gameSlug: this.gameSlug(),
    }),
  );

  constructor() {
    keepScreenAwake();
  }

  ngOnInit(): void {
    this.client.connect(this.gameSlug(), this.tableId(), true);
  }

  protected readonly nameOf = (id: string) =>
    this.client.names().get(id) ?? id;
}
