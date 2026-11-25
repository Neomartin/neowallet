<script lang="ts"></script>

<!-- Cordillera con sol (de día) o luna y estrellas (de noche), a todo el ancho, con un degradado vertical por encima.
     Dibujo propio, sin imágenes externas. -->
<div class="bg">
  <svg viewBox="0 0 600 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="s0" />
        <stop offset="0.55" class="s1" />
        <stop offset="1" class="s2" />
      </linearGradient>
      <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" class="g0" />
        <stop offset="1" class="g1" />
      </radialGradient>
    </defs>
    <rect width="600" height="420" fill="url(#sky)" />

    <g class="stars">
      <circle cx="40" cy="40" r="1.6" /><circle cx="110" cy="92" r="1.2" /><circle cx="190" cy="30" r="1.8" />
      <circle cx="250" cy="78" r="1.2" /><circle cx="330" cy="26" r="1.5" /><circle cx="470" cy="58" r="1.3" />
      <circle cx="540" cy="96" r="1.6" /><circle cx="575" cy="34" r="1.2" /><circle cx="20" cy="140" r="1.2" />
      <circle cx="150" cy="150" r="1.1" /><circle cx="300" cy="120" r="1.2" /><circle cx="520" cy="160" r="1.1" />
    </g>

    <circle cx="410" cy="132" r="120" fill="url(#glow)" />
    <circle cx="410" cy="132" r="34" class="sun" />

    <path class="m-far" d="M0 250 L50 196 L92 226 L150 168 L204 214 L262 182 L312 222 L372 184 L430 232 L486 176 L540 220 L600 190 L600 420 L0 420Z" />
    <path class="snow" d="M150 168 L170 192 L158 188 L148 202 L136 186 L126 190Z M486 176 L505 200 L494 196 L485 209 L474 194 L466 198Z M262 182 L277 201 L268 198 L261 208 L252 197 L246 200Z" />
    <path class="m-mid" d="M0 300 L64 252 L120 282 L186 238 L248 282 L318 248 L384 288 L452 244 L520 286 L600 252 L600 420 L0 420Z" />
    <path class="m-near" d="M0 352 L78 314 L146 340 L230 304 L310 342 L398 310 L486 346 L560 318 L600 336 L600 420 L0 420Z" />
  </svg>
  <div class="fade"></div>
</div>

<style>
  .bg {
    position: absolute; inset: 0; overflow: hidden;
    /* se disuelve contra el fondo de la página en el borde de abajo */
    -webkit-mask-image: linear-gradient(to bottom, #000 78%, transparent 100%);
    mask-image: linear-gradient(to bottom, #000 78%, transparent 100%);
  }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  /* Degradado vertical: oscuro abajo, cada vez más claro hacia arriba. */
  .fade {
    position: absolute; inset: 0;
    background: linear-gradient(
      to top,
      light-dark(rgba(12, 20, 72, 0.82), rgba(3, 5, 20, 0.85)) 0%,
      light-dark(rgba(12, 20, 72, 0.35), rgba(3, 5, 20, 0.35)) 45%,
      light-dark(rgba(255, 255, 255, 0.38), rgba(255, 255, 255, 0.06)) 100%
    );
  }
  .s0 { stop-color: light-dark(#6b93f5, #0c1347); }
  .s1 { stop-color: light-dark(#ffb48a, #4b2a7a); }
  .s2 { stop-color: light-dark(#ffe2b3, #b0486f); }
  .g0 { stop-color: light-dark(#fff3c4, #dfe6ff); stop-opacity: 0.9; }
  .g1 { stop-color: light-dark(#fff3c4, #dfe6ff); stop-opacity: 0; }
  .sun { fill: light-dark(#fff6d6, #eef1ff); }
  .stars circle { fill: light-dark(transparent, #ffffff); opacity: 0.9; }
  .m-far { fill: light-dark(#b3c0f0, #3b3a8c); }
  .snow { fill: light-dark(#ffffff, #cfd6ff); opacity: 0.92; }
  .m-mid { fill: light-dark(#7f94de, #28307a); }
  .m-near { fill: light-dark(#4d66d2, #1a2262); }
</style>
