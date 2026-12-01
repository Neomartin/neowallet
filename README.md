# NeoWallet

Billetera personal para registrar ingresos y gastos, compras en cuotas y préstamos, con una proyección mes a mes de cómo van a cambiar tus gastos.

Hecha con **Svelte 5 + Vite + TypeScript**. El frontend vive en este repo; los datos de cada cuenta los guarda [neowallet-backend](https://github.com/Neomartin/neowallet-backend).

## Qué hace

- **Inicio:** balance del mes, ingresos contra gastos, lo que va a cuotas y los próximos 6 meses.
- **Movimientos:** gastos e ingresos por mes, fijos (se repiten todos los meses) y únicos, con filtros y búsqueda.
- **Cargar:** gasto, ingreso, compra en cuotas o préstamo.
  - Cuotas: cargás el total y la cantidad de cuotas (o el valor de la cuota) y se calcula el resto.
  - Préstamo: monto, cuotas y TNA, con cuota por sistema francés y tabla de amortización. También podés cargar la cuota que te pasó el banco.
  - Primera cuota: mismo mes, mes siguiente o el mes que elijas.
- **Cuotas:** cada plan con su progreso, lo que falta pagar y cuándo termina.
- **Proyección:** gráfico de barras apiladas (fijos, variables, préstamos y cuotas) con la línea de ingresos, a 6, 12 o 24 meses.
- **Ajustes:** cuenta, categorías y tarjetas editables, tema, copia y restauración de datos en JSON.

## Monedas y cotizaciones

- Gastos, ingresos y compras en cuotas en **pesos o dólares**; préstamos también en **UVA**.
- Los montos se pasan a pesos con la cotización del día o con una cotización fijada para ese movimiento.
- **Dólar blue** (venta) desde [DolarApi](https://dolarapi.com) y **UVA** desde [ArgentinaDatos](https://argentinadatos.com) (datos del BCRA). Se actualizan al abrir la app y a pedido; si no se pueden obtener, se cargan a mano.
- Los consumos en dólares se pueden imputar al mes siguiente (resumen de tarjeta).

> Como página de Claude, el navegador bloquea las llamadas a otros sitios, así que ahí las cotizaciones se cargan a mano. Publicada en GitHub Pages (o cualquier hosting estático) se obtienen solas.

## Publicar en GitHub Pages

El workflow `.github/workflows/deploy.yml` construye y publica la app en cada push a `main`. Hay que activar **Settings → Pages → Source: GitHub Actions** (en cuentas gratuitas, el repo tiene que ser público).

## Cuenta y API

Al abrir la app aparece el ingreso: **email y contraseña**, o **Continuar con Google**. También se puede **seguir sin cuenta**, y los datos quedan solo en el navegador.

Con la sesión iniciada se guardan en tu cuenta (API propia, privada para cada usuario):

- movimientos y planes de cuotas, que se envían en el momento de cada alta, edición o borrado;
- tarjetas, categorías, cotizaciones y preferencias (tema y cotización del encabezado), que se suben juntos unos instantes después de cambiarlos;
- al abrir la app se traen todos de una sola vez, así que lo ves igual en cualquier dispositivo.

Cómo se comporta:

- **Sin conexión:** el cambio queda en el dispositivo y se sube al volver a abrir la app, al recuperar la conexión o desde **Ajustes → Conexión con la API**.
- **Primera vez con datos propios:** si tu cuenta está vacía y ya tenías datos en este navegador (por ejemplo, de usar la app sin cuenta), se suben todos.
- **Cerrar sesión** borra los datos de este dispositivo, por si lo usa otra persona. En tu cuenta siguen.
- La sesión se renueva sola; si vence del todo, la app vuelve al ingreso.
- Dentro de la página de Claude la API queda desactivada, porque el navegador bloquea las conexiones a otros sitios.

### Configuración

| Variable (al compilar) | Qué es |
|---|---|
| `VITE_API_URL` | URL base de la API. Por defecto, `https://neowallet-backend.vercel.app/api/v1`. También se puede cambiar en Ajustes. |
| `VITE_GOOGLE_CLIENT_ID` | ID de cliente de OAuth de Google (es público). Sin él, el botón de Google no aparece. |

En local se ponen en un archivo `.env.local`. En GitHub Pages se definen en **Settings → Secrets and variables → Actions → Variables**, y el workflow las pasa al compilar.

## Dónde se guardan los datos

- Siempre en el navegador (`localStorage`), también con sesión: es lo que permite abrir la app sin conexión.
- Con sesión iniciada, además en tu cuenta.
- Publicada como página de Claude, además se guardan en la cuenta del usuario de Claude, privados, y se sincronizan entre dispositivos.

Las cuotas de cada mes no se guardan una por una: se calculan a partir del plan (total, cantidad de cuotas y primer mes), así que editar un plan recalcula todo.

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm run build    # genera dist/
npm run check    # chequeo de tipos
```

## Estructura

```
src/
  App.svelte              layout, navegación
  lib/
    calc.ts               cálculo de cuotas, sistema francés, resúmenes y proyección
    dates.ts              utilidades de meses
    store.svelte.ts       estado, persistencia y sincronización con la cuenta
    auth.svelte.ts        sesión: ingreso, registro, Google, renovación del token
    api.ts                cliente de la API (con token y reintento al vencer)
    google.ts             botón "Continuar con Google"
    router.svelte.ts      ruteo por hash (#inicio, #movimientos, …)
  components/             pantallas y componentes (Login.svelte es el ingreso)
```
