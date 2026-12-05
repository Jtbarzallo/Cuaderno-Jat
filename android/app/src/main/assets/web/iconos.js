/* Íconos de línea (dibujados en SVG, se ven nítidos y grandes). */
'use strict';

const ICONOS = {
  buscar: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/>',
  ajustes: '<path d="M10.3 4.3a1.7 1.7 0 0 1 3.4 0 1.7 1.7 0 0 0 2.6 1.1 1.7 1.7 0 0 1 2.3 2.3 1.7 1.7 0 0 0 1.1 2.6 1.7 1.7 0 0 1 0 3.4 1.7 1.7 0 0 0-1.1 2.6 1.7 1.7 0 0 1-2.3 2.3 1.7 1.7 0 0 0-2.6 1.1 1.7 1.7 0 0 1-3.4 0 1.7 1.7 0 0 0-2.6-1.1 1.7 1.7 0 0 1-2.3-2.3 1.7 1.7 0 0 0-1.1-2.6 1.7 1.7 0 0 1 0-3.4 1.7 1.7 0 0 0 1.1-2.6 1.7 1.7 0 0 1 2.3-2.3 1.7 1.7 0 0 0 2.6-1.1z"/><circle cx="12" cy="12" r="3"/>',
  biblioteca: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 5.2l3.8 1-3.4 13.6-3.8-1z"/>',
  calendario: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>',
  corazon: '<path d="M19.5 12.6L12 20l-7.5-7.4A5 5 0 1 1 12 6a5 5 0 1 1 7.5 6.6z"/>',
  lapiz: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  camara: '<path d="M5 7h3l2-2h4l2 2h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.5"/>',
  microfono: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  tareas: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>',
  etiqueta: '<path d="M3 4v7l10 10 8-8L11 3H4a1 1 0 0 0-1 1z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  texto: '<path d="M4 7V5h16v2M9 19h6M12 5v14"/>',
  tabla: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>',
  enlace: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  voz: '<path d="M3 12h1M7 8v8M11 5v14M15 9v6M19 11v2"/>',
  chispa: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3v3M17.5 4.5h3"/>',
  hoja: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  clip: '<path d="M15 7l-6.5 6.5a1.5 1.5 0 0 0 3 3L18 10a3 3 0 0 0-6-6l-6.5 6.5a4.5 4.5 0 0 0 9 9L21 13"/>',
  puntos: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  compartir: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  deshacer: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-2"/>',
  atras: '<path d="M15 5l-7 7 7 7"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  nota: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  rayo: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  finanzas: '<path d="M4 19h16"/><path d="M6 15l4-4 3 3 6-7"/><path d="M15 7h4v4"/>',
  reunion: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.5A5 5 0 0 1 21 20"/>',
  idea: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  libro: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
  estrella: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4l-5.6 2.9 1-6.2L3 9.7l6.2-.9z"/>',
  medicina: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>',
  caja: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  casa: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>',
  musica: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  carro: '<path d="M5 17h14v-4l-2-5H7l-2 5z"/><circle cx="8" cy="17" r="1.6"/><circle cx="16" cy="17" r="1.6"/>',
  papelera: '<path d="M5 7h14M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  filtro: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>',
  escuela: '<path d="M3 9l9-5 9 5-9 5z"/><path d="M7 11v5c3 2 7 2 10 0v-5"/>',
  escribir: '<rect x="3" y="13" width="18" height="8" rx="2"/><path d="M6 18c1-2 2-2 3 0s2 2 3 0 2-2 3 0"/><path d="M14 3l4 4-6 6H8V9z"/>',
  cerrar: '<path d="M6 6l12 12M18 6L6 18"/>'
};

function I(nombre, tam, color) {
  return '<svg class="i" width="' + (tam || 24) + '" height="' + (tam || 24) + '" viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') +
    '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (ICONOS[nombre] || ICONOS.nota) + '</svg>';
}

/** Pone el ícono en cada elemento con data-i="nombre". */
function ponerIconos(raiz) {
  (raiz || document).querySelectorAll('[data-i]').forEach(el => {
    if (el.querySelector('svg.i')) return;
    el.insertAdjacentHTML('afterbegin', I(el.dataset.i, +el.dataset.t || 24));
  });
}

/* Colores e íconos de las tapas de los cuadernos */
const COLORES_CUADERNO = ['#2F6DB5', '#E09A2D', '#3E9B55', '#D2493F', '#7A52B3', '#2A9D8F', '#D0618F', '#8D6E63', '#4A5568', '#C44E2E'];
const ICONOS_CUADERNO = ['nota', 'rayo', 'finanzas', 'reunion', 'idea', 'libro', 'estrella', 'medicina', 'escuela', 'caja', 'casa', 'musica', 'carro', 'corazon', 'calendario', 'tareas'];
