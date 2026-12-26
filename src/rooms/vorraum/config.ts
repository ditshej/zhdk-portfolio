import type { HouseInput } from '../../core/garden';
import type { TranslationKey } from '../../i18n';

export interface VorraumHouse extends HouseInput {
  titleKey: TranslationKey;
}

/**
 * The houses around the garden. One entry more is one house more: the layout is computed.
 * `targetRoom` stays empty until the project rooms exist; the door then stays closed.
 */
export const HOUSES: readonly VorraumHouse[] = [
  { titleKey: 'house.project1.title' },
  { titleKey: 'house.project2.title' },
  { titleKey: 'house.project3.title' },
  { titleKey: 'house.project4.title' },
  { titleKey: 'house.project5.title' },
];

/** Fixed seed: the flowers look the same on every load. */
export const FLOWER_SEED = 20260;
