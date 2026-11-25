export const ROUTES = ['inicio', 'movimientos', 'nuevo', 'cuotas', 'proyeccion', 'ajustes'] as const;
export type Route = (typeof ROUTES)[number];

function fromHash(): Route {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace(/^#/, '');
  return (ROUTES as readonly string[]).includes(h) ? (h as Route) : 'inicio';
}

class Router {
  /** Al abrir la app siempre se arranca en Inicio, sin importar el # con el que se abrió el link. */
  route = $state<Route>('inicio');
  /** Datos efímeros para la vista destino (p. ej. qué editar). No van en la URL. */
  params = $state<Record<string, string>>({});

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      } catch {
        /* sin acceso al historial */
      }
      window.addEventListener('hashchange', () => {
        this.route = fromHash();
      });
    }
  }

  go(r: Route, params: Record<string, string> = {}) {
    this.params = params;
    try {
      if (location.hash !== '#' + r) location.hash = r;
    } catch {
      /* sin acceso al hash */
    }
    this.route = r;
    try {
      window.scrollTo({ top: 0 });
    } catch {}
  }
}

export const router = new Router();
