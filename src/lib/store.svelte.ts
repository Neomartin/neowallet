import { emptyState, sampleState } from './sample';
import type { Movement, Plan, WalletState } from './types';
import { uid } from './format';

const LS_KEY = 'neowallet:v1';

type SyncStatus = 'local' | 'connecting' | 'synced' | 'saving' | 'offline';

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

/** Valida y completa un estado que viene de afuera (localStorage, nube o importación). */
export function normalize(input: unknown): WalletState | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Partial<WalletState>;
  if (!Array.isArray(o.movements) || !Array.isArray(o.plans)) return null;
  const base = emptyState();
  const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : Number(v) || 0);
  const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
  return {
    version: 1,
    sample: Boolean(o.sample),
    categories: {
      income: Array.isArray(o.categories?.income) ? o.categories!.income.map(String) : base.categories.income,
      expense: Array.isArray(o.categories?.expense) ? o.categories!.expense.map(String) : base.categories.expense,
    },
    movements: o.movements.map((m: any): Movement => ({
      id: str(m.id) || uid(),
      kind: m.kind === 'income' ? 'income' : 'expense',
      description: str(m.description),
      amount: num(m.amount),
      category: str(m.category),
      date: /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : new Date().toISOString().slice(0, 10),
      recurring: Boolean(m.recurring),
      endMonth: /^\d{4}-\d{2}$/.test(m.endMonth) ? m.endMonth : undefined,
      note: m.note ? str(m.note) : undefined,
    })),
    plans: o.plans.map((p: any): Plan => ({
      id: str(p.id) || uid(),
      type: p.type === 'prestamo' ? 'prestamo' : 'cuotas',
      description: str(p.description),
      category: str(p.category),
      principal: num(p.principal),
      installments: Math.max(1, Math.round(num(p.installments))),
      installmentAmount: num(p.installmentAmount),
      rate: p.rate == null ? undefined : num(p.rate),
      firstMonth: /^\d{4}-\d{2}$/.test(p.firstMonth) ? p.firstMonth : new Date().toISOString().slice(0, 7),
      date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : new Date().toISOString().slice(0, 10),
      note: p.note ? str(p.note) : undefined,
    })),
  };
}

class Wallet {
  state = $state<WalletState>(readLocal() ?? sampleState());
  sync = $state<SyncStatus>('local');

  #remote: { set(d: Record<string, unknown>): Promise<void> } | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #writing = false;
  #dirty = false;

  constructor() {
    this.#connect();
  }

  // ——— persistencia ———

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
      await this.#remote.set({ state: snap as unknown as Record<string, unknown>, updatedAt: Date.now() });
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

  // ——— acciones ———

  #clearSample() {
    if (this.state.sample) {
      this.state.movements = [];
      this.state.plans = [];
      this.state.sample = false;
    }
  }

  addMovement(m: Omit<Movement, 'id'>) {
    this.#clearSample();
    const item = { ...m, id: uid() };
    this.state.movements.push(item);
    this.#persist();
    return item;
  }

  updateMovement(id: string, patch: Partial<Movement>) {
    const m = this.state.movements.find((x) => x.id === id);
    if (!m) return;
    Object.assign(m, patch);
    this.#persist();
  }

  removeMovement(id: string) {
    const i = this.state.movements.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const [removed] = this.state.movements.splice(i, 1);
    this.#persist();
    return removed;
  }

  restoreMovement(m: Movement) {
    this.state.movements.push(m);
    this.#persist();
  }

  addPlan(p: Omit<Plan, 'id'>) {
    this.#clearSample();
    const item = { ...p, id: uid() };
    this.state.plans.push(item);
    this.#persist();
    return item;
  }

  updatePlan(id: string, patch: Partial<Plan>) {
    const p = this.state.plans.find((x) => x.id === id);
    if (!p) return;
    Object.assign(p, patch);
    this.#persist();
  }

  removePlan(id: string) {
    const i = this.state.plans.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const [removed] = this.state.plans.splice(i, 1);
    this.#persist();
    return removed;
  }

  restorePlan(p: Plan) {
    this.state.plans.push(p);
    this.#persist();
  }

  setCategories(kind: 'income' | 'expense', list: string[]) {
    this.state.categories[kind] = list;
    this.#persist();
  }

  replaceAll(s: WalletState) {
    this.state = s;
    this.#persist();
  }

  startEmpty() {
    const cats = $state.snapshot(this.state.categories);
    this.state = { ...emptyState(), categories: cats };
    this.#persist();
  }

  loadSample() {
    this.state = sampleState();
    this.#persist();
  }
}

export const wallet = new Wallet();
