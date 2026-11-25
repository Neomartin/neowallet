/** API provisoria (mockapi.io) donde se guardan movimientos y planes. */
export const DEFAULT_API = 'https://6b06485e57fa1297bb559998.mockapi.io/api/v1';

const KEY = 'neowallet:api';

/** ¿Corre como página de Claude? Ahí el navegador bloquea las conexiones a otros sitios. */
export function inClaude(): boolean {
  return typeof (globalThis as any).claude?.use === 'function';
}

/** URL base de la API. Vacía = desactivada (solo se guarda en este dispositivo). */
export function apiBase(): string {
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) return v.trim().replace(/\/+$/, '');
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
