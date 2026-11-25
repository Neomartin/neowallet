# NeoWallet

Billetera personal para registrar ingresos y gastos, compras en cuotas y préstamos, con una proyección mes a mes de cómo van a cambiar tus gastos.

Hecha con **Svelte 5 + Vite + TypeScript**, solo frontend.

## Qué hace

- **Inicio:** balance del mes, ingresos contra gastos, lo que va a cuotas y los próximos 6 meses.
- **Movimientos:** gastos e ingresos por mes, fijos (se repiten todos los meses) y únicos, con filtros y búsqueda.
- **Cargar:** gasto, ingreso, compra en cuotas o préstamo.
  - Cuotas: cargás el total y la cantidad de cuotas (o el valor de la cuota) y se calcula el resto.
  - Préstamo: monto, cuotas y TNA, con cuota por sistema francés y tabla de amortización. También podés cargar la cuota que te pasó el banco.
  - Primera cuota: mismo mes, mes siguiente o el mes que elijas.
- **Cuotas:** cada plan con su progreso, lo que falta pagar y cuándo termina.
- **Proyección:** gráfico de barras apiladas (fijos, variables, préstamos y cuotas) con la línea de ingresos, a 6, 12 o 24 meses.
- **Ajustes:** categorías editables, copia y restauración de datos en JSON.

## Monedas y cotizaciones

- Gastos, ingresos y compras en cuotas en **pesos o dólares**; préstamos también en **UVA**.
- Los montos se pasan a pesos con la cotización del día o con una cotización fijada para ese movimiento.
- **Dólar blue** (venta) desde [DolarApi](https://dolarapi.com) y **UVA** desde [ArgentinaDatos](https://argentinadatos.com) (datos del BCRA). Se actualizan al abrir la app y a pedido; si no se pueden obtener, se cargan a mano.
- Los consumos en dólares se pueden imputar al mes siguiente (resumen de tarjeta).

> Como página de Claude, el navegador bloquea las llamadas a otros sitios, así que ahí las cotizaciones se cargan a mano. Publicada en GitHub Pages (o cualquier hosting estático) se obtienen solas.

## Publicar en GitHub Pages

El workflow `.github/workflows/deploy.yml` construye y publica la app en cada push a `main`. Hay que activar **Settings → Pages → Source: GitHub Actions** (en cuentas gratuitas, el repo tiene que ser público).

## API (mockapi)

Movimientos y planes de cuotas se guardan en una API REST provisoria ([mockapi.io](https://mockapi.io)), en los recursos `movements` y `plans`. Cada alta, edición o borrado se envía en el momento.

- La URL base se puede cambiar o desactivar en **Ajustes → Conexión con la API**. El valor por defecto está en `src/lib/config.ts`.
- Si no hay conexión, el cambio queda en el dispositivo y se sube al volver a abrir la app o desde Ajustes.
- La primera vez, si la API está vacía y hay datos propios en el dispositivo, se suben.
- Dentro de la página de Claude la API queda desactivada, porque el navegador bloquea las conexiones a otros sitios.
- mockapi no tiene autenticación: cualquiera con la URL puede leer y escribir. Es solo para esta etapa.

## Dónde se guardan los datos

- Siempre en el navegador (`localStorage`).
- Publicada como página de Claude, además se guardan en la cuenta del usuario, privados, y se sincronizan entre dispositivos.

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
    store.svelte.ts       estado y persistencia
    router.svelte.ts      ruteo por hash (#inicio, #movimientos, …)
  components/             pantallas y componentes
```
