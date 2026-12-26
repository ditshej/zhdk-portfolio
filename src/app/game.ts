import {
  OrthographicCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { ActionTracker } from '../core/actions';
import type { RoomRegistry } from '../core/registry';
import type { Room, RoomModule } from '../core/room';

const VIEW_SIZE = 14; // visible world height of the orthographic camera
const BACKGROUND = 0xf6efe4;

export class Game {
  readonly actions = new ActionTracker();
  /** Null when the browser cannot create a WebGL context; logic and menu keep working. */
  readonly canvas: HTMLCanvasElement | null;
  private readonly renderer: WebGLRenderer | null;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  private readonly raycaster = new Raycaster();
  private readonly ground = new Plane(new Vector3(0, 1, 0), 0);
  private room: Room | null = null;
  private roomModule: RoomModule | null = null;
  private last = 0;
  private frame = 0;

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

    this.camera.position.set(10, 10, 10);
    this.camera.lookAt(0, 0, 0);

    window.addEventListener('resize', this.resize);
    this.canvas?.addEventListener('pointerdown', this.onPointerDown);
    this.resize();
  }

  get currentRoom(): RoomModule | null {
    return this.roomModule;
  }

  /** Mounts the room with this id; unknown ids lead to the start room. Returns the active room. */
  switchRoom(id: string | null): RoomModule {
    const next = this.registry.resolve(id);
    if (this.roomModule?.id === next.id) return next;
    this.room?.unmount();
    this.actions.setTarget(null);
    this.room = next.create();
    this.roomModule = next;
    this.room.mount({
      scene: this.scene,
      clearTarget: () => this.actions.clearTarget(),
    });
    return next;
  }

  debugState(): Record<string, unknown> {
    return { room: this.roomModule?.id ?? null, ...this.room?.debugState?.() };
  }

  start(): void {
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min((now - this.last) / 1000, 0.1);
      this.last = now;
      this.room?.update(dt, this.actions.poll());
      this.renderer?.render(this.scene, this.camera);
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

  private readonly resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / h;
    // Keep the whole floor visible on narrow (portrait) screens too.
    const height = aspect < 1 ? VIEW_SIZE / aspect : VIEW_SIZE;
    const width = height * aspect;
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
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.ground, new Vector3());
    if (hit) this.actions.setTarget({ x: hit.x, z: hit.z });
  };
}

function createRenderer(): WebGLRenderer | null {
  try {
    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(BACKGROUND);
    return renderer;
  } catch {
    return null;
  }
}
