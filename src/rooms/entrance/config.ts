import type { HouseInput, ParkPlan } from '../../core/garden';
import type { TranslationKey } from '../../i18n';

export interface EntranceHouse extends HouseInput {
  titleKey: TranslationKey;
  /** Notice at a closed door instead of "Opening soon". */
  doorHintKey?: TranslationKey;
}

/**
 * The houses of the park. One entry more is one house more: the branch path,
 * the door and the layout of the rest are computed from `spot`
 * (`anchor` = control point of `PARK.path`, `angle` in degrees, `distance`).
 * `targetRoom` is the id of the room the door opens; without it the door stays closed.
 */
export const HOUSES: readonly EntranceHouse[] = [
  {
    titleKey: 'house.project1.title',
    targetRoom: 'leviathan',
    spot: { anchor: 1, angle: 100, distance: 6 },
  },
  {
    titleKey: 'house.project2.title',
    targetRoom: 'hub-optcg',
    spot: { anchor: 2, angle: 330, distance: 6 },
  },
  {
    titleKey: 'house.project3.title',
    targetRoom: 'reset',
    spot: { anchor: 5, angle: 190, distance: 6 },
  },
  {
    titleKey: 'house.project4.title',
    doorHintKey: 'entrance.doorJetty',
    spot: { anchor: 7, angle: 160, distance: 6 },
  },
  {
    titleKey: 'house.project5.title',
    targetRoom: 'creativity',
    spot: { anchor: 9, angle: 300, distance: 6 },
  },
];

/** The landscape park: winding main path, pond, hills, benches. */
export const PARK: ParkPlan = {
  radius: 20.5,
  entranceAngle: Math.PI / 4,
  path: [
    { x: 11, z: 11.5 },
    { x: 7, z: 9.5 },
    { x: 3.5, z: 6.5 },
    { x: 0, z: 2.5 },
    { x: -4.5, z: 2 },
    { x: -9.5, z: -1 },
    { x: -11, z: -7 },
    { x: -8.5, z: -12.5 },
    { x: -3, z: -15 },
    { x: 3, z: -12 },
    { x: 6.5, z: -7 },
    { x: 9, z: -2 },
  ],
  pond: { x: -3.5, z: -5, r: 4.2 },
  hills: [
    { x: -14, z: 5, r: 4 },
    { x: 13, z: -12, r: 3.5 },
    { x: 16, z: -5, r: 3 },
  ],
  benches: [
    { at: { x: -3.5, z: -0.3 }, rotationY: 0 },
    { at: { x: -8.5, z: -9.5 }, rotationY: -Math.PI / 2 },
  ],
};

/** Fixed seed: the park looks the same on every load. */
export const FLOWER_SEED = 20260;
