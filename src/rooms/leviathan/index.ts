import {
  CylinderGeometry,
  Fog,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
} from 'three';
import type { ActionState, Point } from '../../core/actions';
import {
  CHASE,
  ROOM_RADIUS,
  chasePose,
  chaseState,
  isSea,
  keepInside,
  moodAt,
  spotNear,
  stepChase,
  placeNamed,
  standBefore,
  stepFigure,
  terrainAt,
  type ChaseState,
  type Figure,
} from '../../core/leviathan';
import type { CardView, Room, RoomContext, RoomModule } from '../../core/room';
import type { TranslationKey } from '../../i18n/types';
import { createGhost } from '../entrance/ghost';
import { disposeTree } from '../entrance/scene';
import {
  CAMERA_ONLY,
  EXIT_ROOM,
  FIRE,
  HUT_DOOR,
  HUT_DOOR_RADIUS,
  OBSTACLES,
  PLACES,
  SHAMAN,
  SHAMAN_BOOK,
  SHAMAN_REACH,
  SPOTS,
  START,
  START_HEADING,
  type LeviathanSpot,
} from './config';
import { createCamp, faceShaman, type Camp } from './camp';
import { createCaptainHat } from './hat';
import { createLeviathanUi, type LeviathanUi } from './ui';
import { COLORS, lerpColor, lookAt } from './palette';
import {
  buildWorld,
  createBoat,
  createRim,
  waveHeight,
  type World,
} from './scene';

const CAMERA_OBSTACLES = [...OBSTACLES, ...CAMERA_ONLY];

/** Height of the walker's feet above the floor. */
const BOAT_LIFT = 0.28;
const FOV = 62;

/** A glowing pillar with a ball on top: marks a spot. The sea one bobs with the waves. */
function createSpotMarker(spot: LeviathanSpot): Group {
  const g = new Group();
  const mat = new MeshBasicMaterial({
    color: spot.color,
    transparent: true,
    opacity: 0.7,
  });
  const pillar = new Mesh(new CylinderGeometry(0.12, 0.12, 2.2, 10), mat);
  pillar.position.y = 1.1;
  const ball = new Mesh(new SphereGeometry(0.4, 14, 10), mat);
  ball.position.y = 2.5;
  g.add(pillar, ball);
  g.position.set(spot.x, 0, spot.z);
  g.userData['spot'] = spot.id;
  return g;
}

