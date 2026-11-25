/** Tema de la app: automático (sigue al sistema), claro u oscuro. Se guarda en este dispositivo. */
export type ThemeMode = 'auto' | 'light' | 'dark';

const KEY = 'neowallet:theme';

function read(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

class Theme {
  mode = $state<ThemeMode>(read());
  #systemDark = $state(typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)').matches : false);

  constructor() {
    if (typeof matchMedia === 'function') {
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => (this.#systemDark = e.matches));
    }
    this.apply();
  }

  /** ¿Se está viendo en oscuro ahora? */
  get dark() {
    return this.mode === 'dark' || (this.mode === 'auto' && this.#systemDark);
  }

  apply() {
    try {
      if (this.mode === 'auto') delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = this.mode;
    } catch {
      /* sin DOM */
    }
  }

  set(mode: ThemeMode) {
    this.mode = mode;
    try {
      if (mode === 'auto') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, mode);
    } catch {
      /* sin almacenamiento */
    }
    this.apply();
  }

  /** Alterna entre claro y oscuro respecto de lo que se está viendo. */
  toggle() {
    this.set(this.dark ? 'light' : 'dark');
  }
}

export const theme = new Theme();
