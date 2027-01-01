import { Type } from '@angular/core';
import type { FxKind } from '../../core/fx/fx';
import type { I18n } from '../../core/i18n/i18n';
import type { TranslationKey } from '../../core/i18n/nl';

/**
 * Een tekst in de uitleg: een bestaande vertaalsleutel (dan staat de regel op één plek, gedeeld met het
 * spel zelf) of een paar [Nederlands, Engels].
 */
export type Text = TranslationKey | readonly [nl: string, en: string];

export function say(i18n: I18n, text: Text): string {
  return typeof text === 'string' ? i18n.t(text) : text[i18n.lang() === 'nl' ? 0 : 1];
}

/**
 * Een ding op de oefentafel, als `soort:waarde`:
 * `card:HA` (zonder waarde de achterkant), `die:6`, `num:55`, `role:wolf`, `piece:wn`, `pit:4`,
 * `match:1` (`match:0` is opgebrand), `mark:X`, `mark:O`, `mark:`, `peg:fire`, `peg:ice`, `peg:`,
 * `who:Saar`, `cup:` en `gold:5`. Een vertaalde tekst is `{ text }`.
 * Ervoor: `>` is aan te tikken, `*` licht op, `~` is gedimd.
 */
export type Item = string | { readonly text: Text; readonly mark?: '>' | '*' | '~' };

export interface Row {
  readonly items: readonly Item[];
  /** Zoveel naast elkaar, als een bord. Zonder: een gewone rij. */
  readonly cols?: number;
  /** Hoe de rij eruitziet; `isle` legt zeven plekken op een eiland van Vuur en IJs. */
  readonly look?: 'hand' | 'board' | 'chess' | 'isle';
  readonly label?: Text;
}

export interface GuideStep {
  readonly title: Text;
  readonly text: Text;
  /** Wat de speler zelf moet doen. Zonder dit veld is er alleen iets te zien. */
  readonly todo?: Text;
  /** De tekst nadat dat gedaan is. */
  readonly done?: Text;
  readonly fx?: FxKind;
  /** De oefentafel ervoor en erna (zonder `after` verandert er niets). */
  readonly before?: readonly Row[];
  readonly after?: readonly Row[];
}

/** Een begrip met uitleg, bijvoorbeeld een kaart en wat die doet. */
export interface RuleTerm {
  readonly term: Text;
  readonly text: Text;
}

export interface RuleBlock {
  readonly title: Text;
  readonly lines: readonly (Text | RuleTerm)[];
}

export interface GameGuide {
  readonly steps: readonly GuideStep[];
  readonly rules: readonly RuleBlock[];
  /** Een eigen tafereel in plaats van de oefentafel, met de inputs van `GuideScene`. */
  readonly scene?: Type<unknown>;
}

/** De inputs van een eigen tafereel. */
export interface GuideSceneInputs {
  readonly step: number;
  /** Heeft de speler de opdracht van deze stap gedaan? */
  readonly acted: boolean;
  readonly act: () => void;
}
