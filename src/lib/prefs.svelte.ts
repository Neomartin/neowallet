import { notifySettingsChanged } from './settingsSync';

/** Preferencias. Se guardan en este dispositivo y, con sesión iniciada, también en tu cuenta. */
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

  /** `silent`: el valor viene de la cuenta, así que no hay que volver a subirlo. */
  setHeaderRate(k: RateKey, opts: { silent?: boolean } = {}) {
    this.headerRate = k;
    try {
      localStorage.setItem(KEY, k);
    } catch {
      /* sin almacenamiento */
    }
    if (!opts.silent) notifySettingsChanged();
  }
}

export const prefs = new Prefs();
