/** Qué series se ven en los gráficos. Se comparte entre Inicio y Proyección. */
class ChartFilter {
  hidden = $state<string[]>([]);

  shown(key: string) {
    return !this.hidden.includes(key);
  }

  toggle(key: string) {
    this.hidden = this.hidden.includes(key) ? this.hidden.filter((k) => k !== key) : [...this.hidden, key];
  }

  reset() {
    this.hidden = [];
  }
}

export const chartFilter = new ChartFilter();
