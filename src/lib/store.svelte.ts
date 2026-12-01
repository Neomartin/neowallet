import { DEFAULT_CARDS, emptyState, sampleState } from './sample';
import { api, ApiError, toRemote, type DocKind, type RemoteState, type Resource } from './api';
import { apiOn, auth } from './auth.svelte';
import { track } from './busy.svelte';
import { fetchBlue, fetchUva, isStale } from './rates';
import { onSettingsChanged } from './settingsSync';
import { SNAPSHOT } from './snapshot';
import { prefs } from './prefs.svelte';
import { theme } from './theme.svelte';
import { toasts } from './toast.svelte';
import type { CardInfo, Currency, Movement, Plan, Rate, Rates, WalletState } from './types';
import { fmtRate, uid } from './format';

const RATE_NAME = { USD: 'Dólar blue', UVA: 'UVA' } as const;
const RATE_LOWER = { USD: 'el dólar blue', UVA: 'la UVA' } as const;

const LS_KEY = 'neowallet:v1';

type SyncStatus = 'local' | 'connecting' | 'synced' | 'saving' | 'offline';
type ApiStatus = 'idle' | 'loading' | 'ok' | 'error';
/** Resultado de guardar: en la API, solo en este dispositivo (API desactivada) o con error. */
export type SaveResult = 'saved' | 'local' | 'failed';

type Item = Movement | Plan;

function readLocal(): WalletState | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? normalize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocal(s: WalletState) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {
    /* sin almacenamiento: seguimos en memoria */
  }
}

// Tarjetas, categorías, cotizaciones y preferencias se suben como un documento entero. Lo que todavía
// no llegó a la cuenta se recuerda acá, para no perderlo si se cierra la app o no hay conexión.
const DOCS_KEY = 'neowallet:pendingDocs';
const DOC_KINDS: readonly DocKind[] = ['cards', 'categories', 'rates', 'settings'];

function readPendingDocs(): Set<DocKind> {
  try {
    const a = JSON.parse(localStorage.getItem(DOCS_KEY) ?? '[]');
    return new Set(Array.isArray(a) ? a.filter((k): k is DocKind => DOC_KINDS.includes(k)) : []);
  } catch {
    return new Set();
  }
}

function writePendingDocs(s: Set<DocKind>) {
  try {
    if (s.size) localStorage.setItem(DOCS_KEY, JSON.stringify([...s]));
    else localStorage.removeItem(DOCS_KEY);
  } catch {
    /* sin almacenamiento */
  }
}

const rateStamp = (r?: Rate) => (r ? Date.parse(r.fetchedAt ?? r.date) || 0 : 0);

/** ¿Conviene quedarse con la cotización de la cuenta? Sí si no hay local, si es manual y la local no, o si es más nueva. */
function remoteRateWins(local: Rate | undefined, remote: Rate | undefined): boolean {
  if (!remote) return false;
  if (!local) return true;
  if (remote.source === 'manual' && local.source !== 'manual') return true;
  if (local.source === 'manual' && remote.source !== 'manual') return false;
  return rateStamp(remote) > rateStamp(local);
}

