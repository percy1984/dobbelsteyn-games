import { Injectable, signal } from '@angular/core';

/**
 * Laat het speelscherm weten dat een game nog zetten aan het afspelen is. Zolang `busy` waar is, wacht
 * `GameStage` met "Jouw beurt" en met de uitslag, zodat die de getoonde zetten niet vooruitlopen.
 *
 * Het speelscherm levert hem per spel (`providers`); een game die zetten afspeelt haalt hem op met
 * `inject(GamePlayback, { optional: true })`. Een game die dat niet doet, merkt er niets van.
 */
@Injectable()
export class GamePlayback {
  private readonly busySignal = signal(false);
  readonly busy = this.busySignal.asReadonly();

  set(busy: boolean): void {
    this.busySignal.set(busy);
  }
}
