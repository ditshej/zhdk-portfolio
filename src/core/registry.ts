import type { RoomModule } from './room';

/** Holds all rooms. The first registered room is the start room. */
export class RoomRegistry {
  private readonly modules = new Map<string, RoomModule>();

  register(module: RoomModule): this {
    if (this.modules.has(module.id)) {
      throw new Error(`Room already registered: ${module.id}`);
    }
    this.modules.set(module.id, module);
    return this;
  }

  has(id: string): boolean {
    return this.modules.has(id);
  }

  list(): RoomModule[] {
    return [...this.modules.values()];
  }

  get startRoom(): RoomModule {
    const first = this.modules.values().next();
    if (first.done) throw new Error('No rooms registered');
    return first.value;
  }

  /** Unknown or empty id falls back to the start room. */
  resolve(id: string | null | undefined): RoomModule {
    return (id ? this.modules.get(id) : undefined) ?? this.startRoom;
  }
}
