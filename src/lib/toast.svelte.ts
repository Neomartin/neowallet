interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

class Toasts {
  items = $state<Toast[]>([]);
  #n = 0;

  show(text: string, action?: Toast['action'], ms = 5000) {
    const id = ++this.#n;
    this.items = [...this.items.slice(-2), { id, text, action }];
    setTimeout(() => this.dismiss(id), ms);
  }

  dismiss(id: number) {
    this.items = this.items.filter((t) => t.id !== id);
  }
}

export const toasts = new Toasts();
