export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  /** Acciones que borran o reemplazan datos: el botón va en rojo. */
  danger?: boolean;
}

/** Diálogo de confirmación compartido: `await confirmDialog.ask({...})` devuelve true si se aceptó. */
class ConfirmDialog {
  req = $state<ConfirmOptions | null>(null);
  #resolve: ((ok: boolean) => void) | null = null;

  ask(opts: ConfirmOptions): Promise<boolean> {
    this.#resolve?.(false);
    this.req = opts;
    return new Promise((res) => (this.#resolve = res));
  }

  answer(ok: boolean) {
    const r = this.#resolve;
    this.#resolve = null;
    this.req = null;
    r?.(ok);
  }
}

export const confirmDialog = new ConfirmDialog();
