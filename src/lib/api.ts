import { apiBase } from './config';
import { auth } from './auth.svelte';
import { track } from './busy.svelte';
import type { CardInfo, Movement, Plan, Rates } from './types';

export type Resource = 'movements' | 'plans';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

async function send(method: string, path: string, body: unknown, token: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return await fetch(apiBase() + path, {
      method,
      signal: ctrl.signal,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } finally {
    clearTimeout(timer);
  }
}

async function request<T>(method: string, path: string, body?: unknown, ms = 20000): Promise<T> {
  if (!apiBase()) throw new ApiError('API desactivada', 0);
  let token = await auth.accessToken();
  if (!token) throw new ApiError('Sin sesión', 401, 'UNAUTHORIZED');
  try {
    let res = await send(method, path, body, token, ms);
    if (res.status === 401) {
      // El access token venció (o lo rotaron desde otra pestaña): se renueva y se reintenta una vez.
      if (!(await auth.refresh(token))) throw new ApiError('Sesión vencida', 401, 'UNAUTHORIZED');
      token = auth.session?.accessToken ?? token;
      res = await send(method, path, body, token, ms);
    }
    const text = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      let code: string | undefined;
      try {
        const d = JSON.parse(text);
        msg = d.error ?? msg;
        code = d.code;
      } catch {
        /* cuerpo que no es JSON */
      }
      throw new ApiError(msg, res.status, code);
    }
    return (text ? JSON.parse(text) : undefined) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Sin conexión', 0);
  }
}

const OPTIONAL: Record<Resource, string[]> = {
  movements: ['currency', 'fx', 'billMonth', 'endMonth', 'card', 'note'],
  plans: ['currency', 'fx', 'rate', 'card', 'lender', 'note', 'paidMonths', 'paidAmounts'],
};

/** Cuerpo para la API: sin id ni marcas locales. Al actualizar, los opcionales vacíos van en null para borrarlos. */
export function toRemote(res: Resource, item: Movement | Plan, forUpdate = false): Record<string, unknown> {
  const o = JSON.parse(JSON.stringify(item)) as Record<string, unknown>;
  delete o.id;
  delete o.unsynced;
  if (forUpdate) for (const k of OPTIONAL[res]) if (!(k in o)) o[k] = null;
  return o;
}

/** Todo lo que la cuenta guarda, tal como lo devuelve GET /state. */
export interface RemoteState {
  movements: Record<string, unknown>[];
  plans: Record<string, unknown>[];
  cards: CardInfo[];
  categories: { income: string[]; expense: string[]; investment: string[] };
  rates: Rates;
  settings: { headerRate: 'USD' | 'UVA'; theme: 'auto' | 'light' | 'dark' };
}

export type DocKind = 'cards' | 'categories' | 'rates' | 'settings';

export const api = {
  async list(res: Resource): Promise<Record<string, unknown>[]> {
    const d = await track(request<unknown>('GET', `/${res}`));
    return Array.isArray(d) ? d : [];
  },
  create: (res: Resource, body: Record<string, unknown>) =>
    track(request<{ id: string | number }>('POST', `/${res}`, body)),
  update: (res: Resource, id: string, body: Record<string, unknown>) =>
    track(request<unknown>('PUT', `/${res}/${encodeURIComponent(id)}`, body)),
  remove: (res: Resource, id: string) => track(request<unknown>('DELETE', `/${res}/${encodeURIComponent(id)}`)),

  /** Movimientos, planes, tarjetas, categorías, cotizaciones y preferencias en un solo pedido. */
  getState: () => track(request<RemoteState>('GET', '/state')),
  /** Reemplaza todo lo de la cuenta. Devuelve el estado nuevo, con los ids que asignó el servidor. */
  putState: (body: Record<string, unknown>) => track(request<RemoteState>('PUT', '/state', body, 60000)),
  /** Guarda un documento chico (tarjetas, categorías, cotizaciones o preferencias). */
  putDoc: (kind: DocKind, body: unknown) => track(request<unknown>('PUT', `/${kind}`, body)),
};
