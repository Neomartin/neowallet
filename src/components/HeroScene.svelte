<script lang="ts"></script>

<!-- Cordillera con sol (de día) o luna y estrellas (de noche). Dibujo propio, sin imágenes externas. -->
<svg class="scene" viewBox="0 0 600 190" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" class="s0" />
      <stop offset="0.7" class="s1" />
      <stop offset="1" class="s2" />
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" class="g0" />
      <stop offset="1" class="g1" />
    </radialGradient>
  </defs>
  <rect width="600" height="190" fill="url(#sky)" />

  <g class="stars">
    <circle cx="60" cy="22" r="1.5" /><circle cx="130" cy="48" r="1.1" /><circle cx="205" cy="16" r="1.7" />
    <circle cx="262" cy="40" r="1.1" /><circle cx="345" cy="14" r="1.4" /><circle cx="470" cy="30" r="1.2" />
    <circle cx="540" cy="52" r="1.5" /><circle cx="575" cy="18" r="1.1" /><circle cx="25" cy="60" r="1.2" />
  </g>

  <circle cx="395" cy="50" r="78" fill="url(#glow)" />
  <circle cx="395" cy="50" r="22" class="sun" />

  <path class="m-far" d="M0 120 L48 74 L84 98 L140 52 L186 92 L238 66 L282 100 L336 70 L388 106 L440 60 L496 98 L548 72 L600 104 L600 190 L0 190Z" />
  <path class="snow" d="M140 52 L156 70 L146 67 L138 77 L128 66 L122 69Z M440 60 L455 77 L446 74 L439 83 L430 73 L424 76Z M238 66 L250 80 L243 78 L237 86 L229 77 L225 79Z" />
  <path class="m-mid" d="M0 150 L60 112 L112 136 L172 100 L226 134 L292 108 L352 140 L420 104 L482 138 L546 112 L600 134 L600 190 L0 190Z" />
  <path class="m-near" d="M0 176 L70 150 L132 168 L210 142 L286 170 L366 148 L448 172 L528 150 L600 168 L600 190 L0 190Z" />
</svg>

<style>
  .scene { position: absolute; top: 0; left: 0; width: 100%; height: 190px; display: block; }
  /* De día: amanecer cálido. De noche: cielo violeta con luna y estrellas. */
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
