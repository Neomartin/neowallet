/**
 * Aviso de "cambió una preferencia". theme y prefs lo emiten; el store lo escucha para subirla a la cuenta.
 * Es un módulo aparte para que theme y prefs no tengan que importar el store (que ya los importa a ellos).
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export function onSettingsChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifySettingsChanged(): void {
  for (const fn of listeners) fn();
}
