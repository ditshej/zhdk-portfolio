import { Fog, Group } from 'three';
import type { ActionState, Point } from '../../core/actions';
import {
  CHASE,
  ROOM_RADIUS,
  chasePose,
  chaseState,
  isSea,
  keepInside,
  moodAt,
  stepChase,
  stepFigure,
  terrainAt,
  type ChaseState,
  type Figure,
} from '../../core/leviathan';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import { createGhost } from '../entrance/ghost';
import { disposeTree } from '../entrance/scene';
import {
  CAMERA_ONLY,
  EXIT_ROOM,
  HUT_DOOR,
  HUT_DOOR_RADIUS,
  OBSTACLES,
  START,
  START_HEADING,
} from './config';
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
  let ui: LeviathanUi | null = null;
  let stopLocale: (() => void) | null = null;
  let interacts = 0;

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
      figure = { ...START, heading: START_HEADING };
      chase = chaseState(figure);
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
      root.add(world.group, createRim(), boat, ghost);
      context.scene.add(root);
      applyLook();
      place();
      publishCamera();
      ui = createLeviathanUi(context.text, (a, on) =>
        context.holdAction(a, on),
      );
      stopLocale = context.onLocale(() => ui?.relabel());
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost) return;
      time += dt;
      // Only the buttons and keys move the walker here: no tapping on the ground.
      if (actions.target) ctx.clearTarget();
      // The card spots (next step) react to this; until then it is only counted.
      if (actions.interact) interacts += 1;
      if (!leaving) {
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
      chase = stepChase(chase, figure, CAMERA_OBSTACLES, dt);
      // Smooth mood so the weather does not flicker at the beach.
      const goal = moodAt(figure);
      mood += (goal - mood) * Math.min(1, 3 * dt);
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
      ui?.dispose();
      ui = null;
      if (ctx) {
        ctx.setBackground(null);
        ctx.scene.fog = null;
        ctx.setCameraPose(null);
      }
      if (root) {
        root.removeFromParent();
        disposeTree(root);
      }
      root = world = ghost = boat = null;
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
