import { Service, inject, signal } from '@angular/core';
import { ApiClient, ApiError } from '../api/api-client';
import { LobbyView } from './lobby.models';
import { SeatSessions } from './seat-sessions';

const STORAGE_KEY = 'dg.lastLobby';

/** De lobby waar je het laatst zat, om vanaf het overzicht met één tik verder te spelen. */
@Service()
export class LastLobby {
  private readonly api = inject(ApiClient);
  private readonly sessions = inject(SeatSessions);

  /** De lobby om naar terug te gaan, of null als die er niet (meer) is. */
  readonly lobby = signal<LobbyView | null>(null);

  remember(code: string): void {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Zonder opslag is er geen "verder spelen"; de lobby zelf werkt gewoon.
    }
  }

  forget(): void {
    this.lobby.set(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Zie hierboven.
    }
  }

  /**
   * Kijkt of de laatste lobby nog loopt. Dit gaat zonder plaats-token: met token zou de server denken
   * dat je weer aan tafel zit.
   */
  async refresh(): Promise<void> {
    const code = this.read();
    if (!code || !this.sessions.get(code)) {
      this.lobby.set(null);
      return;
    }
    try {
      const lobby = await this.api.get<LobbyView>(`lobbies/${code}`);
      this.lobby.set(['waiting', 'countdown', 'playing'].includes(lobby.status) ? lobby : null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        this.forget();
      } else {
        this.lobby.set(null);
      }
    }
  }

  private read(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
