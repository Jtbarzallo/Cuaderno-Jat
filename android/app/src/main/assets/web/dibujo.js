/* Dibujo y anotación: bolígrafo, marcador, resaltador, borrador, regla y firmas.
   Sirve para dibujos dentro de la nota y para anotar fotos, escaneos y PDF. */
'use strict';

const Dibujo = (() => {
  const COLORES = ['#1B1C20', '#1E3A8A', '#D93025', '#2EAF6B', '#F08C00', '#7B3FBF', '#F2C94C', '#FFFFFF'];
  const GROSORES = [6, 12, 22];
  const ANCHO_INT = 1200;

  let lienzo, g, caja, base, gb;
  let est = null;      // estado del dibujo abierto
  let resolver = null;

  function iniciar() {
    lienzo = document.getElementById('lienzo');
    g = lienzo.getContext('2d');
    caja = document.getElementById('lienzo-caja');
    base = document.createElement('canvas');
    gb = base.getContext('2d');

    const colores = document.getElementById('d-colores');
    COLORES.forEach(c => {
      const b = document.createElement('button');
      b.className = 'c'; b.style.background = c; b.dataset.color = c;
      b.onclick = () => { est.color = c; pintarSeleccion(); if (est.herr === 'borrador' || est.herr === 'mano') elegir('boli'); };
      colores.appendChild(b);
    });
    GROSORES.forEach((w, i) => {
      const b = document.createElement('button');
      b.className = 'g'; b.dataset.grosor = i;
      b.innerHTML = '<i style="height:' + (3 + i * 4) + 'px"></i>';
      b.onclick = () => { est.grosor = i; pintarSeleccion(); };
      colores.appendChild(b);
    });

    document.querySelectorAll('#d-herr button').forEach(b => b.onclick = () => {
      const h = b.dataset.d;
      if (h === 'firma') return menuFirmas();
      if (h === 'mas') return menuMas();
      elegir(h);
    });
    document.getElementById('d-deshacer').onclick = deshacer;
    document.getElementById('d-rehacer').onclick = rehacer;
    document.getElementById('d-cancelar').onclick = async () => {
      if (est.pila.length > 1 && !(await confirmar('¿Salir sin guardar el dibujo?', 'Salir'))) return;
      cerrar(null);
    };
    document.getElementById('d-listo').onclick = () => cerrar(exportar());

    lienzo.addEventListener('pointerdown', abajo);
    lienzo.addEventListener('pointermove', mover);
    lienzo.addEventListener('pointerup', arriba);
    lienzo.addEventListener('pointercancel', arriba);
    window.addEventListener('resize', () => { if (est) ajustarVista(); });
  }

  function pintarSeleccion() {
    document.querySelectorAll('#d-colores .c').forEach(b => b.classList.toggle('sel', b.dataset.color === est.color));
    document.querySelectorAll('#d-colores .g').forEach(b => b.classList.toggle('sel', +b.dataset.grosor === est.grosor));
    document.querySelectorAll('#d-herr button').forEach(b => b.classList.toggle('sel', b.dataset.d === est.herr));
  }
  function elegir(h) {
    est.herr = h;
    if (h === 'resaltador' && ['#1B1C20', '#1E3A8A', '#FFFFFF'].includes(est.color)) est.color = '#F2C94C';
    pintarSeleccion();
  }

  /** Abre el lienzo. opciones: {titulo, fondo (url), trazos, ancho, alto} → Promise con el resultado o null. */
  function abrir(op) {
    op = op || {};
    return new Promise(async res => {
      resolver = res;
      est = {
        herr: 'boli', color: '#1B1C20', grosor: 0,
        trazos: (op.trazos || []).slice(), pila: [], rehacer: [],
        ancho: op.ancho || ANCHO_INT, alto: op.alto || Math.round(ANCHO_INT * 1.35),
        fondo: null, actual: null, punteros: new Map(), desplaz: 0, sello: null
      };
      est.pila.push(est.trazos.slice());
      if (op.fondo) {
        try {
          const img = await cargarImagen(op.fondo);
          est.fondo = img;
          const esc = Math.min(1, 1600 / img.naturalWidth);
          est.ancho = op.ancho || Math.round(img.naturalWidth * esc);
          est.alto = op.alto || Math.round(img.naturalHeight * esc);
        } catch (e) { avisar('No se pudo abrir la imagen'); }
      }
      document.getElementById('d-titulo').textContent = op.titulo || 'Dibujo';
      mostrarPantalla('p-dibujo');
      await new Promise(r => requestAnimationFrame(r));
      ajustarVista();
      pintarSeleccion();
    });
  }

  function cargarImagen(src) {
    return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
  }

  function ajustarVista() {
    const w = caja.clientWidth;
    est.escala = w / est.ancho;
    const dpr = window.devicePixelRatio || 1;
    lienzo.style.width = w + 'px';
    lienzo.style.height = (est.alto * est.escala) + 'px';
    lienzo.width = Math.round(w * dpr);
    lienzo.height = Math.round(est.alto * est.escala * dpr);
    base.width = lienzo.width; base.height = lienzo.height;
    limitarDesplaz();
    redibujarBase();
    pintar();
  }

  function limitarDesplaz() {
    const max = Math.max(0, est.alto * est.escala - caja.clientHeight + 40);
    est.desplaz = Math.min(max, Math.max(0, est.desplaz));
    lienzo.style.top = (-est.desplaz) + 'px';
  }

  // ---------- Dibujar trazos ----------
  function estilo(ctx, t) {
    const w = GROSORES[t.w] || 3;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = t.c;
    if (t.h === 'marcador') { ctx.lineWidth = w * 2; ctx.globalAlpha = .92; }
    else if (t.h === 'resaltador') { ctx.lineWidth = w * 3.5; ctx.globalAlpha = .35; ctx.lineCap = 'butt'; ctx.globalCompositeOperation = 'multiply'; }
    else ctx.lineWidth = w;
  }

  const imgCache = {};
  function trazar(ctx, t) {
    ctx.save();
    if (t.h === 'img') {
      const im = imgCache[t.src];
      if (im && im.complete) ctx.drawImage(im, t.x, t.y, t.w, t.h2);
      else if (!im) { const i = new Image(); i.onload = () => { redibujarBase(); pintar(); }; i.src = t.src; imgCache[t.src] = i; }
      ctx.restore(); return;
    }
    estilo(ctx, t);
    const p = t.p;
    ctx.beginPath();
    if (p.length === 1) { ctx.arc(p[0][0], p[0][1], ctx.lineWidth / 2, 0, 7); ctx.fillStyle = t.c; ctx.fill(); ctx.restore(); return; }
    ctx.moveTo(p[0][0], p[0][1]);
    if (t.h === 'regla') ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    else {
      for (let i = 1; i < p.length - 1; i++) {
        const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
        ctx.quadraticCurveTo(p[i][0], p[i][1], mx, my);
      }
      ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function pintarTodo(ctx, escala, conFondo) {
    ctx.save();
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, est.ancho, est.alto);
    if (est.fondo && conFondo) ctx.drawImage(est.fondo, 0, 0, est.ancho, est.alto);
    else if (!est.fondo) {
      // renglones suaves como hoja de cuaderno
      ctx.strokeStyle = '#EEF1F6'; ctx.lineWidth = 2;
      for (let y = 90; y < est.alto; y += 70) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(est.ancho, y); ctx.stroke(); }
    }
    for (const t of est.trazos) trazar(ctx, t);
    ctx.restore();
  }

  function redibujarBase() {
    gb.setTransform(1, 0, 0, 1, 0, 0);
    gb.clearRect(0, 0, base.width, base.height);
    pintarTodo(gb, est.escala * (window.devicePixelRatio || 1), true);
  }

  function pintar() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(base, 0, 0);
    if (est.actual) {
      const e = est.escala * (window.devicePixelRatio || 1);
      g.setTransform(e, 0, 0, e, 0, 0);
      trazar(g, est.actual);
    }
  }

  // ---------- Dedo / lápiz ----------
  function punto(ev) {
    const r = lienzo.getBoundingClientRect();
    return [Math.round((ev.clientX - r.left) / est.escala * 10) / 10, Math.round((ev.clientY - r.top) / est.escala * 10) / 10];
  }

  function abajo(ev) {
    lienzo.setPointerCapture(ev.pointerId);
    est.punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (est.punteros.size >= 2 || est.herr === 'mano') { est.actual = null; est.paneo = ev.clientY; pintar(); return; }
    const p = punto(ev);
    if (est.herr === 'borrador') { est.borrando = true; borrarEn(p); return; }
    est.actual = { h: est.herr, c: est.color, w: est.grosor, p: [p] };
    pintar();
  }

  function mover(ev) {
    if (!est.punteros.has(ev.pointerId)) return;
    const ant = est.punteros.get(ev.pointerId);
    est.punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (est.punteros.size >= 2 || est.herr === 'mano') {
      est.desplaz -= (ev.clientY - ant.y) / (est.punteros.size >= 2 ? 1 : 1);
      limitarDesplaz();
      return;
    }
    if (est.borrando) { borrarEn(punto(ev)); return; }
    if (!est.actual) return;
    const evs = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev];
    if (est.actual.h === 'regla') est.actual.p[1] = punto(ev);
    else for (const e of evs) est.actual.p.push(punto(e));
    pintar();
  }

  function arriba(ev) {
    est.punteros.delete(ev.pointerId);
    if (est.borrando) { est.borrando = false; guardarPaso(); return; }
    if (est.actual && est.punteros.size === 0) {
      est.trazos.push(est.actual);
      est.actual = null;
      guardarPaso();
      redibujarBase(); pintar();
    }
  }

  function borrarEn(p) {
    const r = 10 / est.escala;
    const antes = est.trazos.length;
    est.trazos = est.trazos.filter(t => {
      if (t.h === 'img') return !(p[0] > t.x && p[0] < t.x + t.w && p[1] > t.y && p[1] < t.y + t.h2);
      const pts = t.h === 'regla' ? lineaPuntos(t.p[0], t.p[t.p.length - 1]) : t.p;
      return !pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < r + (GROSORES[t.w] || 3) * (t.h === 'resaltador' ? 3 : 1));
    });
    if (est.trazos.length !== antes) { redibujarBase(); pintar(); }
  }
  function lineaPuntos(a, b) {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)), r = [];
    for (let i = 0; i <= n; i++) r.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
    return r;
  }

  function guardarPaso() {
    const ult = est.pila[est.pila.length - 1];
    if (ult && ult.length === est.trazos.length && ult.every((t, i) => t === est.trazos[i])) return;
    est.pila.push(est.trazos.slice());
    est.rehacer = [];
  }
  function deshacer() {
    if (est.pila.length < 2) return;
    est.rehacer.push(est.pila.pop());
    est.trazos = est.pila[est.pila.length - 1].slice();
    redibujarBase(); pintar();
  }
  function rehacer() {
    const s = est.rehacer.pop();
    if (!s) return;
    est.pila.push(s);
    est.trazos = s.slice();
    redibujarBase(); pintar();
  }

  function menuMas() {
    hoja('Más opciones', [
      { ico: '⬇️', t: 'Más espacio abajo', f: () => { est.alto = Math.round(est.alto * 1.4); ajustarVista(); } },
      { ico: '🗑️', t: 'Borrar todo el dibujo', peligro: true, f: () => { est.trazos = []; guardarPaso(); redibujarBase(); pintar(); } }
    ]);
  }

  // ---------- Firmas ----------
  function menuFirmas() {
    const firmas = D.ajustes.firmas || [];
    const ops = firmas.map((r, i) => ({ html: '<img src="' + urlArchivo(r) + '" style="height:54px;max-width:70%;background:#fff;border-radius:8px">', f: () => ponerSello(r) }));
    ops.push({ ico: '✒️', t: 'Nueva firma', f: nuevaFirma });
    if (firmas.length) ops.push({ ico: '🗑️', t: 'Borrar firmas guardadas', peligro: true, f: () => { D.ajustes.firmas = []; guardarAjustes(); } });
    hoja('Firma', ops);
  }

  function nuevaFirma() {
    const h = abrirHoja('<h2>Firma con el dedo</h2><div style="padding:0 16px"><canvas id="pad" style="width:100%;height:220px;background:#fff;border:2px dashed #C9CDD6;border-radius:14px;touch-action:none"></canvas></div>' +
      '<div class="botones"><button class="boton" id="pad-borrar">Borrar</button><button class="boton primario" id="pad-ok">Guardar firma</button></div>');
    const c = h.querySelector('#pad');
    const dpr = window.devicePixelRatio || 1;
    c.width = c.clientWidth * dpr; c.height = 220 * dpr;
    const x = c.getContext('2d'); x.scale(dpr, dpr);
    x.lineWidth = 3.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#10141F';
    let dib = false, hay = false;
    const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); dib = true; hay = true; const p = pos(e); x.beginPath(); x.moveTo(p[0], p[1]); };
    c.onpointermove = e => { if (!dib) return; const p = pos(e); x.lineTo(p[0], p[1]); x.stroke(); };
    c.onpointerup = () => { dib = false; };
    h.querySelector('#pad-borrar').onclick = () => { x.clearRect(0, 0, c.width, c.height); hay = false; };
    h.querySelector('#pad-ok').onclick = () => {
      if (!hay) return;
      const recorte = recortar(c);
      const ruta = 'firmas/firma_' + Date.now() + '.png';
      N.guardarImagen(ruta, recorte);
      D.ajustes.firmas = (D.ajustes.firmas || []).concat(ruta);
      guardarAjustes();
      cerrarHoja();
      ponerSello(ruta);
    };
  }

  /** Recorta la firma al tamaño de lo dibujado, con fondo transparente. */
  function recortar(c) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 10) {
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
    }
    const m = 8; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(c.width, x1 + m); y1 = Math.min(c.height, y1 + m);
    const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0;
    o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }

  /** Pone la firma encima: se arrastra para moverla y con el círculo se cambia el tamaño. */
  async function ponerSello(ruta) {
    const src = urlArchivo(ruta);
    let img;
    try { img = await cargarImagen(src); } catch (e) { return avisar('No se encontró la firma'); }
    imgCache[src] = img;
    const w = est.ancho * .4, h2 = w * img.naturalHeight / img.naturalWidth;
    const s = { x: (est.ancho - w) / 2, y: (est.desplaz / est.escala) + 120, w, h2 };
    const div = document.createElement('div');
    div.className = 'sello';
    div.innerHTML = '<img src="' + src + '"><span class="ok">✓ Fijar</span><span class="tirador">⤡</span>';
    caja.appendChild(div);
    const ubicar = () => {
      const r = lienzo.getBoundingClientRect(), rc = caja.getBoundingClientRect();
      div.style.left = (r.left - rc.left + s.x * est.escala) + 'px';
      div.style.top = (r.top - rc.top + s.y * est.escala) + 'px';
      div.style.width = (s.w * est.escala) + 'px';
      div.style.height = (s.h2 * est.escala) + 'px';
    };
    ubicar();
    let modo = null, ini = null;
    div.onpointerdown = e => {
      e.stopPropagation(); div.setPointerCapture(e.pointerId);
      modo = e.target.classList.contains('tirador') ? 'tam' : e.target.classList.contains('ok') ? 'ok' : 'mover';
      ini = { x: e.clientX, y: e.clientY, s: Object.assign({}, s) };
    };
    div.onpointermove = e => {
      if (!modo || modo === 'ok') return;
      const dx = (e.clientX - ini.x) / est.escala, dy = (e.clientY - ini.y) / est.escala;
      if (modo === 'mover') { s.x = ini.s.x + dx; s.y = ini.s.y + dy; }
      else { s.w = Math.max(60, ini.s.w + dx); s.h2 = s.w * img.naturalHeight / img.naturalWidth; }
      ubicar();
    };
    div.onpointerup = () => {
      if (modo === 'ok') {
        est.trazos.push({ h: 'img', src, x: s.x, y: s.y, w: s.w, h2: s.h2 });
        guardarPaso(); div.remove(); redibujarBase(); pintar();
      }
      modo = null;
    };
  }

  function exportar() {
    const c = document.createElement('canvas');
    c.width = est.ancho; c.height = est.alto;
    pintarTodo(c.getContext('2d'), 1, true);
    return { trazos: est.trazos, ancho: est.ancho, alto: est.alto, png: c.toDataURL('image/jpeg', .9), vacio: est.trazos.length === 0 };
  }

  function cerrar(r) {
    caja.querySelectorAll('.sello').forEach(s => s.remove());
    volverDePantalla();
    const f = resolver; resolver = null;
    if (f) f(r);
  }

  return { iniciar, abrir };
})();
