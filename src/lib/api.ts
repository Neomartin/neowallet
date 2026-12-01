import { apiBase } from './config';
import { track } from './busy.svelte';
import type { Movement, Plan } from './types';

export type Resource = 'movements' | 'plans';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, ms = 12000): Promise<T> {
  const base = apiBase();
  if (!base) throw new ApiError('API desactivada', 0);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(base + path, {
      method,
      signal: ctrl.signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new ApiError(`HTTP ${res.status}`, res.status);
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('Sin conexión', 0);
  } finally {
    clearTimeout(timer);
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

export const api = {
  async list(res: Resource): Promise<Record<string, unknown>[]> {
    try {
      const d = await track(request<unknown>('GET', `/${res}`));
      return Array.isArray(d) ? d : [];
    } catch (e) {
      // mockapi responde 404 cuando el recurso todavía no tiene registros.
      if (e instanceof ApiError && e.status === 404) return [];
      throw e;
    }
  },
  create: (res: Resource, body: Record<string, unknown>) =>
    track(request<{ id: string | number }>('POST', `/${res}`, body)),
  update: (res: Resource, id: string, body: Record<string, unknown>) =>
    track(request<unknown>('PUT', `/${res}/${encodeURIComponent(id)}`, body)),
  remove: (res: Resource, id: string) => track(request<unknown>('DELETE', `/${res}/${encodeURIComponent(id)}`)),
};
