/**
 * Zoom horizontal para los gráficos por mes: cuántos meses se ven (count) y desde cuál (start).
 * Se maneja con botones, Ctrl + rueda, pellizco con dos dedos y arrastre para desplazarse.
 */
export class Zoom {
  start = $state(0);
  count = $state(0);
  len = $state(0);
  /** true mientras dura (y un instante después de) un arrastre, para no tomarlo como un toque. */
  dragged = false;

  #pts = new Map<number, { x: number }>();
  #lastDist = 0;
  #acc = 0;
  #moved = 0;

  get zoomed() {
    return this.count < this.len;
  }

  /** Avisa cuántos meses hay en total; si cambia la cantidad, vuelve a verse todo. */
  setLen(n: number) {
    if (n !== this.len) {
      this.len = n;
      this.start = 0;
      this.count = n;
    }
  }

  reset() {
    this.start = 0;
    this.count = this.len;
  }

  #clampStart(s: number, count = this.count) {
    return Math.max(0, Math.min(this.len - count, s));
  }

  /** factor > 1 acerca (menos meses), < 1 aleja. center: 0 a 1, punto del gráfico que queda fijo. */
  zoom(factor: number, center = 0.5) {
    if (this.len <= 3) return;
    let next = Math.round(this.count / factor);
    if (next === this.count) next += factor > 1 ? -1 : 1;
    next = Math.max(3, Math.min(this.len, next));
    const focus = this.start + this.count * center;
    this.start = this.#clampStart(Math.round(focus - next * center), next);
    this.count = next;
  }

  pan(months: number) {
    this.start = this.#clampStart(this.start + months);
  }

  wheel(e: WheelEvent, plotLeft: number, plotWidth: number, host: HTMLElement) {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const r = host.getBoundingClientRect();
    const c = plotWidth > 0 ? Math.max(0, Math.min(1, (e.clientX - r.left - plotLeft) / plotWidth)) : 0.5;
    this.zoom(e.deltaY < 0 ? 1.25 : 0.8, c);
  }

  down(e: PointerEvent) {
    this.#pts.set(e.pointerId, { x: e.clientX });
    this.#acc = 0;
    this.#moved = 0;
    if (this.#pts.size === 2) this.#lastDist = this.#dist();
  }

  move(e: PointerEvent, slot: number, plotLeft: number, plotWidth: number, host: HTMLElement) {
    const p = this.#pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    p.x = e.clientX;
    if (this.#pts.size >= 2) {
      this.dragged = true;
      const d = this.#dist();
      if (this.#lastDist > 0) {
        const ratio = d / this.#lastDist;
        if (ratio > 1.12 || ratio < 0.89) {
          const xs = [...this.#pts.values()].map((q) => q.x);
          const mid = (xs[0] + xs[1]) / 2;
          const r = host.getBoundingClientRect();
          const c = plotWidth > 0 ? Math.max(0, Math.min(1, (mid - r.left - plotLeft) / plotWidth)) : 0.5;
          this.zoom(ratio, c);
          this.#lastDist = d;
        }
      }
      return;
    }
    if (!this.zoomed || slot <= 0) return;
    this.#moved += Math.abs(dx);
    if (this.#moved > 6) this.dragged = true;
    this.#acc += dx;
    const months = Math.trunc(this.#acc / slot);
    if (months !== 0) {
      this.pan(-months);
      this.#acc -= months * slot;
    }
  }

  up(e: PointerEvent) {
    this.#pts.delete(e.pointerId);
    this.#lastDist = this.#pts.size === 2 ? this.#dist() : 0;
    if (this.#pts.size === 0) setTimeout(() => (this.dragged = false), 0);
  }

  #dist() {
    const xs = [...this.#pts.values()].map((q) => q.x);
    return Math.abs(xs[0] - xs[1]);
  }
}
