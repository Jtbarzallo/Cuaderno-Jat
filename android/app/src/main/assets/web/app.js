/* Cuaderno JAT — pantallas: carpetas, lista de notas, búsqueda, ajustes; hojas y avisos. */
'use strict';

/* ================= Hojas, preguntas y avisos ================= */
const $ = id => document.getElementById(id);
let _cancelarHoja = null;

function abrirHoja(html) {
  if (_cancelarHoja) { const c = _cancelarHoja; _cancelarHoja = null; c(); }
  $('hoja').innerHTML = html;
  $('hoja').classList.remove('oculto');
  $('fondo-hoja').classList.remove('oculto');
  $('hoja').scrollTop = 0;
  return $('hoja');
}
function cerrarHoja() {
  $('hoja').classList.add('oculto');
  $('fondo-hoja').classList.add('oculto');
  if (_cancelarHoja) { const c = _cancelarHoja; _cancelarHoja = null; c(); }
}
function hojaAbierta() { return !$('hoja').classList.contains('oculto'); }

/** Hoja con opciones: [{ico, t, sub, f, peligro, html}] */
function hoja(titulo, ops) {
  const h = abrirHoja((titulo ? '<h2>' + esc(titulo) + '</h2>' : '') + '<div id="h-ops"></div>');
  const c = h.querySelector('#h-ops');
  for (const o of ops) {
    const b = document.createElement('button');
    b.className = 'op' + (o.peligro ? ' peligro' : '');
    b.innerHTML = o.html || ('<span class="ico">' + (o.ico || '') + '</span><span>' + esc(o.t) + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span>');
    b.onclick = () => { cerrarHoja(); o.f && o.f(); };
    c.appendChild(b);
  }
}

function confirmar(msg, boton) {
  return new Promise(res => {
    const h = abrirHoja('<h2>' + esc(msg) + '</h2><div class="botones"><button class="boton" id="cf-no">Cancelar</button><button class="boton primario" id="cf-si">' + esc(boton || 'Aceptar') + '</button></div>');
    _cancelarHoja = () => res(false);
    h.querySelector('#cf-no').onclick = () => cerrarHoja();
    h.querySelector('#cf-si').onclick = () => { _cancelarHoja = null; cerrarHoja(); res(true); };
  });
}

function preguntar(titulo, texto, marcador, tipo, valor) {
  return new Promise(res => {
    const h = abrirHoja('<h2>' + esc(titulo) + '</h2>' + (texto ? '<p class="texto">' + esc(texto) + '</p>' : '') +
      '<div class="campos"><input id="pr-v" type="' + (tipo || 'text') + '" placeholder="' + esc(marcador || '') + '"></div>' +
      '<div class="botones"><button class="boton" id="pr-no">Cancelar</button><button class="boton primario" id="pr-si">Aceptar</button></div>');
    const inp = h.querySelector('#pr-v');
    inp.value = valor || '';
    _cancelarHoja = () => res(null);
    const ok = () => { _cancelarHoja = null; const v = inp.value; cerrarHoja(); res(v); };
    h.querySelector('#pr-no').onclick = () => cerrarHoja();
    h.querySelector('#pr-si').onclick = ok;
    inp.onkeydown = e => { if (e.key === 'Enter') ok(); };
    setTimeout(() => inp.focus(), 60);
  });
}

function elegir(titulo, texto, opciones) {
  return new Promise(res => {
    const h = abrirHoja('<h2>' + esc(titulo) + '</h2>' + (texto ? '<p class="texto">' + esc(texto) + '</p>' : '') + '<div id="el-ops" style="margin-top:8px"></div>');
    _cancelarHoja = () => res(null);
    for (const [v, t] of opciones) {
      const b = document.createElement('button'); b.className = 'op'; b.textContent = t;
      b.onclick = () => { _cancelarHoja = null; cerrarHoja(); res(v); };
      h.querySelector('#el-ops').appendChild(b);
    }
  });
}

let _tAviso;
function avisar(msg) {
  const a = $('aviso');
  a.textContent = msg; a.classList.remove('oculto');
  clearTimeout(_tAviso); _tAviso = setTimeout(() => a.classList.add('oculto'), 2800);
}

/* ================= Navegación ================= */
const PESTANAS = { biblioteca: 'p-carpetas', calendario: 'p-calendario', favoritos: 'p-lista', ajustes: 'p-ajustes' };
let pila = ['p-carpetas'];
let pestanaActual = 'biblioteca';
function pintarPantallas() {
  const id = pila[pila.length - 1];
  document.querySelectorAll('.pantalla').forEach(p => p.classList.toggle('activa', p.id === id));
  // La barra de abajo solo se ve en las pantallas principales
  document.body.classList.toggle('nav-on', pila.length === 1 && !App.modoBloqueo);
  document.querySelectorAll('#nav [data-tab]').forEach(b => b.classList.toggle('activo', b.dataset.tab === pestanaActual));
  const lista = $('p-lista');
  lista.classList.toggle('con-nav', pila.length === 1);
  lista.querySelector('[data-atras]').style.visibility = pila.length === 1 ? 'hidden' : 'visible';
}
function mostrarPantalla(id) {
  if (pila[pila.length - 1] !== id) pila.push(id);
  pintarPantallas();
}
function volverDePantalla() {
  if (pila.length > 1) pila.pop();
  pintarPantallas();
}

window.atras = () => {
  if (hojaAbierta()) { cerrarHoja(); return true; }
  if (!$('visor').classList.contains('oculto')) { $('visor').classList.add('oculto'); return true; }
  const top = pila[pila.length - 1];
  if (top === 'p-dibujo') { $('d-cancelar').click(); return true; }
  if (App.modoBloqueo && top === 'p-editor') { Editor.cerrar(); return false; }
  if (pila.length > 1) { App.atras(); return true; }
  if (pestanaActual !== 'biblioteca') { App.pestana('biblioteca'); return true; }
  if ($('buscar-todo').value) { $('buscar-todo').value = ''; App.pintarCarpetas(); return true; }
  return false;
};

const App = {
  modoBloqueo: false,
  lista: { tipo: 'todas', id: null, titulo: 'Todas las notas' },
  diaCal: null, mesCal: null,

  async atras() {
    const top = pila[pila.length - 1];
    if (top === 'p-editor') { await Editor.cerrar(); programarSincronizacion(); }
    volverDePantalla();
    App.refrescar();
  },

  pestana(nombre) {
    pestanaActual = nombre;
    pila = [PESTANAS[nombre]];
    if (nombre === 'favoritos') { App.lista = { tipo: 'fav', titulo: 'Favoritos' }; $('buscar-lista').value = ''; }
    pintarPantallas();
    App.refrescar();
    $(PESTANAS[nombre]).querySelector('.cuerpo').scrollTop = 0;
  },

  refrescar() {
    const top = pila[pila.length - 1];
    if (top === 'p-carpetas') App.pintarCarpetas();
    if (top === 'p-lista') App.pintarLista();
    if (top === 'p-calendario') App.pintarCalendario();
    if (top === 'p-ajustes') App.pintarAjustes();
  },

  async abrirNota(n, op) {
    if (pila[pila.length - 1] === 'p-editor') await Editor.cerrar();
    mostrarPantalla('p-editor');
    Editor.abrir(n, op);
  },

  nuevaNota(html, carpeta) {
    let c = carpeta;
    if (c === undefined) c = App.lista.tipo === 'carpeta' && pila.includes('p-lista') ? App.lista.id : null;
    const n = nuevaNota(c, html || '<h1><br></h1>');
    if (D.ajustes.papel) n.papel = Object.assign({}, D.ajustes.papel);
    if (App.lista.tipo === 'fav' && pila[pila.length - 1] === 'p-lista') n.fijada = true;
    App.abrirNota(n, { nueva: true });
    return n;
  },

  /* ---------- Biblioteca: cuadernos ---------- */
  tapaDe(id) {
    if (!id) return Object.assign({ color: COLORES_CUADERNO[0], icono: 'nota' }, D.ajustes.tapaNotas || {});
    if (id === NOTAS_RAPIDAS) return Object.assign({ color: COLORES_CUADERNO[1], icono: 'rayo' }, D.ajustes.tapaRapidas || {});
    const c = D.carpetas.find(x => x.id === id);
    const i = Math.max(0, D.carpetas.indexOf(c));
    return { color: (c && c.color) || COLORES_CUADERNO[(i + 2) % COLORES_CUADERNO.length], icono: (c && c.icono) || ICONOS_CUADERNO[(i + 2) % ICONOS_CUADERNO.length] };
  },

  pintarCarpetas() {
    const q = $('buscar-todo').value.trim();
    if (q) return App.pintarBusqueda(q, $('carpetas-cuerpo'), notasVivas());
    const vivas = notasVivas();
    const cuenta = f => vivas.filter(f).length;
    let h = '';
    if (!N.permisoArchivos()) {
      h += '<div class="grupo" style="margin-top:8px;background:#FFF1CF"><div class="fila"><span class="ico">⚠️</span><div class="txt"><div class="t">Activa el respaldo</div>' +
        '<div class="d" style="white-space:normal">Da permiso de archivos para guardar tus notas en Documentos/CuadernoJAT y que no se pierdan.</div></div>' +
        '<button class="chip activo" data-acc="permiso">Dar permiso</button></div></div>';
    }
    const tapa = (id, nombre, n, conMenu) => {
      const t = App.tapaDe(id);
      return '<button class="tapa" style="background-color:' + t.color + '" data-ir="carpeta:' + (id || '') + '">' +
        '<span class="cnt">' + n + '</span>' + (conMenu ? '<span class="mas-t" data-menu-c="' + (id || 'NOTAS') + '">⋯</span>' : '') +
        I(t.icono, 30) + '<span class="nom">' + esc(nombre) + '</span></button>';
    };
    h += '<div class="estante">';
    h += tapa(null, 'Notas generales', cuenta(n => !n.carpeta), true);
    if (cuenta(n => n.carpeta === NOTAS_RAPIDAS)) h += tapa(NOTAS_RAPIDAS, 'Notas rápidas', cuenta(n => n.carpeta === NOTAS_RAPIDAS), true);
    for (const c of hijas(null)) h += tapa(c.id, c.nombre, cuenta(n => descendientes(c.id).includes(n.carpeta)), true);
    h += '<button class="tapa nueva" data-acc="nuevo-cuaderno">' + I('mas', 34) + '<span class="nom" style="text-shadow:none">Cuaderno nuevo</span></button>';
    h += '</div>';

    h += '<div class="seccion">Más</div><div class="grupo">';
    h += fila('nota', 'Todas las notas', cuenta(() => true), 'todas');
    h += fila('papelera', 'Papelera', D.notas.size - vivas.length, 'papelera');
    h += '</div>';

    h += '<div class="seccion">Carpetas inteligentes <button class="chip activo" data-acc="nueva-int">＋ Nueva</button></div>';
    if (D.inteligentes.length) {
      h += '<div class="grupo">';
      for (const c of D.inteligentes) h += '<div class="fila" data-ir="int:' + c.id + '"><span class="ico">' + I('filtro', 26) + '</span><div class="txt"><div class="t">' + esc(c.nombre) +
        '</div><div class="d">' + esc(describirCriterios(c.criterios)) + '</div></div><span class="n">' + cuenta(n => cumpleCriterios(n, c.criterios)) +
        '</span><button class="mas" data-menu-i="' + c.id + '">⋯</button></div>';
      h += '</div>';
    } else h += '<p class="vacio" style="padding:4px 20px;text-align:left">Agrupan notas solas según etiquetas, fechas, adjuntos o listas.</p>';

    const etq = todasEtiquetas();
    if (etq.length) {
      h += '<div class="seccion">Etiquetas</div><div class="chips">' +
        etq.map(([e, k]) => '<button class="chip" data-ir="etq:' + esc(e) + '">#' + esc(e) + ' <small>' + k + '</small></button>').join('') + '</div>';
    }
    $('carpetas-cuerpo').innerHTML = h;
    function fila(ico, t, n, ir) {
      return '<div class="fila" data-ir="' + ir + '"><span class="ico">' + I(ico, 26) + '</span><div class="txt"><div class="t">' + t + '</div></div><span class="n">' + n + '</span><span class="flecha">›</span></div>';
    }
  },

  /** Color y portada de un cuaderno */
  portada(id) {
    const t = App.tapaDe(id === 'NOTAS' ? null : id);
    const h = abrirHoja('<h2>Color y portada</h2><div class="colores-tapa">' +
      COLORES_CUADERNO.map(c => '<button data-col="' + c + '" style="background:' + c + '" class="' + (c === t.color ? 'sel' : '') + '"></button>').join('') +
      '</div><div class="iconos-tapa">' + ICONOS_CUADERNO.map(i => '<button data-ico="' + i + '" class="' + (i === t.icono ? 'sel' : '') + '">' + I(i, 26) + '</button>').join('') + '</div>' +
      '<div class="botones"><button class="boton primario" id="pt-ok">Listo</button></div>');
    const guardar = (k, v) => {
      if (id === 'NOTAS') { D.ajustes.tapaNotas = Object.assign(D.ajustes.tapaNotas || {}, { [k]: v }); guardarAjustes(); }
      else if (id === NOTAS_RAPIDAS) { D.ajustes.tapaRapidas = Object.assign(D.ajustes.tapaRapidas || {}, { [k]: v }); guardarAjustes(); }
      else { const c = D.carpetas.find(x => x.id === id); if (c) { c[k] = v; guardarCarpetas(); } }
    };
    h.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { h.querySelectorAll('[data-col]').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); guardar('color', b.dataset.col); App.pintarCarpetas(); });
    h.querySelectorAll('[data-ico]').forEach(b => b.onclick = () => { h.querySelectorAll('[data-ico]').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); guardar('icono', b.dataset.ico); App.pintarCarpetas(); });
    h.querySelector('#pt-ok').onclick = cerrarHoja;
  },

  async nuevoCuaderno(padre) {
    const n = await preguntar(padre ? 'Subcuaderno nuevo' : 'Cuaderno nuevo', '', 'Nombre, por ejemplo: Anatomía');
    if (!n || !n.trim()) return;
    const c = crearCarpeta(n.trim(), padre || null);
    App.refrescar();
    App.portada(c.id);
  },

  /* ---------- Calendario ---------- */
  pintarCalendario() {
    const hoy = new Date();
    const m = App.mesCal || new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    App.mesCal = m;
    const clave = d => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    const porDia = {};
    for (const n of notasVivas()) {
      const k1 = clave(new Date(n.modificada)), k2 = clave(new Date(n.creada));
      (porDia[k1] = porDia[k1] || new Set()).add(n);
      (porDia[k2] = porDia[k2] || new Set()).add(n);
    }
    const sel = App.diaCal || clave(hoy);
    let h = '<div class="mes"><div class="mes-cab"><button data-mes="-1">‹</button><span>' +
      m.toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase()) +
      '</span><button data-mes="1">›</button></div><div class="dias">' +
      ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => '<span class="sem">' + d + '</span>').join('');
    const primero = (m.getDay() + 6) % 7;
    for (let i = 0; i < primero; i++) h += '<button class="vacio-d"></button>';
    const total = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= total; d++) {
      const f = new Date(m.getFullYear(), m.getMonth(), d), k = clave(f);
      h += '<button data-dia="' + k + '" class="' + (k === clave(hoy) ? 'hoy ' : '') + (k === sel ? 'sel ' : '') + (porDia[k] ? 'con' : '') + '">' + d + '</button>';
    }
    h += '</div></div>';
    const [a, mm, dd] = sel.split('-').map(Number);
    const notas = [...(porDia[sel] || [])].sort((x, y) => y.modificada - x.modificada);
    h += '<div class="seccion">' + new Date(a, mm, dd).toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()) + '</div>';
    h += notas.length ? '<div class="grupo">' + notas.map(filaNota).join('') + '</div>' : '<p class="vacio" style="padding:20px">No hay notas de este día</p>';
    $('calendario-cuerpo').innerHTML = h;
  },

  irA(destino) {
    const [tipo, id] = destino.split(/:(.*)/s);
    if (tipo === 'todas') App.lista = { tipo, titulo: 'Todas las notas' };
    else if (tipo === 'carpeta') App.lista = { tipo, id: id || null, titulo: nombreCarpeta(id || null) };
    else if (tipo === 'papelera') App.lista = { tipo, titulo: 'Papelera' };
    else if (tipo === 'int') { const c = D.inteligentes.find(x => x.id === id); App.lista = { tipo, id, titulo: c ? c.nombre : '' }; }
    else if (tipo === 'etq') App.lista = { tipo, id, titulo: '#' + id };
    else if (tipo === 'fav') App.lista = { tipo, titulo: 'Favoritos' };
    $('buscar-lista').value = '';
    mostrarPantalla('p-lista');
    App.pintarLista();
  },

  notasDeLista() {
    const l = App.lista;
    if (l.tipo === 'papelera') return [...D.notas.values()].filter(n => n.borrada);
    const v = notasVivas();
    if (l.tipo === 'carpeta') return l.id ? v.filter(n => descendientes(l.id).includes(n.carpeta)) : v.filter(n => !n.carpeta);
    if (l.tipo === 'int') { const c = D.inteligentes.find(x => x.id === l.id); return c ? v.filter(n => cumpleCriterios(n, c.criterios)) : []; }
    if (l.tipo === 'etq') return v.filter(n => (n.etiquetas || []).includes(l.id));
    if (l.tipo === 'fav') return v.filter(n => n.fijada);
    return v;
  },

  pintarLista() {
    $('lista-titulo').textContent = App.lista.titulo;
    const cuerpo = $('lista-cuerpo');
    let notas = App.notasDeLista();
    const q = $('buscar-lista').value.trim();
    $('lista-cuenta').textContent = notas.length + (notas.length === 1 ? ' nota' : ' notas');
    if (q) return App.pintarBusqueda(q, cuerpo, notas);
    let sub = '';
    if (App.lista.tipo === 'carpeta' && App.lista.id && App.lista.id !== NOTAS_RAPIDAS) {
      sub = '<div class="subcuadernos">' + hijas(App.lista.id).map(c => { const t = App.tapaDe(c.id);
        return '<button class="mini-tapa" style="background:' + t.color + '" data-ir="carpeta:' + c.id + '">' + I(t.icono, 20) + esc(c.nombre) + '</button>'; }).join('') +
        '<button class="mini-tapa" style="background:#CDBF9F" data-acc="sub-nuevo">' + I('mas', 20) + 'Subcuaderno</button></div>';
    }
    const orden = D.ajustes.orden;
    notas.sort((a, b) => orden === 'titulo' ? a.titulo.localeCompare(b.titulo) : (b[orden] || 0) - (a[orden] || 0));
    if (!notas.length) { cuerpo.innerHTML = sub + '<p class="vacio">' + (App.lista.tipo === 'papelera' ? 'La papelera está vacía' : App.lista.tipo === 'fav' ? 'Aún no hay favoritos.<br>En una nota toca ⋯ → Agregar a favoritos.' : 'No hay notas aquí.<br>Toca el lápiz para escribir una.') + '</p>'; return; }
    const galeria = D.ajustes.vista === 'galeria';
    $('b-vista').textContent = galeria ? '☰' : '▦';
    const grupos = [];
    const fijadas = (App.lista.tipo === 'papelera' || App.lista.tipo === 'fav') ? [] : notas.filter(n => n.fijada);
    if (fijadas.length) grupos.push(['❤️ Favoritos', fijadas]);
    const resto = notas.filter(n => !fijadas.includes(n));
    if (orden === 'titulo') grupos.push(['', resto]);
    else {
      const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
      const por = {};
      for (const n of resto) {
        const f = n[orden] || n.modificada;
        let g;
        if (f >= +hoy) g = 'Hoy';
        else if (f >= +hoy - 864e5) g = 'Ayer';
        else if (f >= +hoy - 7 * 864e5) g = 'Últimos 7 días';
        else if (f >= +hoy - 30 * 864e5) g = 'Últimos 30 días';
        else g = new Date(f).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });
        (por[g] = por[g] || []).push(n);
      }
      for (const g in por) grupos.push([g.charAt(0).toUpperCase() + g.slice(1), por[g]]);
    }
    let h = '';
    for (const [titulo, l] of grupos) {
      if (titulo) h += '<div class="seccion">' + titulo + '</div>';
      h += galeria ? '<div class="galeria">' + l.map(tarjeta).join('') + '</div>' : '<div class="grupo">' + l.map(filaNota).join('') + '</div>';
    }
    cuerpo.innerHTML = sub + h;
  },

  pintarBusqueda(q, cont, lista) {
    const res = buscarNotas(q, lista);
    if (!res.length) { cont.innerHTML = '<p class="vacio">No se encontró "' + esc(q) + '"</p>'; return; }
    const re = new RegExp('(' + q.trim().split(/\s+/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    cont.innerHTML = '<div class="seccion">' + res.length + ' resultado' + (res.length > 1 ? 's' : '') + '</div><div class="grupo">' +
      res.map(r => '<div class="fila" data-nota="' + r.nota.id + '" data-q="' + esc(q) + '">' + mini(r.nota) + '<div class="txt"><div class="t">' + esc(r.nota.titulo) + '</div>' +
        '<div class="d">' + (TIPO_FUENTE[r.donde] ? '<b>' + TIPO_FUENTE[r.donde] + ':</b> ' : '') + esc(r.frag).replace(re, '<mark>$1</mark>') + '</div></div></div>').join('') + '</div>';
  },

  /* ---------- Menús ---------- */
  menuNotaLista(n) {
    if (n.borrada) {
      return hoja(n.titulo, [
        { ico: '♻️', t: 'Restaurar', f: () => { restaurarNota(n); App.refrescar(); } },
        { ico: '🗑️', t: 'Eliminar para siempre', peligro: true, f: async () => { if (await confirmar('Se borrará "' + n.titulo + '" con sus fotos y audios. No se puede deshacer.', 'Eliminar')) { eliminarDefinitivo(n.id); App.refrescar(); } } }
      ]);
    }
    hoja(n.titulo, [
      { ico: '📌', t: n.fijada ? 'Quitar de favoritos' : 'Agregar a favoritos', f: () => { n.fijada = !n.fijada; guardarNota(n, { sinFecha: true, sinHistorial: true }); App.refrescar(); } },
      { ico: '📒', t: 'Mover a otro cuaderno', f: () => App.elegirCarpeta(c => { n.carpeta = c; guardarNota(n, { sinFecha: true, sinHistorial: true }); App.refrescar(); }) },
      { ico: '📦', t: 'Compartir (con adjuntos)', f: () => N.compartirNotas(JSON.stringify([n.id]), n.titulo, '') },
      { ico: '🗑️', t: 'Eliminar', peligro: true, f: () => { borrarNota(n); App.refrescar(); avisar('Enviada a la papelera'); } }
    ]);
  },

  menuCarpeta(id) {
    if (id === 'NOTAS' || id === NOTAS_RAPIDAS) return hoja(id === 'NOTAS' ? 'Notas generales' : 'Notas rápidas', [{ ico: '🎨', t: 'Color y portada', f: () => App.portada(id) }]);
    const c = D.carpetas.find(x => x.id === id);
    if (!c) return;
    hoja(c.nombre, [
      { ico: '🎨', t: 'Color y portada', f: () => App.portada(c.id) },
      { ico: '📂', t: 'Subcuaderno nuevo', f: () => App.nuevoCuaderno(c.id) },
      { ico: '✏️', t: 'Cambiar nombre', f: async () => { const nom = await preguntar('Nombre de la carpeta', '', '', 'text', c.nombre); if (nom && nom.trim()) { c.nombre = nom.trim(); guardarCarpetas(); App.pintarCarpetas(); } } },
      { ico: '📦', t: 'Compartir cuaderno', sub: 'Todas sus notas con adjuntos (.zip)', f: () => {
        const ids = notasVivas().filter(n => descendientes(c.id).includes(n.carpeta)).map(n => n.id);
        if (!ids.length) return avisar('La carpeta está vacía');
        N.compartirNotas(JSON.stringify(ids), c.nombre, JSON.stringify({ nombre: c.nombre }));
      } },
      { ico: '🗑️', t: 'Eliminar cuaderno', sub: 'Sus notas van a la papelera', peligro: true, f: async () => { if (await confirmar('¿Eliminar "' + c.nombre + '"? Sus notas irán a la papelera.', 'Eliminar')) { eliminarCarpeta(c.id); App.pintarCarpetas(); } } }
    ]);
  },

  elegirCarpeta(cb) {
    const ops = [{ ico: '📒', t: 'Notas generales', f: () => cb(null) }];
    const agregar = (padre, nivel) => { for (const c of hijas(padre)) { ops.push({ ico: '📒', t: '   '.repeat(nivel) + c.nombre, f: () => cb(c.id) }); agregar(c.id, nivel + 1); } };
    agregar(null, 0);
    ops.push({ ico: '➕', t: 'Cuaderno nuevo…', f: async () => { const nom = await preguntar('Cuaderno nuevo', '', 'Nombre'); if (nom && nom.trim()) cb(crearCarpeta(nom.trim(), null).id); } });
    hoja('Mover a…', ops);
  },

  editarInteligente(existente) {
    const cr = existente ? existente.criterios : { etiquetas: [], modo: 'alguna' };
    const etq = todasEtiquetas().map(e => e[0]);
    const h = abrirHoja('<h2>' + (existente ? 'Editar' : 'Nueva') + ' carpeta inteligente</h2><div class="campos">' +
      '<label>Nombre</label><input type="text" id="ci-nombre">' +
      '<label>Etiquetas</label><div class="marcas" id="ci-etq" style="padding:0">' + (etq.length ? etq.map(e => '<button class="chip" data-e="' + esc(e) + '">#' + esc(e) + '</button>').join('') : '<small>Aún no hay #etiquetas en tus notas</small>') + '</div>' +
      '<label>Si tiene varias etiquetas</label><select id="ci-modo"><option value="alguna">Cualquiera de ellas</option><option value="todas">Todas ellas</option></select>' +
      '<label>Fecha</label><select id="ci-dias"><option value="">Cualquier fecha</option><option value="1">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 3 meses</option></select>' +
      '<select id="ci-campo" style="margin-top:8px"><option value="modificada">Fecha de modificación</option><option value="creada">Fecha de creación</option></select>' +
      '<label><input type="checkbox" id="ci-adj"> Con archivos adjuntos</label>' +
      '<label><input type="checkbox" id="ci-lis"> Con listas de verificación</label>' +
      '<label><input type="checkbox" id="ci-fij"> Solo fijadas</label>' +
      '<label><input type="checkbox" id="ci-blo"> Solo bloqueadas</label>' +
      '</div><div class="botones"><button class="boton" onclick="cerrarHoja()">Cancelar</button><button class="boton primario" id="ci-ok">Guardar</button></div>');
    const sel = new Set(cr.etiquetas || []);
    h.querySelector('#ci-nombre').value = existente ? existente.nombre : '';
    h.querySelectorAll('[data-e]').forEach(b => { b.classList.toggle('activo', sel.has(b.dataset.e)); b.onclick = () => { sel.has(b.dataset.e) ? sel.delete(b.dataset.e) : sel.add(b.dataset.e); b.classList.toggle('activo'); }; });
    h.querySelector('#ci-modo').value = cr.modo || 'alguna';
    h.querySelector('#ci-dias').value = cr.dias || '';
    h.querySelector('#ci-campo').value = cr.fechaCampo || 'modificada';
    h.querySelector('#ci-adj').checked = !!cr.adjuntos; h.querySelector('#ci-lis').checked = !!cr.listas;
    h.querySelector('#ci-fij').checked = !!cr.fijadas; h.querySelector('#ci-blo').checked = !!cr.bloqueadas;
    h.querySelector('#ci-ok').onclick = () => {
      const nombre = h.querySelector('#ci-nombre').value.trim() || 'Carpeta inteligente';
      const criterios = { etiquetas: [...sel], modo: h.querySelector('#ci-modo').value, dias: +h.querySelector('#ci-dias').value || null,
        fechaCampo: h.querySelector('#ci-campo').value, adjuntos: h.querySelector('#ci-adj').checked, listas: h.querySelector('#ci-lis').checked,
        fijadas: h.querySelector('#ci-fij').checked, bloqueadas: h.querySelector('#ci-blo').checked };
      if (existente) { existente.nombre = nombre; existente.criterios = criterios; }
      else D.inteligentes.push({ id: 'i' + Date.now().toString(36), nombre, criterios });
      guardarCarpetas(); cerrarHoja(); App.pintarCarpetas();
    };
  },

  async crearContrasena() {
    const h = abrirHoja('<h2>Contraseña de notas</h2><p class="texto">Una sola contraseña abre todas tus notas bloqueadas. Si la olvidas no se pueden recuperar.</p>' +
      '<div class="campos"><label>Contraseña</label><input type="password" id="cc-1"><label>Repetir</label><input type="password" id="cc-2">' +
      '<label>Pista (opcional)</label><input type="text" id="cc-p"><label><input type="checkbox" id="cc-h" checked> Abrir también con huella</label></div>' +
      '<div class="botones"><button class="boton" id="cc-no">Cancelar</button><button class="boton primario" id="cc-ok">Guardar</button></div>');
    return new Promise(res => {
      _cancelarHoja = () => res(false);
      h.querySelector('#cc-no').onclick = () => cerrarHoja();
      h.querySelector('#cc-ok').onclick = async () => {
        const a = h.querySelector('#cc-1').value, b = h.querySelector('#cc-2').value;
        if (a.length < 4) return avisar('Usa al menos 4 caracteres');
        if (a !== b) return avisar('Las contraseñas no son iguales');
        const huella = h.querySelector('#cc-h').checked;
        _cancelarHoja = null; cerrarHoja();
        await crearClave(a, h.querySelector('#cc-p').value);
        if (huella) { const r = await pedir('huellaGuardar', a); if (!r.ok) avisar('No se activó la huella (puedes hacerlo en Ajustes)'); }
        res(true);
      };
    });
  },

  /* ---------- Ajustes ---------- */
  pintarAjustes() {
    const a = D.ajustes;
    const od = JSON.parse(N.oneDriveEstado());
    const sw = (id, on) => '<button class="interruptor' + (on ? ' on' : '') + '" data-sw="' + id + '"></button>';
    const fila = (txt, sub, der) => '<div class="ajuste"><div class="txt">' + txt + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (der || '') + '</div>';
    const btn = (acc, t, prim) => '<button class="chip' + (prim ? ' activo' : '') + '" data-acc="' + acc + '">' + t + '</button>';
    let h = '';
    h += '<div class="seccion">Pantalla</div><div class="grupo">' +
      fila('Tamaño de letra', a.letra + ' px', btn('letra-', 'A−') + btn('letra+', 'A+')) +
      fila('Mover marcados al final', 'En las listas de verificación', sw('marcados', a.marcadosAlFinal)) + '</div>';
    h += '<div class="seccion">Notas bloqueadas</div><div class="grupo">' +
      (a.verificador ? fila('Contraseña de notas', 'Creada' + (a.pista ? ' · pista: ' + esc(a.pista) : ''), btn('cambiar-clave', 'Cambiar')) +
        fila('Abrir con huella', '', sw('huella', N.huellaActiva())) +
        fila('Bloquear ahora', 'Cierra las notas abiertas', btn('bloquear-ya', 'Bloquear'))
        : fila('Contraseña de notas', 'Aún no creada', btn('crear-clave', 'Crear', true))) + '</div>';
    h += '<div class="seccion">OneDrive</div><div class="grupo">' +
      (od.conectado ? fila('Conectado', esc(od.cuenta || ''), btn('sync', 'Sincronizar ahora', true)) +
        fila('Sincronizar solo', 'Al abrir la app y al salir de una nota', sw('syncauto', a.sincronizarAuto)) +
        fila('Solo con WiFi', '', sw('wifi', od.soloWifi)) + fila('Desconectar OneDrive', '', btn('od-salir', 'Desconectar'))
        : fila('Sincronizar con OneDrive', 'Tus notas en la carpeta OneDrive/CuadernoJAT de tu cuenta Hotmail/Outlook', btn('od-conectar', 'Conectar', true))) + '</div>';
    h += '<div class="seccion">Herramientas</div><div class="grupo">' +
      fila('Transcripción sin internet', N.modeloVozListo() ? 'Modelo de voz en español descargado ✓' : 'Falta descargar el modelo de voz (40 MB)', N.modeloVozListo() ? '' : btn('modelo', 'Descargar', true)) +
      fila('Clave de Gemini', a.geminiClave ? 'Guardada ✓ (reescribir y cambiar tono)' : 'Opcional: para reescribir y cambiar el tono', btn('gemini', a.geminiClave ? 'Cambiar' : 'Poner')) + '</div>';
    h += '<div class="seccion">Respaldo</div><div class="grupo">' +
      fila('Dónde se guardan tus notas', esc(N.carpetaRaiz()), N.permisoArchivos() ? '' : btn('permiso', 'Dar permiso', true)) +
      fila('Respaldo completo (.zip)', 'Se guarda en Descargas/CuadernoJAT', btn('respaldo', 'Hacer')) +
      fila('Importar nota o respaldo', 'Un .zip de Cuaderno JAT', btn('importar', 'Importar')) + '</div>';
    h += '<div class="seccion">Nota rápida</div><div class="grupo">' +
      fila('Desde el panel de arriba', 'Baja el panel de ajustes rápidos → ✏️ editar → arrastra "Nota rápida". Funciona aunque el teléfono esté bloqueado.') +
      fila('Desde el ícono', 'Mantén apretado el ícono de Cuaderno JAT: Nueva nota, Lista, Escanear o Grabar audio.') +
      fila('Desde otra app', 'Toca Compartir → Cuaderno JAT y se crea una nota con el enlace o texto que estabas viendo.') + '</div>';
    h += '<div class="seccion">Actualizaciones</div><div class="grupo">' +
      fila('Versión instalada', esc(N.version()), btn('buscar-act', 'Buscar ahora', true)) +
      fila('Buscar sola al abrir', '', sw('autoact', a.autoActualizar)) + '</div>';
    h += '<div class="firma"><svg width="46" height="28" viewBox="0 0 46 28"><path d="M3 10 Q8 4 13 10 T23 10 T33 10 T43 10" stroke="#2EAF6B" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M3 20 Q8 14 13 20 T23 20 T33 20 T43 20" stroke="#2EAF6B" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/></svg>' +
      '<div><div class="logo"><span>Jan</span>Oceans</div><small>JAT – Jorge Andrés Toledo · Cuenca, Ecuador · Dic 2026</small></div></div>';
    $('ajustes-cuerpo').innerHTML = h;
  },

  async accionAjuste(acc, el) {
    const a = D.ajustes;
    switch (acc) {
      case 'letra-': case 'letra+':
        a.letra = Math.max(16, Math.min(30, a.letra + (acc === 'letra+' ? 2 : -2)));
        document.documentElement.style.setProperty('--letra', a.letra + 'px'); guardarAjustes(); break;
      case 'marcados': a.marcadosAlFinal = !a.marcadosAlFinal; guardarAjustes(); break;
      case 'autoact': a.autoActualizar = !a.autoActualizar; guardarAjustes(); break;
      case 'syncauto': a.sincronizarAuto = !a.sincronizarAuto; guardarAjustes(); break;
      case 'wifi': N.soloWifi(!JSON.parse(N.oneDriveEstado()).soloWifi); break;
      case 'crear-clave': await App.crearContrasena(); break;
      case 'cambiar-clave': {
        const v = await preguntar('Contraseña actual', '', '', 'password'); if (v == null) return;
        const n1 = await preguntar('Contraseña nueva', 'Al menos 4 caracteres', '', 'password'); if (!n1 || n1.length < 4) return;
        const p = await preguntar('Pista (opcional)', '', '');
        avisar((await cambiarClave(v, n1, p || '')) ? 'Contraseña cambiada' : 'La contraseña actual no es correcta');
        break;
      }
      case 'huella':
        if (N.huellaActiva()) N.quitarHuella();
        else {
          const c = D.claveSesion || await preguntar('Contraseña de notas', 'Para activar la huella', '', 'password');
          if (c && await claveCorrecta(c)) { const r = await pedir('huellaGuardar', c); avisar(r.ok ? 'Huella activada' : 'No se activó'); }
          else if (c) avisar('Contraseña incorrecta');
        }
        break;
      case 'bloquear-ya': cerrarBloqueadas(); avisar('🔒 Notas bloqueadas'); break;
      case 'od-conectar': return App.conectarOneDrive();
      case 'od-salir': if (await confirmar('¿Desconectar OneDrive? Tus notas siguen en el teléfono y en OneDrive.', 'Desconectar')) N.desconectarOneDrive(); break;
      case 'sync': N.sincronizar(true); avisar('Sincronizando…'); break;
      case 'modelo': N.descargarModeloVoz(); avisar('Descargando modelo de voz…'); break;
      case 'gemini': {
        const v = await preguntar('Clave de Gemini', 'Créala gratis en aistudio.google.com → Get API key. Déjala vacía para quitarla.', 'AIza…', 'text', a.geminiClave);
        if (v != null) { a.geminiClave = v.trim(); guardarAjustes(); }
        break;
      }
      case 'permiso': N.pedirPermisoArchivos(); return;
      case 'respaldo': { avisar('Haciendo respaldo…'); const r = await pedir('respaldo'); avisar(r.ok ? 'Respaldo listo: ' + r.ruta : 'No se pudo: ' + r.error); return; }
      case 'importar': {
        const r = await pedir('importar');
        if (!r.ok) { if (r.error) avisar(r.error); return; }
        cargarTodo();
        if (r.carpeta) { try { const c = JSON.parse(r.carpeta); const nueva = crearCarpeta(c.nombre + ' (compartida)', null); r.ids.forEach(id => { const n = D.notas.get(id); if (n) { n.carpeta = nueva.id; guardarNota(n, { sinFecha: true, sinHistorial: true }); } }); } catch (e) {} }
        avisar('Se importaron ' + r.ids.length + ' notas');
        break;
      }
      case 'buscar-act': return App.buscarActualizacion(true);
      case 'permiso-carpetas': N.pedirPermisoArchivos(); return;
    }
    if (pila[pila.length - 1] === 'p-ajustes') App.pintarAjustes();
  },

  async conectarOneDrive() {
    const od = JSON.parse(N.oneDriveEstado());
    const h = abrirHoja('<h2>Conectar OneDrive</h2><p class="texto">Pega el "ID de aplicación (cliente)" que registraste en Microsoft. Luego se mostrará un código para escribir en microsoft.com/devicelogin con tu cuenta Hotmail/Outlook.</p>' +
      '<div class="campos"><label>ID de aplicación</label><input type="text" id="od-id" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"></div>' +
      '<div class="botones"><button class="boton" onclick="cerrarHoja()">Cancelar</button><button class="boton primario" id="od-ok">Continuar</button></div>');
    h.querySelector('#od-id').value = od.idApp || '';
    h.querySelector('#od-ok').onclick = () => {
      const id = h.querySelector('#od-id').value.trim();
      if (!/^[0-9a-f-]{36}$/i.test(id)) return avisar('Ese ID no parece correcto');
      cerrarHoja(); N.conectarOneDrive(id); avisar('Pidiendo código a Microsoft…');
    };
  },

  async buscarActualizacion(manual) {
    const r = await pedir('buscarActualizacion');
    if (!r.ok) { if (manual) avisar(r.error || 'Sin conexión'); return; }
    if (!r.hay) { if (manual) avisar('Tienes la última versión (' + r.actual + ')'); return; }
    const h = abrirHoja('<h2>Nueva versión ' + esc(r.nueva) + '</h2><p class="texto">Tienes la ' + esc(r.actual) + '.</p><div class="resultado-ia"></div>' +
      '<div class="barra-progreso oculto" id="act-barra"><i></i></div><div class="botones"><button class="boton" onclick="cerrarHoja()">Después</button><button class="boton primario" id="act-ok">Actualizar</button></div>');
    h.querySelector('.resultado-ia').textContent = r.notas || 'Mejoras y correcciones.';
    h.querySelector('#act-ok').onclick = () => { h.querySelector('#act-barra').classList.remove('oculto'); N.instalarActualizacion(r.url); };
  },

  async manejarInicio(j) {
    App.modoBloqueo = !!j.bloqueado;
    document.body.classList.toggle('bloqueado', App.modoBloqueo);
    const acc = j.accion;
    if (acc === 'normal') return;
    if (pila[pila.length - 1] === 'p-editor') await Editor.cerrar();
    pestanaActual = 'biblioteca'; pila = ['p-carpetas']; pintarPantallas();
    if (acc === 'nueva') App.nuevaNota(null, null);
    else if (acc === 'rapida') App.nuevaNota(null, NOTAS_RAPIDAS);
    else if (acc === 'lista') App.nuevaNota('<h1>Lista</h1><ul class="check"><li><br></li></ul>', null);
    else if (acc === 'escanear') { App.nuevaNota('<h1>Escaneo</h1><p><br></p>', null); setTimeout(() => Editor.escanear(), 300); }
    else if (acc === 'grabar') { App.nuevaNota('<h1>Grabación</h1><p><br></p>', null); setTimeout(() => Editor.empezarGrabacion(), 300); }
    else if (acc === 'compartido') {
      const n = { id: j.id };
      const texto = (j.texto || '').trim();
      const titulo = j.asunto || (j.origen ? 'Desde ' + j.origen : 'Nota rápida');
      let html = '<h1>' + esc(titulo) + '</h1>';
      if (texto) html += texto.split('\n').map(l => '<p>' + (esc(l).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>') || '<br>') + '</p>').join('');
      html += (j.imagenes || []).map(r => Editor.figuraImg({ ruta: r })).join('');
      if (j.origen) html += '<p style="color:#6B6F78">📎 Compartido desde ' + esc(j.origen) + ' · ' + fechaLarga(Date.now()) + '</p>';
      html += '<p><br></p>';
      const nota = nuevaNota(NOTAS_RAPIDAS, html);
      D.notas.delete(nota.id); nota.id = n.id; D.notas.set(nota.id, nota);
      await guardarNota(nota);
      App.abrirNota(nota, { nueva: true });
      (j.imagenes || []).forEach(r => Editor.indexar(nota, r, 'imagen'));
    }
  }
};

function describirCriterios(c) {
  const p = [];
  if (c.etiquetas && c.etiquetas.length) p.push(c.etiquetas.map(e => '#' + e).join(c.modo === 'todas' ? ' y ' : ' o '));
  if (c.dias) p.push((c.fechaCampo === 'creada' ? 'creadas' : 'editadas') + ' en ' + (c.dias === 1 ? 'hoy' : c.dias + ' días'));
  if (c.adjuntos) p.push('con adjuntos');
  if (c.listas) p.push('con listas');
  if (c.fijadas) p.push('fijadas');
  if (c.bloqueadas) p.push('bloqueadas');
  return p.join(' · ') || 'Todas las notas';
}

function mini(n) {
  if (n.bloqueada) return '<span class="ico">🔒</span>';
  if (n.miniatura) return '<img class="mini" loading="lazy" src="' + urlArchivo(n.miniatura) + '">';
  return '<span class="ico">' + (n.lista ? '☑️' : '📝') + '</span>';
}
function fechaCorta(ms) {
  const d = new Date(ms), hoy = new Date();
  if (d.toDateString() === hoy.toDateString()) return d.toLocaleTimeString('es-EC', { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: d.getFullYear() === hoy.getFullYear() ? undefined : 'numeric' });
}
function filaNota(n) {
  return '<div class="fila" data-nota="' + n.id + '">' + mini(n) + '<div class="txt"><div class="t">' + (n.fijada ? '❤️ ' : '') + esc(n.titulo || 'Nota nueva') + '</div>' +
    '<div class="d">' + fechaCorta(n.modificada) + '  ' + (n.bloqueada ? 'Bloqueada' : esc(n.resumen || '')) + '</div></div><button class="mas" data-menu-n="' + n.id + '">⋯</button></div>';
}
function tarjeta(n) {
  const vista = n.bloqueada ? '<div style="font-size:3em;text-align:center;padding-top:30px">🔒</div>'
    : n.miniatura ? '<img loading="lazy" src="' + urlArchivo(n.miniatura) + '">' : esc(plano(n).slice(0, 260));
  return '<div class="tarjeta-n" data-nota="' + n.id + '"><div class="vista">' + vista + '</div><div class="t">' + esc(n.titulo) + '</div><div class="d">' + fechaCorta(n.modificada) + '</div></div>';
}

/* ================= Sincronización ================= */
let _tSync;
function programarSincronizacion() {
  clearTimeout(_tSync);
  _tSync = setTimeout(() => { if (D.ajustes.sincronizarAuto && JSON.parse(N.oneDriveEstado()).conectado) N.sincronizar(false); }, 4000);
}

/* ================= Arranque ================= */
function arrancar() {
  cargarTodo();
  document.documentElement.style.setProperty('--letra', D.ajustes.letra + 'px');
  Editor.iniciar();
  Dibujo.iniciar();

  $('fondo-hoja').onclick = cerrarHoja;
  document.querySelectorAll('[data-atras]').forEach(b => b.onclick = () => window.atras());
  ponerIconos();
  document.querySelectorAll('#nav [data-tab]').forEach(b => b.onclick = () => App.pestana(b.dataset.tab));
  $('b-nueva-nota-1').onclick = () => App.nuevaNota(null, null);
  $('b-nueva-nota-2').onclick = () => App.nuevaNota(null, App.lista.tipo === 'carpeta' ? App.lista.id : null);
  $('b-nueva-nota-3').onclick = () => App.nuevaNota(null, null);
  $('b-nueva-carpeta').onclick = () => App.nuevoCuaderno(null);
  $('calendario-cuerpo').onclick = e => {
    const t = e.target.closest('[data-mes],[data-dia],[data-nota],[data-menu-n]');
    if (!t) return;
    if (t.dataset.menuN) return App.menuNotaLista(D.notas.get(t.dataset.menuN));
    if (t.dataset.mes) { const m = App.mesCal; App.mesCal = new Date(m.getFullYear(), m.getMonth() + +t.dataset.mes, 1); App.pintarCalendario(); }
    else if (t.dataset.dia) { App.diaCal = t.dataset.dia; App.pintarCalendario(); }
    else App.abrirNota(D.notas.get(t.dataset.nota));
  };
  $('buscar-todo').oninput = () => App.pintarCarpetas();
  $('buscar-lista').oninput = () => App.pintarLista();
  $('b-vista').onclick = () => { D.ajustes.vista = D.ajustes.vista === 'galeria' ? 'lista' : 'galeria'; guardarAjustes(); App.pintarLista(); };
  $('b-lista-menu').onclick = () => {
    const ops = [
      { ico: '🕘', t: 'Ordenar por fecha de edición', f: () => { D.ajustes.orden = 'modificada'; guardarAjustes(); App.pintarLista(); } },
      { ico: '🆕', t: 'Ordenar por fecha de creación', f: () => { D.ajustes.orden = 'creada'; guardarAjustes(); App.pintarLista(); } },
      { ico: '🔤', t: 'Ordenar por título', f: () => { D.ajustes.orden = 'titulo'; guardarAjustes(); App.pintarLista(); } },
      { ico: D.ajustes.vista === 'galeria' ? '☰' : '▦', t: D.ajustes.vista === 'galeria' ? 'Ver como lista' : 'Ver como galería', f: () => $('b-vista').click() }
    ];
    if (App.lista.tipo === 'int') ops.push({ ico: '⚙️', t: 'Editar carpeta inteligente', f: () => App.editarInteligente(D.inteligentes.find(x => x.id === App.lista.id)) });
    if (App.lista.tipo === 'papelera') ops.push({ ico: '🗑️', t: 'Vaciar papelera', peligro: true, f: async () => { if (await confirmar('¿Borrar para siempre todas las notas de la papelera?', 'Vaciar')) { [...D.notas.values()].filter(n => n.borrada).forEach(n => eliminarDefinitivo(n.id)); App.pintarLista(); } } });
    if (D.claveSesion) ops.push({ ico: '🔒', t: 'Bloquear ahora', f: () => { cerrarBloqueadas(); avisar('🔒 Notas bloqueadas'); } });
    hoja(null, ops);
  };

  // Toques en listas (un solo escuchador por pantalla)
  $('carpetas-cuerpo').onclick = e => {
    const t = e.target;
    if (t.dataset.exp) { D.ajustes.expandidas[t.dataset.exp] = !D.ajustes.expandidas[t.dataset.exp]; guardarAjustes(); App.pintarCarpetas(); return; }
    if (t.dataset.menuC) return App.menuCarpeta(t.dataset.menuC);
    if (t.dataset.menuI) {
      const c = D.inteligentes.find(x => x.id === t.dataset.menuI);
      return hoja(c.nombre, [
        { ico: '✏️', t: 'Editar', f: () => App.editarInteligente(c) },
        { ico: '🗑️', t: 'Eliminar carpeta inteligente', sub: 'Las notas no se borran', peligro: true, f: () => { D.inteligentes = D.inteligentes.filter(x => x !== c); guardarCarpetas(); App.pintarCarpetas(); } }
      ]);
    }
    const mc = t.closest('[data-menu-c]'); if (mc) { e.stopPropagation(); return App.menuCarpeta(mc.dataset.menuC); }
    if (t.closest('[data-acc="nuevo-cuaderno"]')) return App.nuevoCuaderno(null);
    if (t.dataset.acc === 'nueva-int') return App.editarInteligente(null);
    if (t.dataset.acc === 'permiso') return N.pedirPermisoArchivos();
    const ir = t.closest('[data-ir]'); if (ir) return App.irA(ir.dataset.ir);
    const fn = t.closest('[data-nota]'); if (fn) App.abrirNota(D.notas.get(fn.dataset.nota), { buscar: fn.dataset.q });
  };
  $('lista-cuerpo').onclick = e => {
    const t = e.target;
    if (t.closest('[data-acc="sub-nuevo"]')) return App.nuevoCuaderno(App.lista.id);
    const ir = t.closest('[data-ir]'); if (ir) return App.irA(ir.dataset.ir);
    if (t.dataset.menuN) return App.menuNotaLista(D.notas.get(t.dataset.menuN));
    const fn = t.closest('[data-nota]');
    if (!fn) return;
    const n = D.notas.get(fn.dataset.nota);
    if (n.borrada) return App.menuNotaLista(n);
    App.abrirNota(n, { buscar: fn.dataset.q });
  };
  $('lista-cuerpo').addEventListener('contextmenu', e => {
    const fn = e.target.closest('[data-nota]'); if (!fn) return;
    e.preventDefault(); App.menuNotaLista(D.notas.get(fn.dataset.nota));
  });
  $('ajustes-cuerpo').onclick = e => {
    const t = e.target.closest('[data-acc],[data-sw]');
    if (t) App.accionAjuste(t.dataset.acc || t.dataset.sw, t);
  };

  // Mensajes del teléfono
  escuchar('inicio', j => App.manejarInicio(j));
  let permisoAntes = N.permisoArchivos();
  escuchar('volver', j => {
    if (j.permisoArchivos && !permisoAntes) {
      permisoAntes = true;
      avisar('✅ Respaldo activado en Documentos/CuadernoJAT');
      setTimeout(() => { cargarTodo(); App.refrescar(); }, 1500);
    }
    if (pila[pila.length - 1] === 'p-ajustes') App.pintarAjustes();
  });
  escuchar('modelo', j => {
    const barra = $('m-barra'), est = $('m-estado');
    if (barra) barra.style.width = j.pct + '%';
    if (est) est.textContent = j.estado === 'descargando' ? 'Descargando… ' + j.pct + '%' : j.estado === 'instalando' ? 'Instalando…' : j.estado === 'listo' ? '✅ Listo. Ya puedes grabar con transcripción.' : '⚠️ ' + (j.error || '');
    if (j.estado === 'listo') { avisar('✅ Modelo de voz listo'); if (pila[pila.length - 1] === 'p-ajustes') App.pintarAjustes(); }
    if (j.estado === 'error') avisar('⚠️ No se pudo descargar el modelo: ' + j.error);
  });
  escuchar('onedrive', j => {
    if (j.estado === 'codigo') {
      const h = abrirHoja('<h2>Escribe este código</h2><p class="texto">Abre la página, inicia sesión con tu cuenta Hotmail/Outlook y escribe:</p>' +
        '<div style="font-size:2em;font-weight:900;text-align:center;letter-spacing:4px;margin:16px">' + esc(j.codigo) + '</div>' +
        '<div class="botones"><button class="boton" id="od-copiar">Copiar código</button><button class="boton primario" id="od-abrir">Abrir página</button></div>');
      h.querySelector('#od-copiar').onclick = () => Escritura.copiar(j.codigo);
      h.querySelector('#od-abrir').onclick = () => { Escritura.copiar(j.codigo); N.abrirUrl(j.url); };
    } else if (j.estado === 'conectado') { cerrarHoja(); avisar('✅ OneDrive conectado'); N.sincronizar(true); App.refrescar(); if (pila[pila.length - 1] === 'p-ajustes') App.pintarAjustes(); }
    else if (j.estado === 'error') avisar('OneDrive: ' + j.error);
    else if (j.estado === 'listo') {
      if (j.bajados > 0 && pila[pila.length - 1] !== 'p-editor') { cargarTodo(); App.refrescar(); }
      if (j.subidos || j.bajados) avisar('☁️ OneDrive: ' + j.subidos + ' subidos, ' + j.bajados + ' bajados');
    }
  });
  escuchar('tinta', j => {
    const e = $('tinta-estado');
    if (j.estado === 'descargando' && e) e.textContent = 'La primera vez se baja el reconocimiento de letra en español (unos 20 MB). Después funciona sin internet.';
  });
  escuchar('actualizacion', j => {
    const b = document.querySelector('#act-barra i');
    if (b) b.style.width = j.pct + '%';
    if (j.estado === 'permiso') avisar('Permite instalar apps desde Cuaderno JAT y vuelve a tocar Actualizar');
    if (j.estado === 'error') avisar('No se pudo descargar la actualización');
  });

  pintarPantallas();
  App.pintarCarpetas();
  let inicio = { accion: 'normal' };
  try { inicio = JSON.parse(N.inicio()); } catch (e) {}
  App.manejarInicio(inicio);
  if (!inicio.bloqueado) {
    // Busca actualización sola como máximo cada 6 horas (GitHub limita las consultas)
    if (D.ajustes.autoActualizar && EN_TELEFONO && Date.now() - (D.ajustes.ultimaBusquedaAct || 0) > 6 * 3600e3) {
      D.ajustes.ultimaBusquedaAct = Date.now(); guardarAjustes();
      setTimeout(() => App.buscarActualizacion(false), 2500);
    }
    programarSincronizacion();
  }
}

document.addEventListener('DOMContentLoaded', arrancar);
