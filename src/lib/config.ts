/**
 * API propia de NeoWallet (neowallet-backend). Se puede cambiar al compilar con VITE_API_URL
 * o a mano en Ajustes → Conexión con la API.
 */
// `||` y no `??`: una variable sin definir en el CI llega como cadena vacía y tiene que usar el valor por defecto.
export const DEFAULT_API: string = (import.meta.env.VITE_API_URL as string | undefined) || 'https://neowallet-backend.vercel.app/api/v1';

/** ID de cliente de OAuth de Google (es público). Sin valor, el botón "Continuar con Google" no aparece. */
export const GOOGLE_CLIENT_ID: string = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';

const KEY = 'neowallet:api';

/** ¿Corre como página de Claude? Ahí el navegador bloquea las conexiones a otros sitios. */
export function inClaude(): boolean {
  return typeof (globalThis as any).claude?.use === 'function';
}

/** URL base de la API. Vacía = desactivada (solo se guarda en este dispositivo). */
export function apiBase(): string {
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) {
      // Quien tenía guardada la URL de mockapi (la API provisoria anterior) pasa a la nueva.
      if (/mockapi\.io/i.test(v)) localStorage.removeItem(KEY);
      else return v.trim().replace(/\/+$/, '');
    }
  } catch {
    /* sin almacenamiento */
  }
  return inClaude() ? '' : DEFAULT_API;
}

export function setApiBase(url: string) {
  try {
    localStorage.setItem(KEY, url.trim().replace(/\/+$/, ''));
  } catch {
    /* sin almacenamiento */
  }
}
