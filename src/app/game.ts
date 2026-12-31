import {
  Color,
  OrthographicCamera,
  PerspectiveCamera,
  PCFSoftShadowMap,
  Material,
  Mesh,
  Object3D,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { ActionTracker, type ActionState, type Point } from '../core/actions';
import type { I18n, TranslationKey } from '../i18n';
import type { RoomRegistry } from '../core/registry';
import type { CameraPose, Room, RoomModule } from '../core/room';
import { CAMERA_OFFSET } from '../core/occlusion';
import { CameraRig, parkOverhang, viewSize, type View } from '../core/camera';
import {
  transitionFrame,
  transitionSeconds,
  type TransitionKind,
} from '../core/transition';
import { Textbox } from './textbox';
import { Card } from './card';
import { BookModal } from './book';
import { books } from 'virtual:books';
import { TILE_PX, VIEW_COLS, VIEW_ROWS, pixelScale } from '../core/tilegrid';

/** Space kept free above and below the handheld picture for the top bar and the hint. */
const PIXEL_MARGIN = 112;

const BACKGROUND = 0xf6efe4;

export class Game {
  readonly actions = new ActionTracker();
  /** Null when the browser cannot create a WebGL context; logic and menu keep working. */
  readonly canvas: HTMLCanvasElement | null;
  private readonly renderer: WebGLRenderer | null;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  private readonly perspective = new PerspectiveCamera(50, 1, 0.1, 200);
  private pose: CameraPose | null = null;
  /** Focus of a camera pose with `follow` (set by the room). */
  private readonly poseFocus = { x: 0, z: 0 };
  private readonly raycaster = new Raycaster();
  private readonly ground = new Plane(new Vector3(0, 1, 0), 0);
  private room: Room | null = null;
  private roomModule: RoomModule | null = null;
  /** Set by the entry: shows or hides the room notice. */
  onNotice: (keys: readonly TranslationKey[] | null) => void = () => {};
  /** Set by the entry: leaves for another room (changes the URL hash). */
  onNavigate: (id: string) => void = () => {};
  private i18n: I18n | null = null;
  private view: View = viewSize(1);
  private readonly rig = new CameraRig(viewSize(1));
  private cameraBounds: number | null = null;
  /** Handheld mode: the room sets the camera focus itself (tile units, top-down). */
  private readonly textbox: Textbox;
  private readonly card: Card;
  private book: BookModal | null = null;
  private readonly veil = document.createElement('div');
  private pixel = false;
  private readonly pixelFocus = { x: 0, z: 0 };
  private readonly focusVec = new Vector3();
  private last = 0;
  /** Simulation speed factor (1 = real time). Only the dev/e2e test hook changes it. */
  timeScale = 1;
  private frame = 0;
  private shadowsOn = false;
  /** Door zoom in progress: its kind, the seconds so far and the room switch still to do. */
  private door: {
    kind: TransitionKind;
    elapsed: number;
    swap: (() => void) | null;
    /** Screen point (px) the zoom centres on; null = middle of the picture. */
    origin: { x: number; y: number } | null;
    /** Room whose door the zoom centres on. */
    doorRoom: string;
  } | null = null;
  /** Set by the entry: runs after a door zoom ended. */
  onTransitionEnd: () => void = () => {};

  constructor(
    private readonly registry: RoomRegistry,
    private readonly container: HTMLElement,
  ) {
    this.renderer = createRenderer();
    this.canvas = this.renderer?.domElement ?? null;
    if (this.renderer && this.canvas) {
      this.canvas.setAttribute('aria-hidden', 'true');
      container.appendChild(this.canvas);
    }

    // A tap on the text box goes on (opens the card of a spot, or closes a person's box).
    this.textbox = new Textbox(container, () => this.actions.pressInteract());
    this.card = new Card(container, () => this.actions.pressCancel());
    this.veil.className = 'veil';
    this.veil.dataset['testid'] = 'veil';
    this.veil.setAttribute('aria-hidden', 'true');
    container.append(this.veil);
    this.placeCamera();

    window.addEventListener('resize', this.resize);
    this.canvas?.addEventListener('pointerdown', this.onPointerDown);
    this.resize();
  }

  private unsubscribeLocale: (() => void) | null = null;

  /** Gives rooms access to texts and language changes. Call before the first room is mounted. */
  setI18n(i18n: I18n): void {
    this.i18n = i18n;
    this.book?.dispose();
    this.book = new BookModal(this.container, {
      books,
      locale: () => i18n.locale,
      text: (key) => i18n.t(key),
      setLocale: (locale) => i18n.setLocale(locale),
      onClose: () => this.book?.hide(),
    });
    this.unsubscribeLocale?.();
    this.unsubscribeLocale = i18n.subscribe(() => this.book?.refresh());
  }

  /** A book is open: the room gets no input and the keyboard belongs to the book. */
  get bookOpen(): boolean {
    return this.book?.isOpen ?? false;
  }

  /** The mounted room instance (for the dev/e2e test hook). */
  get activeRoom(): Room | null {
    return this.room;
  }

  get currentRoom(): RoomModule | null {
    return this.roomModule;
  }

  /** The door zoom that is running (`in`, `out`), or null. */
  get transition(): TransitionKind | null {
    return this.door?.kind ?? null;
  }

  /**
   * Plays the door zoom and calls `swap` (the actual room switch) once the picture is dark.
   * `doorRoom` is the project room whose door the camera flies to or comes out of.
   */
  beginTransition(
    kind: TransitionKind,
    doorRoom: string,
    swap: () => void,
  ): void {
    if (this.door) return;
    this.actions.releaseAll();
    this.actions.setTarget(null);
    const point =
      kind === 'in' ? (this.room?.doorPoint?.(doorRoom) ?? null) : null;
    this.door = {
      kind,
      elapsed: 0,
      swap,
      origin: point ? this.project(point.x, point.z, 1.2) : null,
      doorRoom,
    };
    this.applyDoorFrame();
  }

  private stepDoor(dt: number): void {
    const door = this.door;
    if (!door) return;
    door.elapsed += dt;
    if (door.elapsed >= transitionSeconds(reducedMotion())) {
      // A long frame may jump past the dark moment: the switch must still happen.
      if (door.swap) {
        const swap = door.swap;
        door.swap = null;
        swap();
      }
      this.door = null;
      this.canvas?.style.removeProperty('transform');
      this.canvas?.style.removeProperty('transform-origin');
      this.veil.style.opacity = '0';
      // Nothing pressed during the zoom may carry on in the new room.
      this.actions.releaseAll();
      this.actions.setTarget(null);
      this.onTransitionEnd();
      return;
    }
    this.applyDoorFrame();
  }

  private applyDoorFrame(): void {
    const door = this.door;
    if (!door) return;
    const reduced = reducedMotion();
    const frame = transitionFrame(door.kind, door.elapsed, reduced);
    if (frame.switched && door.swap) {
      const swap = door.swap;
      door.swap = null;
      swap();
      // Coming out of the door: centre on the door of the garden that has just been mounted.
      if (door.kind === 'out') {
        const point = this.room?.doorPoint?.(door.doorRoom);
        door.origin = point ? this.project(point.x, point.z, 1.2) : null;
      }
    }
    if (this.door !== door) return;
    this.veil.style.opacity = String(frame.dark);
    const style = this.canvas?.style;
    if (!style) return;
    if (frame.zoom === 1) {
      style.removeProperty('transform');
      return;
    }
    const o = door.origin ?? {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    };
    style.transformOrigin = `${o.x}px ${o.y}px`;
    style.transform = `scale(${frame.zoom})`;
  }

  /** Mounts the room with this id; unknown ids lead to the start room. Returns the active room. */
  switchRoom(
    id: string | null,
    from: string | null = null,
    place: string | null = null,
  ): RoomModule {
    const next = this.registry.resolve(id);
    if (this.roomModule?.id === next.id) return next;
    this.room?.unmount();
    this.onNotice(null);
    this.textbox.hide();
    this.card.set(null);
    this.book?.hide();
    this.actions.setTarget(null);
    // A key still held while a door was passed must not carry the walker on in the next room.
    this.actions.releaseAll();
    this.rig.reset();
    this.cameraBounds = null;
    this.pose = null;
    this.poseFocus.x = this.poseFocus.z = 0;
    this.scene.background = null;
    this.veil.style.opacity = '0';
    this.room = next.create();
    this.roomModule = next;
    this.pixel = next.pixelView === true;
    this.canvas?.parentElement?.toggleAttribute('data-pixel', this.pixel);
    this.resize();
    this.room.mount({
      scene: this.scene,
      clearTarget: () => this.actions.clearTarget(),
      arrivedFrom: from,
      place,
      goTo: (roomId) => this.onNavigate(roomId),
      setCameraFocus: (p: Point, snap = false) => {
        if (this.pose?.follow) {
          this.poseFocus.x = p.x;
          this.poseFocus.z = p.z;
          return;
        }
        if (this.pixel) {
          this.pixelFocus.x = p.x;
          this.pixelFocus.z = p.z;
          return;
        }
        this.rig.wanted = p;
        if (snap) {
          this.rig.snap();
          this.rig.maxStep = 0;
        }
      },
      setCameraBounds: (radius) => {
        this.cameraBounds = radius;
        this.rig.setBounds(radius);
      },
      setCameraKeep: (points) => this.rig.setKeep(points),
      setCameraPose: (pose) => {
        // A pose that only moves (chase camera, every frame) needs no new projection.
        const same =
          pose &&
          this.pose &&
          pose.fov === this.pose.fov &&
          pose.span === this.pose.span;
        this.pose = pose;
        if (!same) this.resize();
      },
      cameraView: () => this.poseView(),
      holdAction: (action, on) => this.actions.hold(action, on),
      setBackground: (color) => {
        this.scene.background = color === null ? null : new Color(color);
      },
      setFade: (level) => {
        this.veil.style.opacity = String(Math.min(1, Math.max(0, level)));
      },
      setDialog: (text) => this.textbox.set(text),
      setCard: (card) => this.card.set(card),
      openBook: (id, theme) => {
        // Keys held and a pending tap target must not carry the walker on behind the book.
        this.actions.releaseAll();
        this.actions.setTarget(null);
        return this.book?.open(id, theme) ?? false;
      },
      setNotice: (keys) => this.onNotice(keys),
      text: (key) => this.i18n?.t(key) ?? key,
      onLocale: (listener) => this.i18n?.subscribe(listener) ?? (() => {}),
    });
    this.applyShadows();
    return next;
  }

  get shadows(): boolean {
    return this.shadowsOn;
  }

  /** Real shadows on or off. The shadow map is static: it is computed once per change, not per frame. */
  setShadows(on: boolean): void {
    this.shadowsOn = on;
    this.applyShadows();
  }

  private applyShadows(): void {
    this.room?.setShadows?.(this.shadowsOn);
    const r = this.renderer;
    if (!r) return;
    r.shadowMap.enabled = this.shadowsOn;
    r.shadowMap.autoUpdate = false;
    // One shadow pass at the next frame; materials must be rebuilt with or without shadow code.
    r.shadowMap.needsUpdate = this.shadowsOn;
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const m of ([] as Material[]).concat(o.material)) {
        m.needsUpdate = true;
      }
    });
  }

  /** Debug values of the active camera only; the garden rig values do not apply to pixel and pose rooms. */
  private cameraDebug(focus: {
    x: number;
    z: number;
  }): Record<string, unknown> {
    if (this.pixel || this.pose) {
      return { focus, kind: this.pixel ? 'pixel' : 'pose' };
    }
    return {
      focus,
      kind: 'rig',
      goal: this.rig.goal(),
      view: this.view,
      overhang:
        this.cameraBounds === null
          ? 0
          : parkOverhang(focus, this.view, this.cameraBounds),
      maxStep: this.rig.maxStep,
    };
  }

  debugState(): Record<string, unknown> {
    const focus = this.pixel
      ? { ...this.pixelFocus }
      : this.pose?.follow
        ? { ...this.poseFocus }
        : { ...this.rig.focus };
    return {
      room: this.roomModule?.id ?? null,
      shadows: this.shadowsOn,
      ...this.room?.debugState?.(),
      book: this.book?.state() ?? null,
      transition: this.transition,
      transitionSeconds: transitionSeconds(reducedMotion()),
      camera: this.cameraDebug(focus),
    };
  }

  start(): void {
    this.last = performance.now();
    const loop = (now: number) => {
      const real = (now - this.last) / 1000;
      const dt = Math.min(real, 0.1);
      this.last = now;
      // The door zoom runs on the wall clock, so slow frames do not stretch it.
      this.stepDoor(Math.min(real, 0.25) * this.timeScale);
      // Test time factor: simulate several sub-steps (each at most 0.1 s) per rendered frame.
      const steps = Math.max(1, Math.ceil(this.timeScale * dt * 10));
      const stepDt = (dt * this.timeScale) / steps;
      for (let i = 0; i < steps; i++) {
        const input = this.actions.poll();
        // During the door zoom and while a book is open the figure stands still.
        const idle = this.door !== null || this.bookOpen;
        // A book freezes the room completely: rooms may follow a stored route or run arrival
        // actions even without input, so no update at all (works for every room).
        if (!this.bookOpen) this.room?.update(stepDt, idle ? IDLE : input);
        if (idle) this.actions.releaseAll();
        this.rig.step(stepDt);
      }
      this.placeCamera();
      this.renderer?.render(this.scene, this.active);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    this.canvas?.removeEventListener('pointerdown', this.onPointerDown);
    this.room?.unmount();
    this.textbox.dispose();
    this.card.dispose();
    this.unsubscribeLocale?.();
    this.book?.dispose();
    this.veil.remove();
    this.renderer?.dispose();
  }

  /** Resets the largest-camera-step statistic (for the dev/e2e test hook). */
  resetCameraStats(): void {
    this.rig.maxStep = 0;
  }

  /** Screen position of a world point (`y` = height, 0 = floor) in client pixels (for tests). */
  project(x: number, z: number, y = 0): { x: number; y: number } {
    // The camera may have moved since the last frame (e.g. after a teleport).
    this.placeCamera();
    const v = new Vector3(x, y, z).project(this.active);
    const rect = this.canvas?.getBoundingClientRect();
    const left = rect?.left ?? 0;
    const top = rect?.top ?? 0;
    const w = rect?.width ?? window.innerWidth;
    const h = rect?.height ?? window.innerHeight;
    return { x: left + ((v.x + 1) / 2) * w, y: top + ((1 - v.y) / 2) * h };
  }

  /** Visible world size of a camera pose with a span (orthographic). */
  private poseView(): View {
    const aspect = window.innerWidth / window.innerHeight;
    const span = this.pose?.span ?? 10;
    return aspect >= 1
      ? { width: span * aspect, height: span }
      : { width: span, height: span / aspect };
  }

  private get active(): OrthographicCamera | PerspectiveCamera {
    return this.pose?.fov ? this.perspective : this.camera;
  }

  private placeCamera(): void {
    const pose = this.pose;
    if (pose && !this.pixel) {
      const cam = this.active;
      const [ox, oz] = pose.follow
        ? [this.poseFocus.x, this.poseFocus.z]
        : [0, 0];
      cam.up.set(...(pose.up ?? [0, 1, 0]));
      cam.position.set(
        pose.position[0] + ox,
        pose.position[1],
        pose.position[2] + oz,
      );
      cam.lookAt(pose.target[0] + ox, pose.target[1], pose.target[2] + oz);
      cam.updateMatrixWorld();
      return;
    }
    if (this.pixel) {
      const { x, z } = this.pixelFocus;
      this.camera.up.set(0, 0, -1);
      this.camera.position.set(x, 50, z);
      this.camera.lookAt(x, 0, z);
      this.camera.updateMatrixWorld();
      return;
    }
    this.camera.up.set(0, 1, 0);
    const f = this.focusVec.set(this.rig.focus.x, 0, this.rig.focus.z);
    this.camera.position.set(
      f.x + CAMERA_OFFSET.x,
      CAMERA_OFFSET.y,
      f.z + CAMERA_OFFSET.z,
    );
    this.camera.lookAt(f);
    this.camera.updateMatrixWorld();
  }

  private readonly resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this.pixel) {
      // Handheld picture: 160×144 game pixels, one tile = 1 world unit, whole-number scale.
      const k = pixelScale(w, h - PIXEL_MARGIN);
      this.camera.left = -VIEW_COLS / 2;
      this.camera.right = VIEW_COLS / 2;
      this.camera.top = VIEW_ROWS / 2;
      this.camera.bottom = -VIEW_ROWS / 2;
      this.camera.updateProjectionMatrix();
      this.renderer?.setPixelRatio(1);
      this.renderer?.setSize(VIEW_COLS * TILE_PX, VIEW_ROWS * TILE_PX, false);
      if (this.canvas) {
        this.canvas.style.width = `${VIEW_COLS * TILE_PX * k}px`;
        this.canvas.style.height = `${VIEW_ROWS * TILE_PX * k}px`;
      }
      this.textbox.layout(k);
      this.card.layout(k);
      return;
    }
    if (this.canvas) {
      this.canvas.style.width = '';
      this.canvas.style.height = '';
    }
    this.renderer?.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.view = viewSize(w / h);
    this.rig.setView(this.view);
    const pose = this.pose;
    if (pose) {
      const aspect = w / h;
      if (pose.fov) {
        // The fov holds along the shorter screen side.
        const half = Math.tan((pose.fov * Math.PI) / 360);
        this.perspective.fov =
          (2 * Math.atan(aspect >= 1 ? half : half / aspect) * 180) / Math.PI;
        this.perspective.aspect = aspect;
        this.perspective.updateProjectionMatrix();
      } else {
        const halfW = (aspect >= 1 ? pose.span * aspect : pose.span) / 2;
        const halfH = (aspect >= 1 ? pose.span : pose.span / aspect) / 2;
        this.camera.left = -halfW;
        this.camera.right = halfW;
        this.camera.top = halfH;
        this.camera.bottom = -halfH;
        this.camera.updateProjectionMatrix();
      }
      this.renderer?.setSize(w, h);
      return;
    }
    const { width, height } = this.view;
    this.camera.left = -width / 2;
    this.camera.right = width / 2;
    this.camera.top = height / 2;
    this.camera.bottom = -height / 2;
    this.camera.updateProjectionMatrix();
    this.renderer?.setSize(w, h);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (!this.canvas || this.door) return;
    this.placeCamera();
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.active);
    // A tap on a pickable object (house, sign) carries its id; the room decides what it means.
    const pickables: Object3D[] = [];
    this.scene.traverse((o) => {
      if (typeof o.userData['pick'] === 'string') pickables.push(o);
    });
    const picked = this.raycaster.intersectObjects(pickables, true)[0];
    let pick: string | null = null;
    for (let o: Object3D | null = picked?.object ?? null; o; o = o.parent) {
      const id: unknown = o.userData['pick'];
      if (typeof id === 'string') {
        pick = id;
        break;
      }
    }
    const hit = this.raycaster.ray.intersectPlane(this.ground, new Vector3());
    // A tilted camera may look past the ground; a tap on an object still counts.
    if (hit) this.actions.setTarget({ x: hit.x, z: hit.z }, pick);
    else if (pick) this.actions.setTarget({ x: 0, z: 0 }, pick);
  };
}

const IDLE: ActionState = {
  move: { x: 0, y: 0 },
  interact: false,
  cancel: false,
  glasses: false,
  target: null,
  pick: null,
};

function reducedMotion(): boolean {
  return (
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  );
}

function createRenderer(): WebGLRenderer | null {
  try {
    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(BACKGROUND);
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    return renderer;
  } catch {
    return null;
  }
}
