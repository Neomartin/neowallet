/** Preferencias de este dispositivo (no se sincronizan). */
export type RateKey = 'USD' | 'UVA';
const KEY = 'neowallet:headerRate';

function read(): RateKey {
  try {
    return localStorage.getItem(KEY) === 'UVA' ? 'UVA' : 'USD';
  } catch {
    return 'USD';
  }
}

class Prefs {
  /** Qué cotización se ve en el encabezado. */
  headerRate = $state<RateKey>(read());

  setHeaderRate(k: RateKey) {
    this.headerRate = k;
    try {
      localStorage.setItem(KEY, k);
    } catch {
      /* sin almacenamiento */
    }
  }
}

export const prefs = new Prefs();
