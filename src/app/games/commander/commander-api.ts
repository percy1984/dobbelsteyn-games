import { Service, inject } from '@angular/core';
import { ApiClient } from '../../core/api/api-client';
import { DeckInfo } from './commander-view';

/** De decks waaruit je kunt kiezen, en of de spelcomputer aan staat. */
@Service()
export class CommanderApi {
  private readonly api = inject(ApiClient);

  decks(): Promise<{ readonly online: boolean; readonly decks: readonly DeckInfo[] }> {
    return this.api.get('commander/decks');
  }

  async online(): Promise<boolean> {
    return (await this.api.get<{ online: boolean }>('commander/status')).online;
  }
}
