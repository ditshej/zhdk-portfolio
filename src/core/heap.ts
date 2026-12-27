/**
 * Binary min-heap. Items with equal priority come out in insertion order
 * (first in, first out), so a search that used to scan a list linearly keeps
 * its tie-breaking. Pure logic, no dependency.
 */
export class MinHeap<T> {
  private items: { value: T; priority: number; seq: number }[] = [];
  private counter = 0;

  get size(): number {
    return this.items.length;
  }

  push(value: T, priority: number): void {
    this.items.push({ value, priority, seq: this.counter++ });
    this.up(this.items.length - 1);
  }

  /** Removes and returns the item with the lowest priority; undefined when empty. */
  pop(): T | undefined {
    const top = this.items[0];
    if (!top) return undefined;
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      this.down(0);
    }
    return top.value;
  }

  private less(a: number, b: number): boolean {
    const x = this.items[a] as { priority: number; seq: number };
    const y = this.items[b] as { priority: number; seq: number };
    return (
      x.priority < y.priority || (x.priority === y.priority && x.seq < y.seq)
    );
  }

  private swap(a: number, b: number): void {
    const t = this.items[a] as (typeof this.items)[number];
    this.items[a] = this.items[b] as (typeof this.items)[number];
    this.items[b] = t;
  }

  private up(i: number): void {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }

  private down(i: number): void {
    const n = this.items.length;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < n && this.less(l, m)) m = l;
      if (r < n && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m);
      i = m;
    }
  }
}