/** Valida y completa un estado que viene de afuera (localStorage, nube o importación). */
export function normalize(input: unknown): WalletState | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Partial<WalletState>;
  if (!Array.isArray(o.movements) || !Array.isArray(o.plans)) return null;
  const base = emptyState();
  const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : Number(v) || 0);
  const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
  const cur = (v: unknown): Currency | undefined => (v === 'USD' || v === 'UVA' ? v : undefined);
  const pos = (v: unknown) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : undefined);
  const ym = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) ? v : undefined);
  const rate = (r: any): Rate | undefined =>
    r && pos(r.value)
      ? { value: r.value, buy: pos(r.buy), prev: pos(r.prev), date: str(r.date), source: r.source === 'manual' ? 'manual' : r.source === 'snapshot' ? 'snapshot' : 'auto', fetchedAt: r.fetchedAt ? str(r.fetchedAt) : undefined }
      : undefined;
  const rates: Rates = {};
  const rUsd = rate((o as any).rates?.USD);
  const rUva = rate((o as any).rates?.UVA);
  if (rUsd) rates.USD = rUsd;
  if (rUva) rates.UVA = rUva;
  return {
    version: 1,
    sample: Boolean(o.sample),
    rates,
    categories: {
      income: Array.isArray(o.categories?.income) ? o.categories!.income.map(String) : base.categories.income,
      expense: Array.isArray(o.categories?.expense) ? o.categories!.expense.map(String) : base.categories.expense,
      investment: Array.isArray((o.categories as any)?.investment) ? (o.categories as any).investment.map(String) : base.categories.investment,
    },
    cards: Array.isArray(o.cards)
      ? o.cards
          .map((c: any): CardInfo => (typeof c === 'string' ? { name: c } : { name: str(c?.name), bank: c?.bank ? str(c.bank) : undefined, limit: pos(c?.limit) }))
          .filter((c) => c.name)
      : structuredClone(DEFAULT_CARDS),
    movements: o.movements.map((m: any): Movement => ({
      id: str(m.id) || uid(),
      kind: m.kind === 'income' ? 'income' : m.kind === 'investment' ? 'investment' : 'expense',
      description: str(m.description),
      amount: num(m.amount),
      currency: m.currency === 'USD' ? 'USD' : undefined,
      fx: pos(m.fx),
      billMonth: ym(m.billMonth),
      category: str(m.category),
      date: /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : new Date().toISOString().slice(0, 10),
      recurring: Boolean(m.recurring),
      endMonth: /^\d{4}-\d{2}$/.test(m.endMonth) ? m.endMonth : undefined,
      card: m.card ? str(m.card) : undefined,
      note: m.note ? str(m.note) : undefined,
      unsynced: m.unsynced === 'create' || m.unsynced === 'update' ? m.unsynced : undefined,
    })),
    plans: o.plans.map((p: any): Plan => ({
      id: str(p.id) || uid(),
      type: p.type === 'prestamo' ? 'prestamo' : 'cuotas',
      description: str(p.description),
      category: str(p.category),
      principal: num(p.principal),
      installments: Math.max(1, Math.round(num(p.installments))),
      installmentAmount: num(p.installmentAmount),
      currency: cur(p.currency),
      fx: pos(p.fx),
      rate: p.rate == null ? undefined : num(p.rate),
      firstMonth: /^\d{4}-\d{2}$/.test(p.firstMonth) ? p.firstMonth : new Date().toISOString().slice(0, 7),
      date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : new Date().toISOString().slice(0, 10),
      card: p.card ? str(p.card) : undefined,
      lender: p.type === 'prestamo' && p.lender ? str(p.lender) : undefined,
      note: p.note ? str(p.note) : undefined,
      paidMonths: Array.isArray(p.paidMonths) ? (p.paidMonths.filter((x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}$/.test(x)) as string[]) : undefined,
      paidAmounts: cleanAmounts(p.paidAmounts),
      unsynced: p.unsynced === 'create' || p.unsynced === 'update' ? p.unsynced : undefined,
    })),
  };
}

function cleanAmounts(v: unknown): Record<string, number> | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) if (/^\d{4}-\d{2}$/.test(k) && typeof n === 'number' && n > 0) out[k] = n;
  return Object.keys(out).length ? out : undefined;
}

class Wallet {
  state = $state<WalletState>(readLocal() ?? sampleState());
  sync = $state<SyncStatus>('local');
  apiStatus = $state<ApiStatus>(apiOn() ? 'loading' : 'idle');
  /** true mientras se hace la primera carga desde la API. */
  loading = $state(true);
  rateStatus = $state<Record<'USD' | 'UVA', 'idle' | 'loading' | 'ok' | 'error'>>({ USD: 'idle', UVA: 'idle' });
  /** El último pedido de cotización ni siquiera salió: la página no tiene acceso a internet. */
  rateBlocked = $state(false);

