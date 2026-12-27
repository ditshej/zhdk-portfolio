import { Color, Group, Quaternion, Vector3 } from 'three';
import type { ActionState, Point } from '../../core/actions';
import type { Room, RoomContext, RoomModule } from '../../core/room';
import {
  elementAt,
  layoutItems,
  normalizePath,
  pathDelta,
  requestArrival,
  stepPath,
  stepToward,
  tapOutcome,
} from '../../core/sphere';
import type { TranslationKey } from '../../i18n';
import { createGhost } from '../entrance/ghost';
import { disposeTree } from '../entrance/scene';
import { createPartyHat } from './hat';
import {
  buildItems,
  buildSphere,
  sphereHides,
  sphereRotation,
  type ItemNode,
} from './scene';
import { createSphereUi, type SphereUi } from './ui';
import { STYLES, type Style } from './styles';
import { RADIUS, SPIRAL_VARIANT, type Variant } from './variants';

/** The house in the entrance garden whose door leads here (house 5, index 4). */
const ENTRANCE_HOUSE = 4;
const HOVER = 0.04;
const TURN = 10;
/** Height of the point of an element that must be in view to tap it. */
const TIP = 0.8;

const itemKeys = (id: string) => ({
  title: `creativity.${id}.title` as TranslationKey,
  text: `creativity.${id}.text` as TranslationKey,
});

