import {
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
import { ActionTracker, type Point } from '../core/actions';
import type { I18n, TranslationKey } from '../i18n';
import type { RoomRegistry } from '../core/registry';
import type { CameraPose, Room, RoomModule } from '../core/room';
import { CAMERA_OFFSET } from '../core/occlusion';
import { clampFocus, parkOverhang, viewSize, type View } from '../core/camera';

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
  /** Set by the entry: leads to another room (changes the URL). */
  onNavigate: (id: string) => void = () => {};
  private readonly raycaster = new Raycaster();
  private readonly ground = new Plane(new Vector3(0, 1, 0), 0);
  private room: Room | null = null;
  private roomModule: RoomModule | null = null;
  /** Set by the entry: shows or hides the room notice. */
  onNotice: (keys: readonly TranslationKey[] | null) => void = () => {};
  private i18n: I18n | null = null;
  private focus = new Vector3();
  private focusGoal = new Vector3();
  private wanted: Point = { x: 0, z: 0 };
  private cameraBounds: number | null = null;
  private cameraKeep: readonly Point[] = [];
  private view: View = viewSize(1);
  private last = 0;
  /** Simulation speed factor (1 = real time). Only the dev/e2e test hook changes it. */
  timeScale = 1;
  private frame = 0;
  private shadowsOn = false;

  constructor(
    private readonly registry: RoomRegistry,
    container: HTMLElement,
  ) {
    this.renderer = createRenderer();
    this.canvas = this.renderer?.domElement ?? null;
    if (this.renderer && this.canvas) {
      this.canvas.setAttribute('aria-hidden', 'true');
      container.appendChild(this.canvas);
    }

    this.placeCamera();

    window.addEventListener('resize', this.resize);
    this.canvas?.addEventListener('pointerdown', this.onPointerDown);
    this.resize();
  }

  /** Gives rooms access to texts and language changes. Call before the first room is mounted. */
  setI18n(i18n: I18n): void {
    this.i18n = i18n;
  }

  /** The mounted room instance (for the dev/e2e test hook). */
  get activeRoom(): Room | null {
    return this.room;
  }

  get currentRoom(): RoomModule | null {
    return this.roomModule;
  }

  /** Mounts the room with this id; unknown ids lead to the start room. Returns the active room. */
  switchRoom(id: string | null): RoomModule {
    const next = this.registry.resolve(id);
    if (this.roomModule?.id === next.id) return next;
    this.room?.unmount();
    this.onNotice(null);
    this.actions.setTarget(null);
    this.focus.set(0, 0, 0);
    this.focusGoal.set(0, 0, 0);
    this.wanted = { x: 0, z: 0 };
    this.cameraBounds = null;
    this.cameraKeep = [];
    this.pose = null;
    this.resize();
    this.room = next.create();
    this.roomModule = next;
    this.room.mount({
      scene: this.scene,
      clearTarget: () => this.actions.clearTarget(),
      setCameraFocus: (p: Point, snap = false) => {
        this.wanted = p;
        this.updateFocusGoal();
        if (snap) this.focus.copy(this.focusGoal);
      },
      setCameraBounds: (radius) => {
        this.cameraBounds = radius;
        this.updateFocusGoal();
      },
      setCameraKeep: (points) => {
        this.cameraKeep = points ?? [];
        this.updateFocusGoal();
      },
      setNotice: (keys) => this.onNotice(keys),
      setCameraPose: (pose) => {
        this.pose = pose;
        this.resize();
      },
      holdAction: (action, on) => this.actions.hold(action, on),
      goToRoom: (id) => this.onNavigate(id),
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

  debugState(): Record<string, unknown> {
    const focus = { x: this.focus.x, z: this.focus.z };
    return {
      room: this.roomModule?.id ?? null,
      shadows: this.shadowsOn,
      ...this.room?.debugState?.(),
      camera: {
        focus,
        view: this.view,
        overhang:
          this.cameraBounds === null
            ? 0
            : parkOverhang(focus, this.view, this.cameraBounds),
      },
    };
  }

  start(): void {
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - this.last) / 1000, 0.1);
      this.last = now;
      // Test time factor: simulate several sub-steps (each at most 0.1 s) per rendered frame.
      const steps = Math.max(1, Math.ceil(this.timeScale * dt * 10));
      const stepDt = (dt * this.timeScale) / steps;
      for (let i = 0; i < steps; i++) {
        this.room?.update(stepDt, this.actions.poll());
        this.updateFocusGoal();
        // Follow the focus smoothly (frame-rate independent).
        this.focus.lerp(this.focusGoal, 1 - Math.exp(-8 * stepDt));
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
    this.renderer?.dispose();
  }

  /** Screen position of a world point (`y` = height, 0 = floor) in client pixels (for tests). */
  project(x: number, z: number, y = 0): { x: number; y: number } {
    const v = new Vector3(x, y, z).project(this.active);
    const rect = this.canvas?.getBoundingClientRect();
    const left = rect?.left ?? 0;
    const top = rect?.top ?? 0;
    const w = rect?.width ?? window.innerWidth;
    const h = rect?.height ?? window.innerHeight;
    return { x: left + ((v.x + 1) / 2) * w, y: top + ((1 - v.y) / 2) * h };
  }

  /** The wanted focus, kept inside the park bounds (the view size can change on resize). */
  private updateFocusGoal(): void {
    const p =
      this.cameraBounds === null
        ? this.wanted
        : clampFocus(
            this.wanted,
            this.wanted,
            this.view,
            this.cameraBounds,
            this.cameraKeep,
          );
    this.focusGoal.set(p.x, 0, p.z);
  }

  private get active(): OrthographicCamera | PerspectiveCamera {
    return this.pose?.fov ? this.perspective : this.camera;
  }

  private placeCamera(): void {
    const pose = this.pose;
    if (pose) {
      const cam = this.active;
      cam.position.set(...pose.position);
      cam.lookAt(...pose.target);
      cam.updateMatrixWorld();
      return;
    }
    const f = this.focus;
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
    this.view = viewSize(w / h);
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
    if (!this.canvas) return;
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