function createLeviathan(): Room {
  let ctx: RoomContext | null = null;
  let root: Group | null = null;
  let world: World | null = null;
  let ghost: Group | null = null;
  let boat: Group | null = null;
  let figure: Figure = { ...START, heading: START_HEADING };
  let chase: ChaseState = chaseState(figure);
  let time = 0;
  let moving = false;
  let leaving = false;
  let mood = 0;
  let fog: Fog | null = null;
  let markers: Group[] = [];
  /** The spot whose card is open (null: closed). */
  let cardSpot: LeviathanSpot | null = null;
  let ui: LeviathanUi | null = null;
  let stopLocale: (() => void) | null = null;
  let interacts = 0;
  let camp: Camp | null = null;
  let still = false;

  const cardView = (spot: LeviathanSpot, c: RoomContext): CardView => ({
    color: spot.color,
    title: c.text(`leviathan.spot.${spot.id}.title` as TranslationKey),
    text: c.text(`leviathan.spot.${spot.id}.text` as TranslationKey),
    closeLabel: c.text('leviathan.card.close'),
  });
  const openCard = (spot: LeviathanSpot): void => {
    cardSpot = spot;
    if (ctx) ctx.setCard(cardView(spot, ctx));
  };
  const closeCard = (): void => {
    cardSpot = null;
    ctx?.setCard(null);
  };

  const shamanNear = (): boolean =>
    Math.hypot(figure.x - SHAMAN.x, figure.z - SHAMAN.z) <= SHAMAN_REACH;

  const publishCamera = (): void => {
    if (!ctx) return;
    const pose = chasePose(figure, chase);
    ctx.setCameraPose({ ...pose, span: 1, fov: FOV });
  };

  const applyLook = (): void => {
    if (!ctx || !world) return;
    const look = lookAt(mood);
    ctx.setBackground(look.fog);
    // One Fog object for the whole visit: a new one per frame forces a program check on every material.
    if (!fog) {
      fog = new Fog(look.fog, look.fogNear, look.fogFar);
      ctx.scene.fog = fog;
    }
    fog.color.setHex(look.fog);
    fog.near = look.fogNear;
    fog.far = look.fogFar;
    world.sun.intensity = look.sun;
    world.hemi.intensity = look.hemi;
    world.seaMaterial.color.setHex(look.sea);
    world.clouds.materials.forEach((m, i) => {
      m.color.setHex(
        lerpColor(
          i < 3 ? COLORS.cloudSunny : COLORS.cloudStorm,
          COLORS.cloudStorm,
          i < 3 ? mood * 0.8 : 1,
        ),
      );
    });
    world.animateSea(time, look.amp);
  };

  const place = (): void => {
    if (!ghost || !boat) return;
    const onSea = isSea(figure);
    boat.visible = onSea;
    const wave = onSea
      ? waveHeight(figure.x, figure.z, time, lookAt(mood).amp)
      : 0;
    ghost.position.set(figure.x, onSea ? BOAT_LIFT + wave : 0, figure.z);
    ghost.rotation.y = figure.heading;
    if (onSea) {
      boat.position.set(figure.x, -0.3 + 0.12 + wave, figure.z);
      boat.rotation.y = figure.heading;
    }
    if (!onSea && moving) {
      ghost.position.y = 0.06 * Math.abs(Math.sin(time * 10));
    }
  };

  return {
    mount(context) {
      ctx = context;
      const placed = placeNamed(PLACES, context.place);
      // A place by URL (`/#/leviathan/shaman`) puts the walker there, looking at it; others start as usual.
      figure = placed
        ? standBefore(placed.target, START, placed.stand)
        : { ...START, heading: START_HEADING };
      chase = chaseState(figure);
      still =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ===
        true;
      time = 0;
      leaving = false;
      moving = false;
      fog = null;
      interacts = 0;
      mood = moodAt(figure);
      root = new Group();
      world = buildWorld();
      ghost = createGhost();
      ghost.add(createCaptainHat());
      boat = createBoat();
      boat.visible = false;
      markers = SPOTS.map(createSpotMarker);
      camp = createCamp();
      faceShaman(camp, START);
      root.add(world.group, camp.group, createRim(), boat, ghost, ...markers);
      cardSpot = null;
      context.scene.add(root);
      applyLook();
      place();
      publishCamera();
      ui = createLeviathanUi(context.text, (a, on) =>
        context.holdAction(a, on),
      );
      stopLocale = context.onLocale(() => {
        ui?.relabel();
        if (cardSpot) context.setCard(cardView(cardSpot, context));
      });
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost) return;
      time += dt;
      // Only the buttons and keys move the walker here: no tapping on the ground.
      if (actions.target) ctx.clearTarget();
      if (actions.interact) interacts += 1;
      // While the card is open the walker stands still; C/Escape closes it.
      if (cardSpot) {
        if (actions.cancel) closeCard();
        moving = false;
      } else if (!leaving) {
        if (actions.interact) {
          if (shamanNear()) ctx.openBook(SHAMAN_BOOK, 'leviathan');
          else {
            const near = spotNear(SPOTS, figure);
            if (near) openCard(near);
          }
        }
        figure = stepFigure(figure, actions.move, dt, OBSTACLES);
        moving = actions.move.y !== 0;
        if (
          Math.hypot(figure.x - HUT_DOOR.x, figure.z - HUT_DOOR.z) <
          HUT_DOOR_RADIUS
        ) {
          leaving = true;
          ctx.goTo(EXIT_ROOM);
        }
      }
      for (const m of markers) {
        const spot = SPOTS.find((sp) => sp.id === m.userData['spot']);
        if (spot && isSea(spot))
          m.position.y =
            0.1 + waveHeight(spot.x, spot.z, time, lookAt(mood).amp);
      }
      chase = stepChase(chase, figure, CAMERA_OBSTACLES, dt);
      // Smooth mood so the weather does not flicker at the beach.
      const goal = moodAt(figure);
      mood += (goal - mood) * Math.min(1, 3 * dt);
      camp?.animate(time, still);
      applyLook();
      place();
      publishCamera();
    },

    ...(import.meta.env.DEV || import.meta.env.MODE === 'e2e'
      ? {
          teleport(point: Point) {
            const p = keepInside(point, OBSTACLES);
            figure = { ...figure, x: p.x, z: p.z };
            chase = chaseState(figure);
            mood = moodAt(figure);
            place();
            publishCamera();
          },
        }
      : {}),

    unmount() {
      stopLocale?.();
      stopLocale = null;
      cardSpot = null;
      markers = [];
      ui?.dispose();
      ui = null;
      if (ctx) {
        ctx.setCard(null);
        ctx.setBackground(null);
        ctx.scene.fog = null;
        ctx.setCameraPose(null);
      }
      if (root) {
        root.removeFromParent();
        disposeTree(root);
      }
      root = world = ghost = boat = camp = null;
      ctx = null;
    },

    debugState() {
      const pose = chasePose(figure, chase);
      return {
        angle: figure.heading,
        boat: isSea(figure),
        hat: ghost?.children.some((c) => c.userData['role'] === 'hat') ?? false,
        interacts,
        terrain: terrainAt(figure),
        mood,
        ghost: { x: figure.x, z: figure.z },
        chase: {
          position: pose.position,
          distance: chase.distance,
          full: CHASE.distance,
        },
        spots: SPOTS.map((p) => ({ id: p.id, x: p.x, z: p.z, reach: p.reach })),
        near: spotNear(SPOTS, figure)?.id ?? null,
        shaman: {
          x: SHAMAN.x,
          z: SHAMAN.z,
          reach: SHAMAN_REACH,
          near: shamanNear(),
        },
        fire: { x: FIRE.x, z: FIRE.z, r: FIRE.r },
        card: cardSpot && {
          id: cardSpot.id,
          title: ctx?.text(
            `leviathan.spot.${cardSpot.id}.title` as TranslationKey,
          ),
        },
        hut: { door: HUT_DOOR, radius: HUT_DOOR_RADIUS },
        bounds: ROOM_RADIUS,
      };
    },
  };
}

export const leviathan: RoomModule = {
  id: 'leviathan',
  titleKey: 'room.leviathan.title',
  create: createLeviathan,
  shadows: false,
  hintKey: 'leviathan.hint',
  hintTouchKey: 'leviathan.hintTouch',
  exitTo: { room: EXIT_ROOM, labelKey: 'room.leviathan.back' },
};
