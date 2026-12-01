/** Entidades que suelen dar préstamos. El color es el de la marca, para el badge de la card. */
export interface Lender {
  name: string;
  color: string;
}

export const LENDERS: Lender[] = [
  { name: 'Naranja X', color: '#FE5000' },
  { name: 'Mercado Pago', color: '#009EE3' },
  { name: 'Galicia', color: '#E5661F' },
  { name: 'Santander', color: '#EC0000' },
  { name: 'BBVA', color: '#004481' },
  { name: 'Nación', color: '#0072BB' },
  { name: 'Macro', color: '#1C4E9D' },
  { name: 'Brubank', color: '#6C2BD9' },
  { name: 'Ualá', color: '#3E6BFD' },
];

/** Color para cualquier entidad; las que no están en la lista usan uno neutro. */
export function lenderColor(name: string): string {
  const n = name.trim().toLowerCase();
  return LENDERS.find((l) => l.name.toLowerCase() === n)?.color ?? 'var(--muted)';
}