function createSphereRoom(variant: Variant, style: Style): Room {
  const items = layoutItems(variant.shape, variant.margin);
  const reach = 0.4;
  const camera = new Vector3(...variant.pose.position);
  const perspective = variant.pose.fov !== undefined;
  const viewDir = camera
    .clone()
    .sub(new Vector3(...variant.pose.target))
    .normalize();
  const faceForward = Math.atan2(variant.forward.x, variant.forward.z);

  let ctx: RoomContext | null = null;
  let root: Group | null = null;
  let sphere: Group | null = null;
  let ghost: Group | null = null;
  let nodes: ItemNode[] = [];
  let ui: SphereUi | null = null;
  let stopLocale: (() => void) | null = null;
  let s = items[0]?.s ?? 0;
  let walkTarget: number | null = null;
  let openItem: string | null = null;
  let near: number | null = null;
  let heading = faceForward;
  let facing: 1 | -1 = 1;
  let moving = false;
  let time = 0;
  let worlds: {
    id: string;
    visible: boolean;
    x: number;
    y: number;
    z: number;
  }[] = [];

  const activate = (index: number): void => {
    const item = items[index];
    if (!item || !ctx) return;
    if (item.kind === 'door') {
      requestArrival(ENTRANCE_HOUSE);
      ctx.goToRoom('entrance');
      return;
    }
    openItem = item.id;
    const keys = itemKeys(item.id);
    ui?.openPanel(keys.title, keys.text);
    ctx.setNotice(null);
  };

  const place = (): void => {
    if (!sphere || !ghost) return;
    sphereRotation(variant, s, sphere.quaternion);
    sphere.updateMatrixWorld(true);
    const q: Quaternion = sphere.quaternion;
    worlds = nodes.map((node, i) => {
      const pos = node.group.position.clone().applyQuaternion(q);
      const normal = node.normal.clone().applyQuaternion(q);
      const tip = pos.clone().addScaledVector(normal, TIP);
      const eye = perspective
        ? camera
        : tip.clone().addScaledVector(viewDir, 100);
      const visible = !sphereHides(eye, tip, RADIUS);
      if (visible) node.group.userData['pick'] = `item:${i}`;
      else delete node.group.userData['pick'];
      return { id: items[i]?.id ?? '', visible, x: pos.x, y: pos.y, z: pos.z };
    });
  };

  return {
    mount(context) {
      ctx = context;
      s = items[0]?.s ?? 0;
      walkTarget = null;
      openItem = null;
      near = null;
      facing = 1;
      heading = faceForward;
      root = new Group();
      sphere = buildSphere(variant, style);
      nodes = buildItems(variant, items, style);
      for (const n of nodes) sphere.add(n.group);
      ghost = createGhost();
      ghost.add(createPartyHat());
      style.restyle(ghost, 'ghost', {
        variant,
        surface: () => RADIUS,
      });
      ghost.position.set(0, RADIUS + HOVER, 0);
      root.add(style.lights(), sphere, ghost);
      context.scene.add(root);
      context.scene.background =
        style.background === null ? null : new Color(style.background);
      context.setCameraPose(variant.pose);
      ui = createSphereUi(
        context.text,
        (action, on) => context.holdAction(action, on),
        () => {
          openItem = null;
        },
      );
      stopLocale = context.onLocale(() => ui?.relabel());
      place();
    },

    update(dt, actions: ActionState) {
      if (!ctx || !ghost) return;
      time += dt;
      moving = false;
      if (ui?.panelOpen) {
        // The panel holds the walk; Cancel closes it.
        ctx.clearTarget();
        if (actions.cancel) ui.closePanel();
      } else {
        const dir = Math.sign(actions.move.x);
        const picked = /^item:(\d+)$/.exec(actions.pick ?? '');
        if (actions.cancel) walkTarget = null;
        if (dir !== 0) {
          walkTarget = null;
          ctx.clearTarget();
          s = stepPath(s, dir, variant.speed, dt, variant.shape);
          facing = dir > 0 ? 1 : -1;
          moving = true;
        } else if (picked) {
          ctx.clearTarget();
          const index = Number(picked[1]);
          const item = items[index];
          if (item) {
            if (tapOutcome(s, item.s, variant.shape, reach) === 'open')
              activate(index);
            else walkTarget = index;
          }
        } else if (actions.target) {
          // The ground has no meaning here.
          ctx.clearTarget();
        }
        if (dir === 0 && walkTarget !== null && !ui?.panelOpen) {
          const goal = items[walkTarget]?.s ?? s;
          const step = stepToward(
            s,
            goal,
            variant.speed * 1.4,
            dt,
            variant.shape,
          );
          facing = pathDelta(s, goal, variant.shape) >= 0 ? 1 : -1;
          s = step.s;
          moving = true;
          if (step.arrived) walkTarget = null;
        }
        const here = elementAt(
          s,
          items.map((i) => i.s),
          variant.shape,
          reach,
        );
        if (actions.interact && here !== null && !ui?.panelOpen) activate(here);
        if (!ui?.panelOpen && here !== near) {
          near = here;
          const item = here === null ? undefined : items[here];
          ctx.setNotice(
            item
              ? [
                  itemKeys(item.id).title,
                  item.kind === 'door'
                    ? 'entrance.doorOpen'
                    : 'creativity.hintOpen',
                ]
              : null,
          );
        }
      }
      if (ui?.panelOpen) near = null;

      // The ghost stays in place: it only turns, bobs and leans a little.
      const goalHeading = faceForward + (facing > 0 ? 0 : Math.PI);
      const diff = Math.atan2(
        Math.sin(goalHeading - heading),
        Math.cos(goalHeading - heading),
      );
      heading += diff * Math.min(1, TURN * dt);
      ghost.rotation.y = heading;
      ghost.position.y =
        RADIUS +
        HOVER +
        (moving
          ? 0.07 * Math.abs(Math.sin(time * 9))
          : 0.03 * Math.sin(time * 3));
      place();
    },

    ...(import.meta.env.DEV || import.meta.env.MODE === 'e2e'
      ? {
          // Test hook: `x` is the path parameter.
          teleport(point: Point) {
            s = normalizePath(point.x, variant.shape);
            walkTarget = null;
            place();
          },
        }
      : {}),

    unmount() {
      stopLocale?.();
      stopLocale = null;
      ui?.dispose();
      ui = null;
      ctx?.setCameraPose(null);
      if (ctx) ctx.scene.background = null;
      ctx?.setNotice(null);
      if (root) {
        root.removeFromParent();
        disposeTree(root);
      }
      root = sphere = ghost = null;
      nodes = [];
      ctx = null;
    },

    debugState() {
      return {
        variant: style.id,
        angle: s,
        ghost: { x: 0, y: ghost?.position.y ?? 0, z: 0 },
        nearItem: near === null ? null : (items[near]?.id ?? null),
        panel: openItem,
        walkTarget:
          walkTarget === null ? null : (items[walkTarget]?.id ?? null),
        items: items.map((item, i) => ({
          id: item.id,
          s: item.s,
          ...worlds[i],
        })),
      };
    },
  };
}

export const creativityRooms: readonly RoomModule[] = STYLES.map((style) => ({
  id: style.id,
  titleKey: style.titleKey,
  create: () => createSphereRoom(SPIRAL_VARIANT, style),
}));
