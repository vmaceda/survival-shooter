import { el } from './dom.ts';

export class DebugOverlay {
  public readonly root: HTMLElement;
  private visible = false;

  constructor() {
    this.root = el('aside', {
      class: 'debug-overlay',
      'aria-label': 'Performance Debug Overlay',
    });
    this.root.style.display = 'none';
  }

  toggle(): void {
    this.visible = !this.visible;
    this.root.style.display = this.visible ? 'block' : 'none';
  }

  isVisible(): boolean {
    return this.visible;
  }

  update(stats: {
    fps: number;
    frameMs: number;
    zombies: number;
    projectiles: number;
    squadPower: number;
    squadVisual: number;
  }): void {
    if (!this.visible) return;
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const heapMb = mem ? `${(mem.usedJSHeapSize / (1024 * 1024)).toFixed(1)} MB` : 'N/A';
    this.root.textContent =
      `FPS: ${stats.fps} (${stats.frameMs.toFixed(1)} ms)\n` +
      `Zombies: ${stats.zombies} | Projectiles: ${stats.projectiles}\n` +
      `Squad: ${stats.squadPower} (Vis: ${stats.squadVisual})\n` +
      `JS Heap: ${heapMb}`;
    this.root.style.whiteSpace = 'pre';
  }
}