  #remote: { set(d: Record<string, unknown>): Promise<void> } | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #writing = false;
  #dirty = false;
  #deleting = new Map<string, Promise<boolean>>();
  #undone = new Set<string>();
  #pendingDocs = readPendingDocs();
  #docTimer: ReturnType<typeof setTimeout> | undefined;
  #docWriting = false;

  constructor() {
    this.#init();
    // Si algo tarda demasiado, mostramos igual lo que hay guardado en este dispositivo.
    setTimeout(() => (this.loading = false), 6000);
    // Tema y cotización del encabezado: cuando cambian, se suben a la cuenta.
    onSettingsChanged(() => this.#queueDoc('settings'));
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        if (this.pending || this.#pendingDocs.size) this.loadRemote();
      });
    }
  }

  async #init() {
    await track(this.#connect());
    this.#applySnapshot();
    this.refreshRates();
    await this.loadRemote();
    this.loading = false;
  }

  /** Cantidad de cambios que todavía no llegaron a la API. */
  get pending() {
    return this.state.movements.filter((m) => m.unsynced).length + this.state.plans.filter((p) => p.unsynced).length;
  }

  #list(res: Resource): Item[] {
    return res === 'movements' ? this.state.movements : this.state.plans;
  }

  // ——— cotizaciones ———

  /** Si no hay cotización (o es más vieja que la que trae la app), usamos el último valor conocido. */
  #applySnapshot() {
    for (const c of ['USD', 'UVA'] as const) {
      const cur = this.state.rates[c];
      const snap = SNAPSHOT[c];
      const older = cur && cur.source !== 'manual' && Date.parse(snap.date) > Date.parse(cur.date);
      if (!cur?.value || older) this.state.rates[c] = { ...snap };
    }
    this.#persist();
  }

  /** Pide las cotizaciones a internet. Sin force, solo las que están viejas. */
  async refreshRates(force = false, only?: 'USD' | 'UVA') {
    const jobs: Promise<void>[] = [];
    for (const c of ['USD', 'UVA'] as const) {
      if (only && c !== only) continue;
      const current = this.state.rates[c];
      if (!force && (current?.source === 'manual' || !isStale(current, c))) continue;
      if (this.rateStatus[c] === 'loading') continue;
      this.rateStatus[c] = 'loading';
      jobs.push(
        track(c === 'USD' ? fetchBlue() : fetchUva())
          .then((r) => {
            const before = this.state.rates[c]?.value;
            this.state.rates[c] = r;
            this.rateStatus[c] = 'ok';
            if (apiOn()) this.#queueDoc('rates');
            if (force) {
              const v = fmtRate(r.value);
              toasts.show(before === r.value ? `${RATE_NAME[c]} sin cambios: ${v}` : `${RATE_NAME[c]} actualizado: ${v}`);
            }
          })
          .catch((e) => {
            this.rateStatus[c] = 'error';
            // El navegador corta el pedido sin respuesta (TypeError): la página no tiene salida a internet,
            // como pasa dentro de Claude. Distinto de un error del servicio, que sí respondió.
            this.rateBlocked = e instanceof TypeError;
            if (force && this.rateBlocked) toasts.show(`Esta página no puede conectarse a internet, así que ${RATE_LOWER[c]} no se actualiza solo. Cargalo a mano tocando la cotización.`);
            else if (force) toasts.show(`No se pudo actualizar ${RATE_LOWER[c]}. Se mantiene el último valor.`, { label: 'Reintentar', icon: 'repeat', run: () => this.refreshRates(true, c) });
          }),
      );
    }
    if (!jobs.length) return;
    await Promise.all(jobs);
    this.#persist();
  }

  setManualRate(c: 'USD' | 'UVA', value: number) {
    if (!(value > 0)) return;
    this.state.rates[c] = { value, date: new Date().toISOString(), source: 'manual', fetchedAt: new Date().toISOString() };
    this.#persist();
    this.#queueDoc('rates');
  }

  // ——— persistencia local y en la cuenta de Claude ———

  #persist() {
    const snap = $state.snapshot(this.state) as WalletState;
    writeLocal(snap);
    if (!this.#remote) return;
    this.#dirty = true;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#flush(), 700);
  }

  async #flush() {
    if (!this.#remote || this.#writing || !this.#dirty) return;
    this.#writing = true;
    this.#dirty = false;
    this.sync = 'saving';
    try {
      const snap = $state.snapshot(this.state) as WalletState;
      await track(this.#remote.set({ state: snap as unknown as Record<string, unknown>, updatedAt: Date.now() }));
      this.sync = 'synced';
    } catch {
      this.sync = 'offline';
    } finally {
      this.#writing = false;
      if (this.#dirty) this.#flush();
    }
  }

  /** Si la app corre como página de Claude, guarda los datos en tu cuenta (privados). */
  async #connect() {
    const c = (globalThis as any).claude;
    if (!c?.use) return;
    this.sync = 'connecting';
    try {
      const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
      const id = db && user ? await user.id() : null;
      if (!db || !id) {
        this.sync = 'local';
        return;
      }
      const ref = db.collection('data/users/' + id).doc('wallet');
      const snap = await Promise.race([
        ref.get(),
        new Promise<null>((r) => setTimeout(() => r(null), 10000)),
      ]);
      if (!snap) {
        this.sync = 'offline';
        return;
      }
      this.#remote = ref;
      const remote = snap.exists ? normalize((snap.data() as any)?.state) : null;
      if (remote) {
        this.state = remote;
        writeLocal(remote);
        this.sync = 'synced';
      } else {
        // Primera vez en la nube: subimos lo que haya en este navegador.
        this.#dirty = true;
        await this.#flush();
      }
    } catch {
      this.sync = 'local';
    }
  }

  // ——— cuenta y API ———

  /** Cuerpo de PUT /state con lo que hay en este dispositivo. */
  #stateBody(s: WalletState): Record<string, unknown> {
    return {
      movements: s.movements.map((m) => toRemote('movements', m)),
      plans: s.plans.map((p) => toRemote('plans', p)),
      cards: s.cards,
      categories: s.categories,
      rates: s.rates,
      settings: { headerRate: prefs.headerRate, theme: theme.mode },
    };
  }

  /** Estado de la cuenta ya normalizado (con ids string). */
  #fromRemote(r: RemoteState): WalletState {
    const withId = (x: Record<string, unknown>) => ({ ...x, id: String(x.id ?? '') });
    return normalize({
      movements: r.movements.map(withId),
      plans: r.plans.map(withId),
      categories: r.categories,
      cards: r.cards,
      rates: r.rates,
    })!;
  }

  /**
   * Toma de la cuenta tarjetas, categorías, cotizaciones y preferencias, salvo lo que cambió acá y todavía no se subió.
   * Una cotización de la cuenta solo pisa a la local si es manual o más nueva.
   */
  #adoptDocs(remote: WalletState, settings: RemoteState['settings'] | undefined, pending: Set<DocKind>) {
    if (!pending.has('cards')) this.state.cards = remote.cards;
    if (!pending.has('categories')) this.state.categories = remote.categories;
    if (!pending.has('rates')) {
      for (const c of ['USD', 'UVA'] as const) {
        const r = remote.rates[c];
        if (r && remoteRateWins(this.state.rates[c], r)) this.state.rates[c] = r;
      }
    }
    if (!pending.has('settings') && settings) {
      theme.set(settings.theme, { silent: true });
      prefs.setHeaderRate(settings.headerRate, { silent: true });
    }
  }

  /** Reemplaza lo de este dispositivo por lo que devolvió la cuenta (con los ids que asignó el servidor). */
  #applyAccountState(saved: RemoteState) {
    const s = this.#fromRemote(saved);
    this.state.sample = false;
    this.state.movements = s.movements;
    this.state.plans = s.plans;
    this.state.cards = s.cards;
    this.state.categories = s.categories;
    for (const c of ['USD', 'UVA'] as const) {
      const r = s.rates[c];
      if (r && remoteRateWins(this.state.rates[c], r)) this.state.rates[c] = r;
    }
    theme.set(saved.settings.theme, { silent: true });
    prefs.setHeaderRate(saved.settings.headerRate, { silent: true });
    this.#pendingDocs.clear();
    writePendingDocs(this.#pendingDocs);
    this.#persist();
  }

  /**
   * Trae todo de la cuenta y sube lo que haya quedado pendiente.
   * Si la cuenta está vacía y hay datos propios en este dispositivo, los sube de una (primera vez).
   */
  async loadRemote(): Promise<boolean> {
    if (!apiOn()) {
      this.apiStatus = 'idle';
      return false;
    }
    this.apiStatus = 'loading';
    try {
      const remoteRaw = await api.getState();
      const remote = this.#fromRemote(remoteRaw);
      const local = $state.snapshot(this.state) as WalletState;
      const remoteEmpty = !remote.movements.length && !remote.plans.length;
      const pendingDocs = new Set(this.#pendingDocs);

      if (local.sample) {
        // Con datos de ejemplo no se sube nada: si la cuenta tiene datos, esos mandan.
        if (!remoteEmpty) {
          this.state.sample = false;
          this.state.movements = remote.movements;
          this.state.plans = remote.plans;
        }
        this.#adoptDocs(remote, remoteRaw.settings, pendingDocs);
        this.#persist();
        const docsOk = await this.#flushDocs();
        this.apiStatus = docsOk ? 'ok' : 'error';
        return docsOk;
      }

      const migrate = remoteEmpty && local.movements.length + local.plans.length > 0;
      if (migrate) {
        // Primera vez con datos propios: se suben todos en un solo pedido.
        try {
          const saved = await api.putState(this.#stateBody(local));
          this.#applyAccountState(saved);
          this.apiStatus = 'ok';
          toasts.show(`Subí ${local.movements.length + local.plans.length} registros a tu cuenta`);
          return true;
        } catch (e) {
          // Si el servidor rechazó algún dato, se prueba registro por registro para subir al menos lo válido.
          if (!(e instanceof ApiError && e.status === 400)) throw e;
        }
      }

      const pendM = migrate ? local.movements : local.movements.filter((m) => m.unsynced);
      const pendP = migrate ? local.plans : local.plans.filter((p) => p.unsynced);
      const [movements, mFailed] = await this.#push('movements', remote.movements, pendM);
      const [plans, pFailed] = await this.#push('plans', remote.plans, pendP);
      this.state.movements = movements as Movement[];
      this.state.plans = plans as Plan[];
      this.#adoptDocs(remote, remoteRaw.settings, pendingDocs);
      this.#persist();
      const docsOk = await this.#flushDocs();
      const failed = mFailed || pFailed || !docsOk;
      this.apiStatus = failed ? 'error' : 'ok';
      if (migrate && !failed) toasts.show(`Subí ${pendM.length + pendP.length} registros a tu cuenta`);
      return !failed;
    } catch {
      this.apiStatus = 'error';
      return false;
    }
  }

  // Documentos chicos: tarjetas, categorías, cotizaciones y preferencias.

  /** Anota que ese documento cambió y lo sube en un momento (junta varios cambios seguidos). */
  #queueDoc(kind: DocKind) {
    this.#pendingDocs.add(kind);
    writePendingDocs(this.#pendingDocs);
    if (!apiOn()) return;
    clearTimeout(this.#docTimer);
    this.#docTimer = setTimeout(() => void this.#flushDocs(), 700);
  }

  #docPayload(kind: DocKind): unknown {
    const s = $state.snapshot(this.state) as WalletState;
    if (kind === 'cards') return s.cards;
    if (kind === 'categories') return s.categories;
    if (kind === 'rates') return s.rates;
    return { headerRate: prefs.headerRate, theme: theme.mode };
  }

  /** Sube los documentos pendientes. true = no quedó ninguno por subir. */
  async #flushDocs(): Promise<boolean> {
    if (!apiOn()) return false;
    if (this.#docWriting) return true;
    if (!this.#pendingDocs.size) return true;
    this.#docWriting = true;
    let ok = true;
    try {
      for (const kind of [...this.#pendingDocs]) {
        // Se saca de pendientes antes de mandar: si vuelve a cambiar mientras viaja, queda anotado de nuevo.
        this.#pendingDocs.delete(kind);
        try {
          await api.putDoc(kind, this.#docPayload(kind));
        } catch (e) {
          // Un 400 es dato inválido: reintentar no lo arregla, así que no queda pendiente para siempre.
          if (!(e instanceof ApiError && e.status === 400)) {
            this.#pendingDocs.add(kind);
            ok = false;
          }
        }
      }
    } finally {
      writePendingDocs(this.#pendingDocs);
      this.#docWriting = false;
    }
    if (ok && this.#pendingDocs.size) this.#docTimer = setTimeout(() => void this.#flushDocs(), 700);
    if (!ok) this.apiStatus = 'error';
    return ok;
  }

  /** Después de iniciar sesión: trae los datos de la cuenta (o sube los de este dispositivo la primera vez). */
  async afterSignIn() {
    this.loading = true;
    try {
      await this.loadRemote();
    } finally {
      this.loading = false;
    }
  }

  /** Cierra la sesión y deja este dispositivo sin los datos de la cuenta (por si lo usa otra persona). */
  async signOut() {
    await auth.logout();
    const rates = $state.snapshot(this.state.rates);
    this.state = { ...sampleState(), rates };
    this.#pendingDocs.clear();
    writePendingDocs(this.#pendingDocs);
    this.apiStatus = 'idle';
    this.#persist();
  }

  /** Sube los pendientes. Devuelve la lista final y si alguno falló. */
  async #push(res: Resource, base: Item[], pending: Item[]): Promise<[Item[], boolean]> {
    const out = [...base];
    let failed = false;
    for (const item of pending) {
      const idx = out.findIndex((x) => x.id === item.id);
      try {
        if (item.unsynced === 'update' && idx >= 0) {
          await api.update(res, item.id, toRemote(res, item, true));
          out[idx] = { ...item, unsynced: undefined } as Item;
        } else {
          const saved = await api.create(res, toRemote(res, item));
          const created = { ...item, id: String(saved.id), unsynced: undefined } as Item;
          if (idx >= 0) out[idx] = created;
          else out.push(created);
        }
      } catch {
        failed = true;
        const keep = { ...item, unsynced: item.unsynced ?? 'create' } as Item;
        if (idx >= 0) out[idx] = keep;
        else out.push(keep);
      }
    }
    return [out, failed];
  }

  /** Sube un movimiento o plan que se acaba de crear o modificar. */
  async #syncItem(res: Resource, id: string): Promise<SaveResult> {
    if (!apiOn()) return 'local';
    const list = this.#list(res);
    const item = list.find((x) => x.id === id);
    if (!item?.unsynced) return 'saved';
    try {
      if (item.unsynced === 'create') {
        const saved = await api.create(res, toRemote(res, item));
        const serverId = String(saved.id);
        if (!this.#list(res).includes(item)) {
          // Lo borraron mientras se subía: lo sacamos también de la API.
          api.remove(res, serverId).catch(() => {});
          return 'saved';
        }
        item.id = serverId;
      } else {
        try {
          await api.update(res, item.id, toRemote(res, item, true));
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 404)) throw e;
          // Ya no existía en la API (lo borraron desde afuera): lo creamos de nuevo.
          const saved = await api.create(res, toRemote(res, item));
          item.id = String(saved.id);
        }
      }
      item.unsynced = undefined;
      this.apiStatus = 'ok';
      this.#persist();
      return 'saved';
    } catch {
      this.apiStatus = 'error';
      this.#persist();
      return 'failed';
    }
  }

  /** Borra en la API. Si falla, el registro vuelve a la lista. */
  #remoteDelete(res: Resource, item: Item) {
    if (!apiOn() || item.unsynced === 'create') return;
    const p = api
      .remove(res, item.id)
      .then(() => true)
      .catch((e) => e instanceof ApiError && e.status === 404);
    this.#deleting.set(item.id, p);
    p.then((deleted) => {
      this.#deleting.delete(item.id);
      if (deleted) {
        this.apiStatus = 'ok';
        return;
      }
      this.apiStatus = 'error';
      if (this.#undone.delete(item.id)) return; // ya lo deshicieron: sigue en la API
      this.#list(res).push({ ...item, unsynced: undefined } as Item);
      this.#persist();
      toasts.show('No se pudo borrar en la API. Lo volví a mostrar.');
    });
  }

  async #restore(res: Resource, item: Item): Promise<SaveResult> {
    const inflight = this.#deleting.get(item.id);
    if (inflight) {
      // El borrado todavía está en camino: esperamos para saber si el registro sigue en la API.
      this.#undone.add(item.id);
      const deleted = await inflight;
      if (!deleted) {
        if (!this.#list(res).some((x) => x.id === item.id)) this.#list(res).push({ ...item });
        this.#persist();
        return 'saved';
      }
      this.#undone.delete(item.id);
    }
    if (this.#list(res).some((x) => x.id === item.id)) return 'saved';
    const copy = { ...item, id: uid(), unsynced: 'create' } as Item;
    this.#list(res).push(copy);
    this.#persist();
    return this.#syncItem(res, copy.id);
  }

  // ——— acciones ———

  #clearSample() {
    if (this.state.sample) {
      this.state.movements = [];
      this.state.plans = [];
      this.state.sample = false;
    }
  }

  async addMovement(m: Omit<Movement, 'id' | 'unsynced'>): Promise<SaveResult> {
    this.#clearSample();
    const item: Movement = { ...m, id: uid(), unsynced: 'create' };
    this.state.movements.push(item);
    this.#persist();
    return this.#syncItem('movements', item.id);
  }

  async updateMovement(id: string, patch: Partial<Movement>): Promise<SaveResult> {
    const m = this.state.movements.find((x) => x.id === id);
    if (!m) return 'failed';
    Object.assign(m, patch);
    if (m.unsynced !== 'create') m.unsynced = 'update';
    this.#persist();
    return this.#syncItem('movements', id);
  }

  removeMovement(id: string) {
    const i = this.state.movements.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const [removed] = this.state.movements.splice(i, 1);
    this.#persist();
    this.#remoteDelete('movements', removed);
    return removed;
  }

  restoreMovement(m: Movement) {
    return this.#restore('movements', m);
  }

  /** keepSample: el plan nace de uno que ya existe (p. ej. un faltante), así que no se descartan los datos de ejemplo. */
  async addPlan(p: Omit<Plan, 'id' | 'unsynced'>, keepSample = false): Promise<SaveResult> {
    if (keepSample) this.state.sample = false;
    else this.#clearSample();
    const item: Plan = { ...p, id: uid(), unsynced: 'create' };
    this.state.plans.push(item);
    this.#persist();
    return this.#syncItem('plans', item.id);
  }

  async updatePlan(id: string, patch: Partial<Plan>): Promise<SaveResult> {
    const p = this.state.plans.find((x) => x.id === id);
    if (!p) return 'failed';
    Object.assign(p, patch);
    if (p.unsynced !== 'create') p.unsynced = 'update';
    this.#persist();
    return this.#syncItem('plans', id);
  }

  /** Marca como pagada la cuota de un mes. Con `amount` menor a la cuota, queda pagada en parte. */
  markPaid(id: string, ym: string, amount?: number) {
    const p = this.state.plans.find((x) => x.id === id);
    if (!p) return;
    const months = new Set(p.paidMonths ?? []);
    months.add(ym);
    const amounts = { ...(p.paidAmounts ?? {}) };
    if (amount !== undefined && amount > 0 && amount < p.installmentAmount) amounts[ym] = amount;
    else delete amounts[ym];
    void this.updatePlan(id, {
      paidMonths: [...months].sort(),
      paidAmounts: Object.keys(amounts).length ? amounts : undefined,
    });
  }

  /** Quita la marca de pagada (y el monto parcial) de un mes. */
  unmarkPaid(id: string, ym: string) {
    const p = this.state.plans.find((x) => x.id === id);
    if (!p) return;
    const months = (p.paidMonths ?? []).filter((m) => m !== ym);
    const amounts = { ...(p.paidAmounts ?? {}) };
    delete amounts[ym];
    void this.updatePlan(id, {
      paidMonths: months.length ? months : undefined,
      paidAmounts: Object.keys(amounts).length ? amounts : undefined,
    });
  }

  removePlan(id: string) {
    const i = this.state.plans.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const [removed] = this.state.plans.splice(i, 1);
    this.#persist();
    this.#remoteDelete('plans', removed);
    return removed;
  }

  restorePlan(p: Plan) {
    return this.#restore('plans', p);
  }

  setCards(list: CardInfo[]) {
    this.state.cards = list;
    this.#persist();
    this.#queueDoc('cards');
  }

  setCategories(kind: 'income' | 'expense' | 'investment', list: string[]) {
    this.state.categories[kind] = list;
    this.#persist();
    this.#queueDoc('categories');
  }

  /** Reemplaza todo (restaurar una copia): en la cuenta se reemplaza en un solo pedido. */
  async replaceAll(s: WalletState): Promise<SaveResult> {
    if (!s.rates.USD && !s.rates.UVA) s.rates = $state.snapshot(this.state.rates);
    s.sample = false;
    s.movements = s.movements.map((m) => ({ ...m, id: uid(), unsynced: 'create' as const }));
    s.plans = s.plans.map((p) => ({ ...p, id: uid(), unsynced: 'create' as const }));
    this.state = s;
    this.#persist();
    if (!apiOn()) {
      // Sin cuenta: queda anotado para subirse cuando inicies sesión.
      for (const k of ['cards', 'categories', 'rates'] as const) this.#queueDoc(k);
      return 'local';
    }
    try {
      this.#applyAccountState(await api.putState(this.#stateBody($state.snapshot(this.state) as WalletState)));
      this.apiStatus = 'ok';
      return 'saved';
    } catch {
      this.apiStatus = 'error';
      return 'failed';
    }
  }

  /** Borra todos los movimientos y planes (también en la cuenta). Se mantienen categorías, tarjetas y cotizaciones. */
  async startEmpty(): Promise<SaveResult> {
    const cats = $state.snapshot(this.state.categories);
    const rates = $state.snapshot(this.state.rates);
    const cards = $state.snapshot(this.state.cards);
    this.state = { ...emptyState(), categories: cats, cards, rates };
    this.#persist();
    if (!apiOn()) return 'local';
    try {
      this.#applyAccountState(await api.putState(this.#stateBody($state.snapshot(this.state) as WalletState)));
      this.apiStatus = 'ok';
      return 'saved';
    } catch {
      this.apiStatus = 'error';
      return 'failed';
    }
  }

  /** Datos de ejemplo: solo en este dispositivo, no se suben a la API. */
  loadSample() {
    const rates = $state.snapshot(this.state.rates);
    this.state = { ...sampleState(), rates };
    this.#persist();
  }
}

export const wallet = new Wallet();
