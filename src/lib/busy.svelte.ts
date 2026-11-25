/** Cuenta las tareas asíncronas en curso, para mostrar el indicador de actividad. */
class Busy {
  count = $state(0);
  get active() {
    return this.count > 0;
  }
}

export const busy = new Busy();

export async function track<T>(p: Promise<T>): Promise<T> {
  busy.count++;
  try {
    return await p;
  } finally {
    busy.count--;
  }
}
