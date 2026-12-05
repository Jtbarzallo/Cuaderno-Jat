/* Editor de notas: formato, listas de verificación, tablas, enlaces entre notas, secciones plegables,
   etiquetas, adjuntos (fotos, videos, escaneos, PDF, archivos, ubicación), audio con transcripción y bloqueo. */
'use strict';

const Editor = (() => {
  let ed, caja, nota = null, cambios = false, tGuardar = null, tMate = null, rango = null;
  let grabacion = null; // {notaId, ruta, frases}

  function iniciar() {
    ed = document.getElementById('editor');
    caja = document.getElementById('editor-caja');
    document.execCommand('defaultParagraphSeparator', false, 'p');

    ed.addEventListener('input', alEscribir);
    ed.addEventListener('click', alTocar);
    ed.addEventListener('paste', alPegar);
    caja.addEventListener('click', e => { if (e.target === caja) tocarMargen(e); });
    document.addEventListener('selectionchange', () => {
      const s = getSelection();
      if (s.rangeCount && ed.contains(s.anchorNode)) { rango = s.getRangeAt(0).cloneRange(); revisarTabla(); }
    });
    // Los botones no le quitan el teclado al editor
    document.querySelectorAll('#herramientas button, #tabla-barra button').forEach(b =>
      b.addEventListener('pointerdown', e => e.preventDefault()));
    document.querySelectorAll('#herramientas button').forEach(b => b.onclick = () => herramienta(b.dataset.h));
    document.querySelectorAll('#tabla-barra button').forEach(b => b.onclick = () => accionTabla(b.dataset.t));
    document.getElementById('b-listo').onclick = () => { ed.blur(); guardar(); };
    document.getElementById('b-deshacer').onclick = () => { ed.focus(); document.execCommand('undo'); };
    document.getElementById('b-compartir').onclick = menuCompartir;
    document.getElementById('b-papel').onclick = menuPapel;
    iniciarLupa();
    iniciarMover();
    document.getElementById('b-editor-menu').onclick = menuNota;
    document.getElementById('b-desbloquear').onclick = desbloquear;
    document.getElementById('b-detener').onclick = () => N.detenerGrabacion();
    document.addEventListener('visibilitychange', () => { if (document.hidden) guardar(); });

    escuchar('grab_nivel', j => {
      document.getElementById('grab-nivel').style.width = Math.round(j.nivel * 100) + '%';
      document.getElementById('grab-tiempo').textContent = reloj(j.seg);
    });
    escuchar('grab_parcial', j => {
      const t = document.getElementById('grab-texto');
      let em = t.querySelector('em'); if (!em) { em = document.createElement('em'); t.appendChild(em); }
      em.textContent = j.texto;
    });
    escuchar('grab_frase', j => {
      const t = document.getElementById('grab-texto');
      const em = t.querySelector('em'); if (em) em.remove();
      const s = document.createElement('div'); s.textContent = j.texto; t.appendChild(s);
      t.scrollTop = t.scrollHeight;
    });
    escuchar('grab_error', j => { avisar('🎙️ ' + j.error); finGrabacion(null); });
    escuchar('grab_fin', j => finGrabacion(j));
  }

  // ================= Abrir / cerrar =================
  function abrir(n, opciones) {
    opciones = opciones || {};
    nota = n;
    cambios = false;
    document.getElementById('editor-carpeta').textContent = nombreCarpeta(n.carpeta);
    document.getElementById('nota-fecha').textContent = fechaLarga(n.modificada);
    const velo = document.getElementById('bloqueo-velo');
    if (n.bloqueada && !n._abierta) {
      velo.classList.remove('oculto'); ed.classList.add('oculto');
      ed.innerHTML = '';
      document.getElementById('herramientas').classList.add('oculto');
    } else {
      velo.classList.add('oculto'); ed.classList.remove('oculto');
      document.getElementById('herramientas').classList.remove('oculto');
      cargarHtml(n.html);
    }
    aplicarPapel(n.papel);
    pintarEtiquetas();
    caja.scrollTop = 0;
    if (opciones.nueva) setTimeout(() => { ed.focus(); ponerCursor(ed.lastChild || ed, true); }, 80);
    if (opciones.buscar) setTimeout(() => resaltar(opciones.buscar), 120);
  }

  function cargarHtml(html) {
    ed.innerHTML = html || '<h1><br></h1>';
    refrescarRutas(ed);
    estilizarEtiquetas();
    aplicarPliegues();
    Mate.procesar(ed, true);
  }

  /** Vuelve a poner la dirección de cada foto/audio/video según su ruta guardada. */
  function refrescarRutas(raiz) {
    raiz.querySelectorAll('[data-ruta]').forEach(el => {
      if (/^(IMG|VIDEO|AUDIO|SOURCE)$/.test(el.tagName)) el.src = urlArchivo(el.dataset.ruta);
    });
    raiz.querySelectorAll('figure,.pag').forEach(f => f.contentEditable = 'false');
    raiz.querySelectorAll('.mano').forEach(m => { m.contentEditable = 'false'; ajustarMano(m); });
  }

  function htmlActual() {
    const c = ed.cloneNode(true);
    c.querySelectorAll('.escondido').forEach(e => e.classList.remove('escondido'));
    c.querySelectorAll('.elegida,.moviendo').forEach(e => e.classList.remove('elegida', 'moviendo'));
    c.querySelectorAll('[class=""]').forEach(e => e.removeAttribute('class'));
    return c.innerHTML;
  }

  async function guardar() {
    clearTimeout(tGuardar);
    if (!nota || !cambios) return;
    if (nota.bloqueada && !nota._abierta) return;
    cambios = false;
    nota.html = htmlActual();
    await guardarNota(nota);
    pintarEtiquetas();
    document.getElementById('nota-fecha').textContent = fechaLarga(nota.modificada);
  }

  /** Al salir de la nota: guarda, da formato a las #etiquetas y borra la nota si quedó vacía. */
  async function cerrar() {
    if (!nota) return;
    if (L.abierto) cerrarLupa();
    if (!(nota.bloqueada && !nota._abierta)) {
      if (estilizarEtiquetas()) cambios = true;
      await guardar();
      const vacia = !textoPlano(nota.html).trim() && !/<figure|<table|<img/i.test(nota.html);
      if (vacia) { eliminarDefinitivo(nota.id); }
    }
    ocultarTabla();
    nota = null;
    if (CSS.highlights) CSS.highlights.clear();
  }

  function marcarCambio() {
    cambios = true;
    clearTimeout(tGuardar);
    tGuardar = setTimeout(guardar, 1200);
  }

  // ================= Escribir =================
  function alEscribir(e) {
    marcarCambio();
    normalizarRaiz();
    if (e.inputType === 'insertText' && e.data) autoformato(e.data);
    if (e.inputType === 'insertParagraph') {
      const li = bloqueDe(cursorNodo(), true);
      if (li && li.tagName === 'LI' && li.classList.contains('hecho') && !li.textContent.trim()) li.classList.remove('hecho');
    }
    clearTimeout(tMate);
    tMate = setTimeout(() => { Mate.procesar(ed, true); aplicarPliegues(); }, 350);
  }

  /** Si quedó texto suelto (sin párrafo), lo mete en un párrafo sin mover el cursor. */
  function normalizarRaiz() {
    for (const n of [...ed.childNodes]) {
      if (n.nodeType === 3 && n.nodeValue.trim()) {
        const s = getSelection();
        const enEste = s.anchorNode === n ? s.anchorOffset : -1;
        const p = document.createElement('p');
        ed.insertBefore(p, n); p.appendChild(n);
        if (enEste >= 0) { const r = document.createRange(); r.setStart(n, enEste); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
      }
    }
  }

  function cursorNodo() { const s = getSelection(); return s.rangeCount ? s.anchorNode : null; }

  /** Bloque al que pertenece un nodo (hijo directo del editor, o el <li> / <td>). */
  function bloqueDe(nodo, incluirLi) {
    let n = nodo;
    while (n && n !== ed) {
      if (incluirLi && n.nodeType === 1 && (n.tagName === 'LI' || n.tagName === 'TD')) return n;
      if (n.parentNode === ed) return n;
      n = n.parentNode;
    }
    return null;
  }

  function autoformato(dato) {
    const s = getSelection();
    const nodo = s.anchorNode;
    if (!nodo || nodo.nodeType !== 3) return;
    const antes = nodo.nodeValue.slice(0, s.anchorOffset);
    // Exponentes: x^2 → x²  (se escribe arriba)
    if (/[ \u00a0+\-*/=)]/.test(dato)) {
      const m = antes.match(/\^(\(?-?[0-9a-zA-Z.]+\)?)([ \u00a0+\-*/=)])$/);
      if (m) {
        const ini = antes.length - m[0].length;
        const resto = nodo.nodeValue.slice(s.anchorOffset);
        nodo.nodeValue = antes.slice(0, ini);
        const sup = document.createElement('sup'); sup.textContent = m[1].replace(/^\((.*)\)$/, '$1');
        const despues = document.createTextNode(m[2] + resto);
        nodo.parentNode.insertBefore(sup, nodo.nextSibling);
        sup.parentNode.insertBefore(despues, sup.nextSibling);
        const r = document.createRange(); r.setStart(despues, 1); r.collapse(true); s.removeAllRanges(); s.addRange(r);
        return;
      }
    }
    // [[Nombre de nota]] → enlace a esa nota
    if (dato === ']') {
      const m = antes.match(/\[\[([^\[\]]{1,80})\]\]$/);
      if (m) {
        const r = document.createRange();
        r.setStart(nodo, antes.length - m[0].length); r.setEnd(nodo, antes.length);
        s.removeAllRanges(); s.addRange(r);
        const destino = buscarOCrearNota(m[1].trim());
        insertarEnlace(destino);
        return;
      }
    }
    // Al inicio del renglón: "- " lista, "1. " numerada, "[] " casillas
    if (dato === ' ') {
      const b = bloqueDe(nodo, false);
      if (!b || b.tagName === 'UL' || b.tagName === 'OL') return;
      const t = b.textContent.replace(/ /g, ' ');
      let tipo = null;
      if (/^[-*•] $/.test(t)) tipo = 'ul'; else if (/^1[.)] $/.test(t)) tipo = 'ol'; else if (/^\[ ?\] $/.test(t)) tipo = 'check';
      if (!tipo) return;
      convertirEnLista(b, tipo, false);
    }
  }

  /** Cambia un renglón por una lista (viñetas, números o casillas) y deja el cursor adentro. */
  function convertirEnLista(b, tipo, conservar) {
    const lista = document.createElement(tipo === 'ol' ? 'ol' : 'ul');
    if (tipo === 'check') lista.className = 'check';
    const li = document.createElement('li');
    if (conservar && b.textContent.trim()) { while (b.firstChild) li.appendChild(b.firstChild); }
    else li.innerHTML = '<br>';
    lista.appendChild(li);
    // Se une con una lista igual que esté justo arriba
    const ant = lista.tagName === 'UL' ? b.previousElementSibling : null;
    if (ant && ant.tagName === lista.tagName && ant.className === lista.className) { ant.appendChild(li); b.remove(); }
    else b.replaceWith(lista);
    ponerCursor(li, true);
    marcarCambio();
  }

  function alPegar(e) {
    const t = (e.clipboardData || {}).getData ? e.clipboardData.getData('text/plain') : '';
    if (/^https?:\/\/\S+$/.test(t.trim())) {
      e.preventDefault();
      const u = t.trim();
      document.execCommand('insertHTML', false, '<a href="' + esc(u) + '">' + esc(u) + '</a>&nbsp;');
      marcarCambio();
      return;
    }
    if (e.clipboardData && e.clipboardData.types.includes('text/html')) {
      // Pega con formato simple (sin estilos raros de otras apps)
      e.preventDefault();
      const tmp = document.createElement('div');
      tmp.innerHTML = e.clipboardData.getData('text/html');
      tmp.querySelectorAll('script,style,meta,link,iframe').forEach(x => x.remove());
      tmp.querySelectorAll('*').forEach(x => { x.removeAttribute('style'); x.removeAttribute('class'); x.removeAttribute('id'); });
      document.execCommand('insertHTML', false, tmp.innerHTML);
    }
  }

  // ================= Tocar dentro de la nota =================
  function alTocar(e) {
    const t = e.target;
    // Letra escrita a mano (o letra bonita con el cuadro abierto): menú para cambiarla
    const letra = t.closest && t.closest('.mano, .bonita');
    if (letra && Date.now() - (S.movido || 0) > 400 && (letra.classList.contains('mano') || L.abierto || S.desde)) {
      e.preventDefault(); tocarLetra(letra); return;
    }
    // Casillas de verificación (zona izquierda del renglón)
    const li = t.closest && t.closest('ul.check > li');
    if (li && e.clientX - li.getBoundingClientRect().left < 40) {
      e.preventDefault();
      alternarCasilla(li);
      return;
    }
    if (t.classList.contains('resultado') && t.classList.contains('grafico')) {
      const b = bloqueDe(t, false);
      const f = Mate.crearGrafica(t.dataset.expr);
      b.parentNode.insertBefore(f, b.nextSibling);
      Mate.procesar(ed, true); marcarCambio();
      return;
    }
    const enlace = t.closest && t.closest('a');
    if (enlace) {
      e.preventDefault();
      if (enlace.classList.contains('enlace-nota')) {
        const destino = D.notas.get(enlace.dataset.nota);
        if (App.modoBloqueo) avisar('Desbloquea el teléfono para abrir otras notas');
        else if (destino && !destino.borrada) App.abrirNota(destino);
        else avisar('Esa nota ya no existe');
      } else N.abrirUrl(enlace.href);
      return;
    }
    const g = t.closest && t.closest('figure.grafica');
    if (g) {
      const acc = t.dataset.g;
      if (acc === 'quitar') { g.remove(); marcarCambio(); }
      else if (acc === 'mas' || acc === 'menos') {
        const k = acc === 'mas' ? .5 : 2;
        const x0 = +g.dataset.xmin, x1 = +g.dataset.xmax, c = (x0 + x1) / 2, m = (x1 - x0) / 2 * k;
        g.dataset.xmin = c - m; g.dataset.xmax = c + m;
        Mate.procesar(ed, true); marcarCambio();
      }
      return;
    }
    if (t.closest && t.closest('audio,video')) return;
    const fig = t.closest && t.closest('figure');
    if (fig) menuFigura(fig, t.closest('.pag'));
  }

  function alternarCasilla(li) {
    N.vibrar();
    li.classList.toggle('hecho');
    const ul = li.parentNode;
    if (D.ajustes.marcadosAlFinal) {
      if (li.classList.contains('hecho')) ul.appendChild(li);
      else { const primero = ul.querySelector(':scope > li.hecho'); if (primero && primero !== li) ul.insertBefore(li, primero); }
    }
    marcarCambio();
  }

  function marcarListaCheck() {
    const n = cursorNodo();
    let ul = n && (n.nodeType === 1 ? n : n.parentNode).closest('ul');
    if (ul && ed.contains(ul)) ul.classList.add('check');
  }

  // ================= Secciones plegables =================
  function nivel(el) { const m = /^H([1-3])$/.exec(el.tagName); return m ? +m[1] : 0; }

  function aplicarPliegues() {
    let hasta = null;
    for (const el of ed.children) {
      const lv = nivel(el);
      if (hasta !== null) {
        if (lv && lv <= hasta) hasta = null;
        else { el.classList.add('escondido'); continue; }
      }
      el.classList.remove('escondido');
      if (lv && el.classList.contains('plegado')) hasta = lv;
    }
  }

  function tocarMargen(e) {
    for (const h of ed.querySelectorAll(':scope > h1, :scope > h2, :scope > h3')) {
      const r = h.getBoundingClientRect();
      if (e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4) { plegar(h); return; }
    }
  }
  function plegar(h, valor) {
    h.classList.toggle('plegado', valor);
    aplicarPliegues(); marcarCambio();
  }

  // ================= Etiquetas #  =================
  /** Pone color a las #etiquetas escritas. Devuelve true si cambió algo. */
  function estilizarEtiquetas() {
    let cambio = false;
    const caminante = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentNode.closest('.etiqueta,a,figure,.resultado,pre,code') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const nodos = []; while (caminante.nextNode()) nodos.push(caminante.currentNode);
    const re = /(^|[\s(])#([\p{L}\p{N}_-]{1,40})/u;
    for (let n of nodos) {
      let m;
      while (n && (m = re.exec(n.nodeValue)) && !/^\d+$/.test(m[2])) {
        const ini = m.index + m[1].length;
        const resto = n.splitText(ini);
        const despues = resto.splitText(m[2].length + 1);
        const sp = document.createElement('span'); sp.className = 'etiqueta';
        resto.parentNode.replaceChild(sp, resto); sp.appendChild(resto);
        n = despues; cambio = true;
      }
    }
    return cambio;
  }
  function pintarEtiquetas() {
    const c = document.getElementById('nota-etiquetas');
    c.innerHTML = (nota && nota.etiquetas || []).map(e => '<span>#' + esc(e) + '</span>').join('');
  }

  // ================= Insertar cosas =================
  function restaurarRango() {
    ed.focus();
    const s = getSelection();
    if (rango && ed.contains(rango.startContainer)) { s.removeAllRanges(); s.addRange(rango); }
    else ponerCursor(ed, true);
  }

  function ponerCursor(el, alFinal) {
    const r = document.createRange();
    r.selectNodeContents(el); r.collapse(!alFinal);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /** Inserta un bloque (figura, tabla…) debajo del renglón actual y deja un renglón vacío para seguir escribiendo. */
  function insertarBloque(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    refrescarRutas(tmp);
    let ref = rango && ed.contains(rango.startContainer) ? bloqueDe(rango.startContainer, false) : null;
    const nodos = [...tmp.childNodes];
    let ultimo = null;
    for (const n of nodos) {
      if (ref) { ref.parentNode.insertBefore(n, ref.nextSibling); ref = n; }
      else ed.appendChild(n);
      ultimo = n;
    }
    if (ultimo && (!ultimo.nextSibling || ultimo.nextSibling.tagName === 'FIGURE')) {
      const p = document.createElement('p'); p.innerHTML = '<br>';
      ultimo.parentNode.insertBefore(p, ultimo.nextSibling);
      ultimo = p;
    }
    if (ultimo) { ed.focus(); ponerCursor(ultimo, true); rango = getSelection().getRangeAt(0).cloneRange(); }
    marcarCambio();
    Mate.procesar(ed, true);
    setTimeout(() => ultimo && ultimo.scrollIntoView({ block: 'nearest' }), 60);
    return nodos;
  }

  function insertarTexto(t) {
    restaurarRango();
    document.execCommand('insertText', false, t);
    marcarCambio();
  }

  function figuraImagen(a, tipo) {
    return '<figure class="imagen" data-ruta="' + esc(a.ruta) + '" data-tipo="' + (tipo || 'imagen') + '"><img data-ruta="' + esc(a.ruta) + '"></figure>';
  }
  function figuraAdjunto(a) {
    if (a.tipo === 'imagen') return figuraImagen(a);
    if (a.tipo === 'video') return '<figure class="video" data-ruta="' + esc(a.ruta) + '"><video controls preload="metadata" data-ruta="' + esc(a.ruta) + '"></video><figcaption>🎬 ' + esc(a.nombre) + '</figcaption><button class="boton-fig">⋯</button></figure>';
    if (a.tipo === 'audio') return '<figure class="audio" data-ruta="' + esc(a.ruta) + '"><audio controls preload="metadata" data-ruta="' + esc(a.ruta) + '"></audio><figcaption>🎵 ' + esc(a.nombre) + '</figcaption><button class="boton-fig">⋯</button></figure>';
    return '<figure class="archivo" data-ruta="' + esc(a.ruta) + '" data-nombre="' + esc(a.nombre) + '"><span class="ico">' + iconoArchivo(a.nombre) +
      '</span><div><b>' + esc(a.nombre) + '</b><br><small>' + tamano(a.tamano) + ' · toca para abrir</small></div></figure>';
  }
  function iconoArchivo(n) {
    const e = (n.split('.').pop() || '').toLowerCase();
    return { pdf: '📕', doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', csv: '📗', ppt: '📙', pptx: '📙', zip: '🗜️', txt: '📄', apk: '🤖' }[e] || '📎';
  }
  function figuraPaginas(paginas, pdf, tipo) {
    const etiqueta = tipo === 'escaneo' ? '📄 Escaneo' : '📕 PDF';
    return '<figure class="paginas" data-tipo="' + tipo + '" data-pdf="' + esc(pdf || '') + '">' +
      paginas.map(r => '<div class="pag" data-ruta="' + esc(r) + '" data-original="' + esc(r) + '"><img data-ruta="' + esc(r) + '"></div>').join('') +
      '<figcaption>' + etiqueta + ' · ' + paginas.length + (paginas.length === 1 ? ' página' : ' páginas') + ' · toca una página para anotar o firmar</figcaption></figure>';
  }

  /** Lee en segundo plano el texto de fotos/escaneos/dibujos para poder buscarlos. */
  async function indexar(n, ruta, tipo) {
    const r = await pedir('leerImagen', ruta);
    if (!r.ok) return;
    n.textos = n.textos || {};
    n.textos[ruta] = { tipo, texto: (r.texto || '').slice(0, 20000), etiquetas: r.etiquetas || [] };
    n._plano = null;
    if (n === nota) marcarCambio(); else guardarNota(n, { sinFecha: true, sinHistorial: true });
  }

  // ================= Herramientas =================
  function herramienta(h) {
    if (!nota) return;
    switch (h) {
      case 'formato': return menuFormato();
      case 'check': return alternarCheck();
      case 'tabla': {
        const t = insertarBloque(tablaNueva(3, 3)).find(x => x.tagName === 'TABLE');
        if (t) { ponerCursor(t.querySelector('td'), false); rango = getSelection().getRangeAt(0).cloneRange(); revisarTabla(); }
        return;
      }
      case 'adjuntar': return menuAdjuntar();
      case 'dibujo': return nuevoDibujo();
      case 'grabar': return empezarGrabacion();
      case 'dictar': return dictar();
      case 'enlace': return elegirEnlace();
      case 'escritura': return herramientasEscritura();
      case 'etiqueta': return menuEtiquetas();
      case 'lupa': return abrirLupa();
    }
  }

  function menuFormato() {
    const estilos = [['h1', 'Título', 'Aa'], ['h2', 'Encabezado', 'Aa'], ['h3', 'Subtítulo', 'Aa'], ['p', 'Cuerpo', 'Aa'],
      ['blockquote', 'Cita', '❝'], ['pre', 'Código', '{ }']];
    const marcas = [['bold', '<b>N</b>', 'Negrita'], ['italic', '<i>K</i>', 'Cursiva'], ['underline', '<u>S</u>', 'Subrayado'],
      ['strikeThrough', '<s>T</s>', 'Tachado'], ['resaltar', '🖍️', 'Resaltar'], ['superscript', 'x²', 'Exponente'],
      ['insertUnorderedList', '•', 'Viñetas'], ['insertOrderedList', '1.', 'Números'], ['indent', '⇥', 'Sangría'],
      ['outdent', '⇤', 'Quitar sangría'], ['removeFormat', '⌫', 'Sin formato']];
    const h = abrirHoja('<h2>Formato</h2><div class="rejilla" id="f-estilos">' +
      estilos.map(e => '<button data-b="' + e[0] + '"><b style="font-size:' + ({ h1: 1.5, h2: 1.25, h3: 1.05 }[e[0]] || 1) + 'em">' + e[2] + '</b>' + e[1] + '</button>').join('') +
      '</div><div class="rejilla" id="f-marcas">' + marcas.map(m => '<button data-m="' + m[0] + '"><b>' + m[1] + '</b>' + m[2] + '</button>').join('') + '</div>');
    h.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => e.preventDefault()));
    h.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
      restaurarRango();
      document.execCommand('formatBlock', false, '<' + b.dataset.b + '>');
      cerrarHoja(); marcarCambio(); aplicarPliegues();
    });
    h.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      restaurarRango();
      const m = b.dataset.m;
      if (m === 'resaltar') {
        const s = getSelection();
        if (s.isCollapsed) return avisar('Primero selecciona el texto a resaltar');
        document.execCommand('hiliteColor', false, '#FFF1A8');
      } else document.execCommand(m);
      marcarCambio();
      if (/List|dent/.test(m)) cerrarHoja();
    });
  }

  function alternarCheck() {
    restaurarRango();
    const n = cursorNodo();
    const el = n && (n.nodeType === 1 ? n : n.parentNode);
    const lista = el && el.closest('ul,ol');
    if (lista && ed.contains(lista)) {
      if (lista.classList.contains('check')) {
        // Quitar casillas: cada elemento vuelve a ser un renglón normal
        const ps = [...lista.children].map(li => { const p = document.createElement('p'); while (li.firstChild) p.appendChild(li.firstChild); if (!p.firstChild) p.innerHTML = '<br>'; return p; });
        lista.replaceWith(...ps);
        if (ps[0]) ponerCursor(ps[0], true);
      } else if (lista.tagName === 'UL') lista.classList.add('check');
      else { const u = document.createElement('ul'); u.className = 'check'; while (lista.firstChild) u.appendChild(lista.firstChild); lista.replaceWith(u); }
      marcarCambio();
      return;
    }
    let b = bloqueDe(n, false);
    if (!b || b === ed) { b = document.createElement('p'); b.innerHTML = '<br>'; ed.appendChild(b); }
    convertirEnLista(b, 'check', true);
  }

  // ----- Tablas -----
  function tablaNueva(f, c) {
    let h = '<table>';
    for (let i = 0; i < f; i++) h += '<tr>' + '<td><br></td>'.repeat(c) + '</tr>';
    return h + '</table>';
  }
  function celdaActual() {
    const n = cursorNodo();
    return n && ed.contains(n) ? (n.nodeType === 1 ? n : n.parentNode).closest('td,th') : null;
  }
  function revisarTabla() { document.getElementById('tabla-barra').classList.toggle('oculto', !celdaActual()); }
  function ocultarTabla() { document.getElementById('tabla-barra').classList.add('oculto'); }
  function accionTabla(a) {
    const td = celdaActual();
    if (!td) return;
    const tr = td.parentNode, tabla = td.closest('table'), col = [...tr.children].indexOf(td);
    if (a === 'fila') { const n = tr.cloneNode(true); n.querySelectorAll('td,th').forEach(c => c.innerHTML = '<br>'); tr.after(n); ponerCursor(n.children[col] || n.firstChild, false); }
    else if (a === 'col') { tabla.querySelectorAll('tr').forEach(f => { const c = document.createElement('td'); c.innerHTML = '<br>'; const ref = f.children[col]; ref ? ref.after(c) : f.appendChild(c); }); }
    else if (a === '-fila') { if (tabla.rows.length > 1) tr.remove(); }
    else if (a === '-col') { if (tr.children.length > 1) tabla.querySelectorAll('tr').forEach(f => f.children[col] && f.children[col].remove()); }
    else if (a === 'borrar') { tabla.remove(); ocultarTabla(); }
    marcarCambio();
  }

  // ----- Adjuntar -----
  function menuAdjuntar() {
    hoja('Agregar a la nota', [
      { ico: '📷', t: 'Tomar foto', f: async () => { const a = await pedir('tomarFoto', nota.id); if (a.ok) { insertarBloque(figuraImagen(a)); indexar(nota, a.ruta, 'imagen'); } } },
      { ico: '🖼️', t: 'Fotos y videos', f: adjuntarMedios },
      { ico: '📄', t: 'Escanear documento', sub: 'Detecta bordes, recorta y endereza', f: escanear },
      { ico: '📕', t: 'PDF (para ver, anotar y firmar)', f: adjuntarPdf },
      { ico: '📁', t: 'Archivo', sub: 'Word, Excel, cualquier archivo', f: adjuntarArchivo },
      { ico: '📍', t: 'Ubicación actual', f: adjuntarUbicacion },
      { ico: '➗', t: 'Gráfica', sub: 'Escribe por ejemplo: y = x² − 3', f: () => insertarBloque('<p>y = x<sup>2</sup> − 3</p>' + Mate.crearGrafica('x^(2) − 3').outerHTML) }
    ]);
  }

  async function adjuntarMedios() {
    const r = await pedir('elegirMedios', nota.id);
    if (!r.ok) return;
    insertarBloque(r.archivos.map(figuraAdjunto).join(''));
    const n = nota;
    r.archivos.filter(a => a.tipo === 'imagen').forEach(a => indexar(n, a.ruta, 'imagen'));
  }
  async function adjuntarArchivo() {
    const r = await pedir('elegirArchivos', nota.id, 'todo');
    if (!r.ok) return;
    for (const a of r.archivos) {
      if (a.tipo === 'pdf' && await confirmar('¿Mostrar las páginas de "' + a.nombre + '" dentro de la nota para poder anotarlas?', 'Sí, mostrar')) await mostrarPdf(a);
      else insertarBloque(figuraAdjunto(a));
    }
  }
  async function adjuntarPdf() {
    const r = await pedir('elegirArchivos', nota.id, 'pdf');
    if (r.ok) for (const a of r.archivos) await mostrarPdf(a);
  }
  async function mostrarPdf(a) {
    avisar('Abriendo PDF…');
    const p = await pedir('paginasPdf', a.ruta, nota.id);
    if (!p.ok) { avisar(p.error || 'No se pudo abrir'); insertarBloque(figuraAdjunto(a)); return; }
    insertarBloque(figuraPaginas(p.paginas, a.ruta, 'pdf'));
    const n = nota;
    p.paginas.slice(0, 15).forEach(r => indexar(n, r, 'pdf'));
  }
  async function escanear() {
    const r = await pedir('escanear', nota.id);
    if (!r.ok) { if (r.error) avisar(r.error); return; }
    insertarBloque(figuraPaginas(r.paginas, r.pdf, 'escaneo'));
    const n = nota;
    r.paginas.forEach(p => indexar(n, p, 'escaneo'));
  }
  async function adjuntarUbicacion() {
    avisar('Buscando tu ubicación…');
    const r = await pedir('ubicacion');
    if (!r.ok) return avisar(r.error || 'No se pudo obtener la ubicación');
    insertarBloque(figuraMapa(r.lat, r.lon, r.direccion || ''));
  }
  function figuraMapa(lat, lon, dir) {
    const z = 16, n = Math.pow(2, z);
    const xt = (lon + 180) / 360 * n;
    const yt = (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n;
    const tx = Math.floor(xt), ty = Math.floor(yt);
    const px = ((xt - tx) * 100).toFixed(1), py = ((yt - ty) * 100).toFixed(1);
    return '<figure class="mapa" data-lat="' + lat + '" data-lon="' + lon + '"><div style="position:relative">' +
      '<img src="https://tile.openstreetmap.org/' + z + '/' + tx + '/' + ty + '.png" alt="Mapa">' +
      '<span style="position:absolute;left:' + px + '%;top:' + py + '%;transform:translate(-50%,-100%);font-size:30px">📍</span></div>' +
      '<figcaption>📍 ' + esc(dir || (lat.toFixed(5) + ', ' + lon.toFixed(5))) + ' · toca para abrir en Mapas · © OpenStreetMap</figcaption></figure>';
  }

  // ----- Dibujo -----
  async function nuevoDibujo() {
    const r = await Dibujo.abrir({ titulo: 'Dibujo' });
    if (!r || r.vacio) return;
    const n = nota, base = 'adjuntos/' + n.id + '/dibujo_' + Date.now();
    N.guardarImagen(base + '.jpg', r.png);
    escribirJSON(base + '.json', { trazos: r.trazos, ancho: r.ancho, alto: r.alto });
    insertarBloque('<figure class="dibujo" data-trazos="' + base + '.json"><img data-ruta="' + base + '.jpg"></figure>');
    indexar(n, base + '.jpg', 'dibujo');
  }

  async function editarDibujo(fig) {
    const datos = leerJSON(fig.dataset.trazos, {});
    const r = await Dibujo.abrir({ titulo: 'Dibujo', trazos: datos.trazos, ancho: datos.ancho, alto: datos.alto });
    if (!r) return;
    const n = nota, base = 'adjuntos/' + n.id + '/dibujo_' + Date.now();
    const img = fig.querySelector('img');
    const viejo = img.dataset.ruta;
    N.guardarImagen(base + '.jpg', r.png);
    escribirJSON(base + '.json', { trazos: r.trazos, ancho: r.ancho, alto: r.alto });
    N.borrar(viejo); N.borrar(fig.dataset.trazos);
    if (n.textos) delete n.textos[viejo];
    fig.dataset.trazos = base + '.json';
    img.dataset.ruta = base + '.jpg'; img.src = urlArchivo(base + '.jpg');
    marcarCambio();
    indexar(n, base + '.jpg', 'dibujo');
  }

  // ----- Letra a mano → letra de imprenta -----
  function mediana(l) { const o = l.slice().sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : 0; }

  /** Agrupa los trazos en renglones (en el orden en que se escribieron) y los renglones en párrafos. */
  function agruparRenglones(trazos) {
    const cajas = trazos.map(t => {
      const pts = t.h === 'regla' ? [t.p[0], t.p[t.p.length - 1]] : t.p;
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      return { pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    const alto = Math.max(30, mediana(cajas.map(c => c.y1 - c.y0)));
    const renglones = [];
    let r = null;
    for (const c of cajas) {
      const cy = (c.y0 + c.y1) / 2;
      const nuevo = !r || (cy - r.base > alto * 0.9 && c.x0 < r.x1 - alto * 0.6) || r.base - cy > alto * 1.6;
      if (nuevo) { r = { trazos: [], centros: [], x1: 0 }; renglones.push(r); }
      r.trazos.push(c.pts); r.centros.push(cy); r.x1 = Math.max(r.x1, c.x1);
      r.base = mediana(r.centros);
    }
    renglones.sort((a, b) => a.base - b.base);
    const saltos = renglones.slice(1).map((x, i) => x.base - renglones[i].base);
    const limite = saltos.length >= 3 ? Math.max(mediana(saltos) * 1.6, alto * 2) : alto * 2.5;
    renglones.forEach((x, i) => x.parrafoNuevo = i > 0 && saltos[i - 1] > limite);
    return renglones;
  }

  async function aImprenta(fig) {
    const n = nota;
    const datos = leerJSON(fig.dataset.trazos, {});
    const trazos = (datos.trazos || []).filter(t => t.p && t.p.length && t.h !== 'img' && t.h !== 'resaltador');
    if (!trazos.length) return avisar('El dibujo no tiene letra escrita');
    const renglones = agruparRenglones(trazos);
    abrirHoja('<h2>🔤 Leyendo tu letra…</h2><p class="texto" id="tinta-estado">Un momento.</p>');
    const r = await pedir('reconocerEscritura', JSON.stringify(renglones.map(x => x.trazos)), '', 0, 0);
    cerrarHoja();
    if (!r.ok) return avisar(r.error || 'No se pudo leer la letra');
    // Une los renglones en párrafos (un renglón vacío entre párrafos)
    const parrafos = [];
    renglones.forEach((x, i) => {
      const t = (r.lineas[i] || '').trim();
      if (!t) return;
      if (!parrafos.length || x.parrafoNuevo) parrafos.push(t);
      else parrafos[parrafos.length - 1] += ' ' + t;
    });
    if (!parrafos.length) return avisar('No se reconoció texto');
    const texto = parrafos.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('\n\n');
    // También mejora la búsqueda de este dibujo
    const img = fig.querySelector('img');
    if (img && n) { n.textos = n.textos || {}; n.textos[img.dataset.ruta] = { tipo: 'dibujo', texto }; }
    const html = texto.split('\n\n').map(p => '<p>' + esc(p) + '</p>').join('');
    const h = abrirHoja('<h2>Letra de imprenta</h2><div class="campos"><textarea id="tinta-texto" rows="7"></textarea></div>' +
      '<p class="texto" style="font-size:.8em;color:#6B6F78">Puedes corregir lo que haga falta antes de ponerlo.</p>' +
      '<div class="botones"><button class="boton" id="ti-copiar">Copiar</button><button class="boton" id="ti-debajo">Poner debajo</button></div>' +
      '<div class="botones" style="padding-top:0"><button class="boton primario" id="ti-cambiar">Cambiar el dibujo por el texto</button></div>');
    const ta = h.querySelector('#tinta-texto'); ta.value = texto;
    const htmlFinal = () => ta.value.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('');
    const ponerDebajo = () => { rango = document.createRange(); rango.setStart(fig, 0); rango.collapse(true); insertarBloque(htmlFinal()); };
    h.querySelector('#ti-copiar').onclick = () => { Escritura.copiar(ta.value); cerrarHoja(); };
    h.querySelector('#ti-debajo').onclick = () => { cerrarHoja(); ponerDebajo(); };
    h.querySelector('#ti-cambiar').onclick = async () => {
      cerrarHoja();
      ponerDebajo();
      fig.remove();
      marcarCambio();
      avisar('Listo. Si quieres el dibujo de vuelta: ⋯ → Historial de cambios');
    };
    marcarCambio();
    return html;
  }

  /** Anotar o firmar una foto o una página (escaneo/PDF). Se guarda una copia; la original no se toca. */
  async function anotar(el, tipo) {
    const original = el.dataset.original || el.dataset.ruta;
    const datos = el.dataset.trazos ? leerJSON(el.dataset.trazos, {}) : {};
    const r = await Dibujo.abrir({ titulo: 'Anotar', fondo: urlArchivo(original), trazos: datos.trazos, ancho: datos.ancho, alto: datos.alto });
    if (!r) return;
    const n = nota, base = 'adjuntos/' + n.id + '/anotado_' + Date.now();
    const img = el.querySelector('img');
    const anterior = img.dataset.ruta;
    N.guardarImagen(base + '.jpg', r.png);
    escribirJSON(base + '.json', { trazos: r.trazos, ancho: r.ancho, alto: r.alto });
    if (anterior !== original) N.borrar(anterior);
    if (el.dataset.trazos) N.borrar(el.dataset.trazos);
    el.dataset.original = original;
    el.dataset.trazos = base + '.json';
    el.dataset.ruta = base + '.jpg';
    img.dataset.ruta = base + '.jpg'; img.src = urlArchivo(base + '.jpg');
    marcarCambio();
    indexar(n, base + '.jpg', tipo || 'imagen');
  }

  // ----- Menú de cada figura -----
  function menuFigura(fig, pag) {
    const ops = [];
    const quitar = { ico: '🗑️', t: 'Quitar de la nota', peligro: true, f: () => { fig.remove(); marcarCambio(); } };
    const ruta = fig.dataset.ruta;
    if (fig.classList.contains('imagen')) {
      ops.push({ ico: '🔍', t: 'Ver en grande', f: () => verImagen(fig.querySelector('img').dataset.ruta, nota.textos && nota.textos[fig.querySelector('img').dataset.ruta]) });
      ops.push({ ico: '✍️', t: 'Anotar o firmar', f: () => anotar(fig, 'imagen') });
      ops.push({ ico: '🔤', t: 'Copiar el texto de la foto', f: () => copiarTextoImagen(fig.querySelector('img').dataset.ruta) });
      ops.push({ ico: '📤', t: 'Compartir', f: () => N.compartirArchivo(fig.querySelector('img').dataset.ruta) });
    } else if (fig.classList.contains('dibujo')) {
      ops.push({ ico: '🔤', t: 'Convertir a letra de imprenta', f: () => aImprenta(fig) });
      ops.push({ ico: '✍️', t: 'Editar dibujo', f: () => editarDibujo(fig) });
      ops.push({ ico: '📤', t: 'Compartir imagen', f: () => N.compartirArchivo(fig.querySelector('img').dataset.ruta) });
    } else if (fig.classList.contains('paginas')) {
      if (pag) {
        ops.push({ ico: '🔍', t: 'Ver página en grande', f: () => verImagen(pag.dataset.ruta, nota.textos && nota.textos[pag.dataset.ruta]) });
        ops.push({ ico: '✍️', t: 'Anotar o firmar esta página', f: () => anotar(pag, fig.dataset.tipo) });
        ops.push({ ico: '🔤', t: 'Copiar el texto de la página', f: () => copiarTextoImagen(pag.dataset.ruta) });
      }
      ops.push({ ico: '📕', t: 'Guardar como PDF (con anotaciones)', f: () => exportarPdf(fig) });
      if (fig.dataset.pdf) ops.push({ ico: '📂', t: 'Abrir el PDF original', f: () => N.abrirArchivo(fig.dataset.pdf) });
      if (fig.dataset.pdf) ops.push({ ico: '📤', t: 'Compartir PDF original', f: () => N.compartirArchivo(fig.dataset.pdf) });
    } else if (fig.classList.contains('audio')) {
      const trans = [...fig.querySelectorAll('.trans span')].map(s => s.lastChild.nodeValue).join(' ');
      if (trans) {
        ops.push({ ico: '📝', t: 'Resumen del audio', f: () => resumirAudio(trans) });
        ops.push({ ico: '📋', t: 'Copiar transcripción', f: () => Escritura.copiar(trans) });
      }
      ops.push({ ico: '📤', t: 'Compartir audio', f: () => N.compartirArchivo(ruta) });
    } else if (fig.classList.contains('video')) {
      ops.push({ ico: '📤', t: 'Compartir video', f: () => N.compartirArchivo(ruta) });
      ops.push({ ico: '📂', t: 'Abrir con otra app', f: () => N.abrirArchivo(ruta) });
    } else if (fig.classList.contains('archivo')) {
      ops.push({ ico: '📂', t: 'Abrir', f: () => N.abrirArchivo(ruta) });
      ops.push({ ico: '📤', t: 'Compartir', f: () => N.compartirArchivo(ruta) });
    } else if (fig.classList.contains('mapa')) {
      ops.push({ ico: '🗺️', t: 'Abrir en Mapas', f: () => N.abrirMapa(+fig.dataset.lat, +fig.dataset.lon, 'Ubicación de la nota') });
    }
    ops.push(quitar);
    hoja(null, ops);
  }

  function resumirAudio(texto) {
    if (D.ajustes.geminiClave) {
      Escritura.menu({ texto, haySeleccion: true, insertar: html => insertarBloque(html), reemplazar: null, nodosTexto: () => [], listo: () => {} });
    } else Escritura.mostrar('Resumen del audio', Escritura.resumenLocal(texto).join(' '), { insertar: html => insertarBloque(html) });
  }

  async function copiarTextoImagen(ruta) {
    let t = nota.textos && nota.textos[ruta];
    if (!t) { avisar('Leyendo…'); const r = await pedir('leerImagen', ruta); t = r.ok ? { texto: r.texto } : null; }
    if (!t || !t.texto) return avisar('No se encontró texto');
    Escritura.mostrar('Texto encontrado', t.texto, { insertar: html => insertarBloque(html) });
  }

  async function exportarPdf(fig) {
    const imgs = [...fig.querySelectorAll('.pag')].map(p => p.dataset.ruta);
    avisar('Armando PDF…');
    const r = await pedir('crearPdf', JSON.stringify(imgs), nota.id, (nota.titulo || 'documento') + ' anotado');
    if (!r.ok) return avisar(r.error || 'No se pudo');
    hoja('PDF listo', [
      { ico: '📤', t: 'Compartir', f: () => N.compartirArchivo(r.ruta) },
      { ico: '📂', t: 'Abrir', f: () => N.abrirArchivo(r.ruta) },
      { ico: '📎', t: 'Agregar a la nota como archivo', f: () => insertarBloque(figuraAdjunto({ ruta: r.ruta, nombre: r.ruta.split('/').pop(), tipo: 'archivo' })) }
    ]);
  }

  function verImagen(ruta, textos) {
    const v = document.getElementById('visor');
    v.innerHTML = '<div class="v-barra"><button id="v-cerrar">✕ Cerrar</button><span style="flex:1"></span><button id="v-comp">📤</button></div>' +
      '<div class="v-img"><img src="' + urlArchivo(ruta) + '"></div>' + (textos && textos.texto ? '<div class="v-texto"></div>' : '');
    if (textos && textos.texto) v.querySelector('.v-texto').textContent = '🔤 Texto reconocido:\n' + textos.texto;
    v.classList.remove('oculto');
    v.querySelector('#v-cerrar').onclick = () => v.classList.add('oculto');
    v.querySelector('#v-comp').onclick = () => N.compartirArchivo(ruta);
  }

  // ----- Audio con transcripción -----
  async function empezarGrabacion() {
    if (grabacion) return avisar('Ya se está grabando');
    if (!N.modeloVozListo()) {
      const op = await elegir('Transcripción sin internet', 'Para escribir lo que se dice mientras grabas, se descarga una sola vez el modelo de voz en español (unos 40 MB, mejor con WiFi).',
        [['descargar', '⬇️ Descargar modelo'], ['solo', '🎙️ Grabar sin transcripción']]);
      if (op === 'descargar') return descargarModelo();
      if (op !== 'solo') return;
    }
    const r = await pedir('grabar', nota.id);
    if (!r.ok) return avisar(r.error || 'No se pudo grabar');
    grabacion = { notaId: nota.id, ruta: r.ruta };
    document.getElementById('grab-texto').innerHTML = N.modeloVozListo() ? '<em>Escuchando…</em>' : '<em>Grabando (sin transcripción)</em>';
    document.getElementById('grabando').classList.remove('oculto');
  }

  function descargarModelo() {
    const h = abrirHoja('<h2>Modelo de voz</h2><p class="texto" id="m-estado">Descargando…</p><div class="barra-progreso"><i id="m-barra"></i></div>' +
      '<div class="botones"><button class="boton" onclick="cerrarHoja()">Seguir en segundo plano</button></div>');
    N.descargarModeloVoz();
  }

  function finGrabacion(j) {
    document.getElementById('grabando').classList.add('oculto');
    const g = grabacion; grabacion = null;
    if (!g || !j) return;
    const frases = j.frases || [];
    const html = '<figure class="audio" data-ruta="' + esc(g.ruta) + '" data-trans="' + esc(g.ruta.replace(/\.m4a$/, '.json')) + '">' +
      '<audio controls preload="metadata" data-ruta="' + esc(g.ruta) + '"></audio>' +
      (frases.length ? '<div class="trans">' + frases.map(f => '<span><i>' + reloj(f.t) + '</i> ' + esc(f.texto) + '</span>').join('') + '</div>' : '') +
      '<figcaption>🎙️ Grabación · ' + reloj(j.duracion || 0) + (frases.length ? ' · con transcripción' : '') + '</figcaption><button class="boton-fig">⋯</button></figure>';
    const n = D.notas.get(g.notaId);
    if (!n) return;
    const texto = frases.map(f => f.texto).join(' ');
    if (texto) { n.textos = n.textos || {}; n.textos[g.ruta] = { tipo: 'audio', texto }; }
    if (nota && nota.id === g.notaId) insertarBloque(html);
    else { n.html += html; guardarNota(n); avisar('🎙️ Grabación guardada en "' + n.titulo + '"'); }
  }

  async function dictar() {
    const r = await pedir('dictar');
    if (r.ok && r.texto) insertarTexto(r.texto + ' ');
  }

  // ----- Enlaces entre notas -----
  function buscarOCrearNota(titulo) {
    const t = normalizar(titulo);
    const existe = notasVivas().find(n => normalizar(n.titulo) === t);
    if (existe) return existe;
    const n = nuevaNota(nota.carpeta, '<h1>' + esc(titulo) + '</h1><p><br></p>');
    guardarNota(n);
    return n;
  }
  function insertarEnlace(destino) {
    document.execCommand('insertHTML', false, '<a class="enlace-nota" href="#" data-nota="' + destino.id + '">' + esc(destino.titulo) + '</a>&nbsp;');
    marcarCambio();
  }
  function elegirEnlace() {
    const h = abrirHoja('<h2>Enlazar con otra nota</h2><div class="campos"><input type="text" id="en-buscar" placeholder="Buscar nota o escribir un título nuevo"></div><div id="en-lista" style="margin-top:8px"></div>');
    const inp = h.querySelector('#en-buscar'), lista = h.querySelector('#en-lista');
    const pintar = () => {
      const q = inp.value.trim();
      const cand = (q ? buscarNotas(q, notasVivas()).map(r => r.nota) : notasVivas().sort((a, b) => b.modificada - a.modificada))
        .filter(n => n !== nota && !n.bloqueada).slice(0, 25);
      lista.innerHTML = '';
      if (q && !cand.some(n => normalizar(n.titulo) === normalizar(q))) cand.unshift({ nuevo: true, titulo: q });
      for (const n of cand) {
        const b = document.createElement('button'); b.className = 'op';
        b.innerHTML = '<span class="ico">' + (n.nuevo ? '➕' : '📝') + '</span><span>' + esc(n.nuevo ? 'Crear nota "' + n.titulo + '"' : n.titulo) + '</span>';
        b.onclick = () => { cerrarHoja(); restaurarRango(); insertarEnlace(n.nuevo ? buscarOCrearNota(n.titulo) : n); };
        lista.appendChild(b);
      }
    };
    inp.oninput = pintar; pintar();
  }

  // ----- Herramientas de escritura -----
  function nodosTexto(soloSeleccion) {
    const s = getSelection();
    const r = soloSeleccion && s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
    const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentNode.closest('figure,.resultado') || !n.nodeValue.trim() || (r && !r.intersectsNode(n)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const l = []; while (w.nextNode()) l.push(w.currentNode); return l;
  }
  function herramientasEscritura() {
    restaurarRango();
    const s = getSelection();
    const sel = s.rangeCount && !s.isCollapsed && ed.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
    const texto = sel ? sel.toString() : textoPlano(htmlActual());
    Escritura.menu({
      texto, haySeleccion: !!sel,
      nodosTexto: () => nodosTexto(!!sel),
      listo: () => { marcarCambio(); Mate.procesar(ed, true); },
      insertar: (html, esHtml) => {
        if (sel) { const b = bloqueDe(sel.endContainer, false); rango = document.createRange(); rango.selectNodeContents(b || ed); rango.collapse(false); }
        else { rango = document.createRange(); rango.selectNodeContents(ed); rango.collapse(false); }
        insertarBloque(html);
      },
      reemplazar: (html) => {
        if (sel) {
          ed.focus(); const ss = getSelection(); ss.removeAllRanges(); ss.addRange(sel);
          document.execCommand('insertHTML', false, html);
        } else {
          const primero = ed.querySelector(':scope > h1');
          const titulo = primero ? primero.outerHTML : '';
          const figs = [...ed.querySelectorAll(':scope > figure')].map(f => f.outerHTML).join('');
          ed.innerHTML = titulo + html + figs;
          refrescarRutas(ed);
        }
        marcarCambio(); Mate.procesar(ed, true);
      }
    });
  }

  // ================= Cuadro de escritura grande (letra por letra) =================
  // "Mi letra": lo que escribes se achica y queda en el renglón con tu propia letra (dibujo SVG dentro de la nota).
  // "Letra bonita": se reconoce cada letra y se escribe con letra manuscrita de la app (se puede buscar y copiar).
  const L = { abierto: false, trazos: [], actual: null, timer: null, ultimo: null, cv: null, g: null };

  function abrirLupa() {
    if (L.abierto) return cerrarLupa();
    L.abierto = true;
    const panel = document.getElementById('lupa');
    panel.classList.remove('oculto');
    document.querySelector('[data-h=lupa]').classList.add('sel');
    ed.setAttribute('inputmode', 'none');
    document.activeElement && document.activeElement.blur();
    if (!rango || !ed.contains(rango.startContainer)) { rango = document.createRange(); rango.selectNodeContents(ed); rango.collapse(false); }
    L.cv = document.getElementById('lupa-lienzo');
    const dpr = window.devicePixelRatio || 1;
    L.cv.width = L.cv.clientWidth * dpr; L.cv.height = L.cv.clientHeight * dpr;
    L.g = L.cv.getContext('2d'); L.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    pintarModoLupa();
    dibujarLupa();
  }

  function cerrarLupa() {
    if (L.trazos.length) confirmarLupa();
    L.abierto = false;
    document.getElementById('lupa').classList.add('oculto');
    const b = document.querySelector('[data-h=lupa]'); if (b) b.classList.remove('sel');
    ed.removeAttribute('inputmode');
  }

  function pintarModoLupa() {
    const b = document.querySelector('#lupa [data-l=modo]');
    b.textContent = D.ajustes.modoLupa === 'bonita' ? '✒️ Letra bonita' : '✍️ Mi letra';
  }

  function dibujarLupa() {
    const g = L.g, w = L.cv.clientWidth, h = L.cv.clientHeight;
    g.clearRect(0, 0, w, h);
    // renglón guía: línea de abajo (base) y línea punteada a media altura
    g.strokeStyle = 'rgba(150,115,60,.45)'; g.lineWidth = 2; g.setLineDash([]);
    g.beginPath(); g.moveTo(10, h * .72); g.lineTo(w - 10, h * .72); g.stroke();
    g.setLineDash([8, 8]); g.strokeStyle = 'rgba(150,115,60,.3)';
    g.beginPath(); g.moveTo(10, h * .42); g.lineTo(w - 10, h * .42); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = '#2E2A24'; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const t of L.trazos.concat(L.actual ? [L.actual] : [])) {
      g.beginPath(); g.moveTo(t[0][0], t[0][1]);
      if (t.length === 1) g.lineTo(t[0][0] + .1, t[0][1]);
      for (const p of t) g.lineTo(p[0], p[1]);
      g.stroke();
    }
  }

  function puntoLupa(e) { const r = L.cv.getBoundingClientRect(); return [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)]; }

  function iniciarLupa() {
    const cv = document.getElementById('lupa-lienzo');
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); clearTimeout(L.timer); L.actual = [puntoLupa(e)]; dibujarLupa(); });
    cv.addEventListener('pointermove', e => {
      if (!L.actual) return;
      for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) L.actual.push(puntoLupa(ev));
      dibujarLupa();
    });
    const fin = () => {
      if (!L.actual) return;
      L.trazos.push(L.actual); L.actual = null; dibujarLupa();
      clearTimeout(L.timer);
      L.timer = setTimeout(confirmarLupa, 900); // al dejar de escribir un momento, la letra pasa a la hoja
    };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    document.querySelectorAll('#lupa [data-l]').forEach(b => {
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.onclick = () => accionLupa(b.dataset.l);
    });
  }

  function accionLupa(a) {
    if (a === 'modo') { D.ajustes.modoLupa = D.ajustes.modoLupa === 'bonita' ? 'mano' : 'bonita'; guardarAjustes(); pintarModoLupa(); return; }
    if (a === 'cerrar') return cerrarLupa();
    if (a === 'arriba') {
      if (L.trazos.length) confirmarLupa();
      L.arriba = !L.arriba;
      document.querySelector('#lupa [data-l=arriba]').classList.toggle('activo', L.arriba);
      if (L.arriba) avisar('Lo próximo que escribas irá arriba (exponente)');
      return;
    }
    if (L.trazos.length) confirmarLupa();
    if (a === 'espacio') ponerEnHoja(document.createTextNode(' '));
    else if (a === 'enter') {
      const b = bloqueDe(rango.startContainer, false);
      const p = document.createElement('p'); p.innerHTML = '<br>';
      if (b) b.after(p); else ed.appendChild(p);
      rango = document.createRange(); rango.setStart(p, 0); rango.collapse(true);
      marcarCambio();
    } else if (a === 'borrar') borrarAtras();
    document.getElementById('lupa-leido').innerHTML = '';
  }

  /** Pone un nodo donde va el cursor y deja el cursor después. */
  function ponerEnHoja(nodo) {
    if (!rango || !ed.contains(rango.startContainer)) { rango = document.createRange(); rango.selectNodeContents(ed.lastElementChild || ed); rango.collapse(false); }
    // si el renglón está vacío (<br>), se quita el <br>
    const b = bloqueDe(rango.startContainer, true);
    if (b && b.childNodes.length === 1 && b.firstChild.nodeName === 'BR') { b.innerHTML = ''; rango.setStart(b, 0); rango.collapse(true); }
    rango.insertNode(nodo);
    rango.setStartAfter(nodo); rango.collapse(true);
    marcarCambio();
    setTimeout(() => (nodo.nodeType === 1 ? nodo : nodo.parentNode).scrollIntoView({ block: 'nearest' }), 30);
  }

  function borrarAtras() {
    if (!rango) return;
    const c = rango.startContainer, o = rango.startOffset;
    if (c.nodeType === 3 && o > 0) {
      c.nodeValue = c.nodeValue.slice(0, o - 1) + c.nodeValue.slice(o);
      rango.setStart(c, o - 1); rango.collapse(true);
    } else {
      let ant = c.nodeType === 3 ? c.previousSibling : c.childNodes[o - 1];
      if (ant && ant.nodeType === 3 && !ant.nodeValue.length) { const x = ant.previousSibling; ant.remove(); ant = x; }
      if (ant && ant.classList && ant.classList.contains('bonita') && ant.textContent.length > 1) ant.textContent = ant.textContent.slice(0, -1);
      else if (ant) { const x = ant.previousSibling; ant.remove(); if (x) { rango.setStartAfter(x); rango.collapse(true); } }
    }
    marcarCambio();
  }

  function textoAntes() {
    try { const r = document.createRange(); r.selectNodeContents(ed); r.setEnd(rango.startContainer, rango.startOffset); return r.toString().slice(-20); }
    catch (e) { return ''; }
  }

  async function confirmarLupa() {
    clearTimeout(L.timer);
    const trazos = L.trazos; L.trazos = []; dibujarLupa();
    if (!trazos.length) return;
    if (L.reemplazar) {
      // Reescribir: lo nuevo va en el lugar de lo anterior
      const viejo = L.reemplazar; L.reemplazar = null;
      if (ed.contains(viejo)) { rango = document.createRange(); rango.setStartBefore(viejo); rango.collapse(true); viejo.remove(); }
    }
    const h = L.cv.clientHeight;
    const xs = trazos.flat().map(p => p[0]);
    const x0 = Math.max(0, Math.min(...xs) - 10), x1 = Math.max(...xs) + 10;
    if (D.ajustes.modoLupa === 'bonita') {
      const arriba = L.arriba; apagarArriba();
      // Lo escrito arriba y a la derecha (como el 2 de x²) se separa y va como exponente
      const { base, alto } = arriba ? { base: [], alto: trazos } : separarExponente(trazos, h);
      const leer = async t => {
        const r = await pedir('reconocerEscritura', JSON.stringify([t]), textoAntes(), L.cv.clientWidth, h);
        return r.ok ? { texto: (r.lineas[0] || '').trim(), opciones: (r.opciones && r.opciones[0]) || [] } : { texto: '', error: r.error };
      };
      if (base.length && alto.length) {
        const a = await leer(base), b = await leer(alto);
        if (!a.texto && !b.texto) return avisar(a.error || 'No se entendió, escribe otra vez');
        if (a.texto) ponerBonita(a.texto);
        if (b.texto) ponerBonita(b.texto, true);
        document.getElementById('lupa-leido').innerHTML = '<span>Leí: <b>' + esc(a.texto) + '<sup>' + esc(b.texto) + '</sup></b> · exponente puesto arriba</span>';
        return;
      }
      const r = await leer(base.length ? base : alto);
      if (!r.texto) return avisar(r.error || 'No se entendió, escribe otra vez');
      ponerBonita(r.texto, !!arriba);
      mostrarOpciones(r.opciones, r.texto);
    } else {
      const ancho = x1 - x0;
      const d = trazos.map(t => 'M' + t.map(p => (p[0] - x0) + ' ' + p[1]).join('L')).join('');
      const em = 2.1;
      const sp = document.createElement('span');
      sp.className = 'mano'; sp.contentEditable = 'false';
      sp.innerHTML = '<svg viewBox="0 0 ' + ancho + ' ' + h + '" width="' + (ancho / h * em).toFixed(3) + 'em" height="' + em + 'em"><title></title><path d="' + d +
        '" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      if (L.arriba) {
        apagarArriba();
        sp.dataset.esc = '0.6'; ajustarMano(sp);
        const sup = document.createElement('sup'); sup.appendChild(sp);
        ponerEnHoja(sup);
      } else {
        ajustarMano(sp);
        ponerEnHoja(sp);
      }
      // En segundo plano se lee la letra para poder buscarla después
      pedir('reconocerEscritura', JSON.stringify([trazos]), textoAntes(), L.cv.clientWidth, h).then(r => {
        if (r.ok && r.lineas[0]) { sp.querySelector('title').textContent = r.lineas[0]; marcarCambio(); }
      });
    }
  }

  /** Separa los trazos que están arriba y a la derecha (exponente) de los demás. */
  function separarExponente(trazos, h) {
    const cajas = trazos.map(t => {
      const xs = t.map(p => p[0]), ys = t.map(p => p[1]);
      return { t, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    const esPunto = c => c.x1 - c.x0 < 14 && c.y1 - c.y0 < 14;
    const altas = cajas.filter(c => !esPunto(c) && c.y1 < h * 0.5);
    const normales = cajas.filter(c => !altas.includes(c));
    if (!altas.length || !normales.length) return { base: trazos, alto: [] };
    const finBase = Math.max(...normales.filter(c => !esPunto(c)).map(c => c.x1), 0);
    const ancho = finBase - Math.min(...normales.map(c => c.x0));
    // solo cuenta como exponente si empieza casi al final de lo de abajo (así la raya de la t no se confunde)
    const exp = altas.filter(c => c.x0 >= finBase - ancho * 0.15);
    if (!exp.length) return { base: trazos, alto: [] };
    return { base: cajas.filter(c => !exp.includes(c)).map(c => c.t), alto: exp.map(c => c.t) };
  }

  function apagarArriba() {
    L.arriba = false;
    const b = document.querySelector('#lupa [data-l=arriba]'); if (b) b.classList.remove('activo');
  }

  function ponerBonita(texto, comoExponente) {
    if (comoExponente) {
      const sup = document.createElement('sup');
      const sp = document.createElement('span'); sp.className = 'bonita'; sp.textContent = texto;
      sup.appendChild(sp);
      ponerEnHoja(sup);
      L.ultimo = texto;
      return;
    }
    const c = rango && rango.startContainer, o = rango && rango.startOffset;
    const ant = c && (c.nodeType === 3 ? (o === c.nodeValue.length ? c.parentNode : null) : c.childNodes[o - 1]);
    if (ant && ant.classList && ant.classList.contains('bonita')) {
      ant.textContent += texto; rango.setStartAfter(ant); rango.collapse(true); marcarCambio();
    } else {
      const sp = document.createElement('span'); sp.className = 'bonita'; sp.textContent = texto;
      ponerEnHoja(sp);
    }
    L.ultimo = texto;
  }

  /** Muestra lo que se leyó y otras opciones por si se equivocó. */
  function mostrarOpciones(opciones, elegido) {
    const c = document.getElementById('lupa-leido');
    const otras = opciones.filter(x => x && x.trim() !== elegido).slice(0, 4);
    c.innerHTML = '<span>Leí: <b>' + esc(elegido) + '</b></span>' + otras.map(x => '<button class="chip" data-o="' + esc(x.trim()) + '">' + esc(x.trim()) + '</button>').join('');
    c.querySelectorAll('[data-o]').forEach(b => {
      b.addEventListener('pointerdown', e => e.preventDefault());
      b.onclick = () => {
        for (let i = 0; i < elegido.length; i++) borrarAtras();
        ponerBonita(b.dataset.o);
        mostrarOpciones(opciones, b.dataset.o);
      };
    });
  }

  // ================= Cambiar lo escrito a mano (tocar, mover, seleccionar varias) =================
  const COLORES_LETRA = ['', '#1B1C20', '#1E3A8A', '#D2493F', '#3E9B55', '#B9771A', '#7A52B3'];
  const S = { desde: null, elegidas: [], mover: null };

  /** Acomoda la letra a mano sobre la línea del papel, sin agrandar el renglón. */
  function ajustarMano(sp) {
    const svg = sp.querySelector('svg');
    if (!svg) return;
    const vb = (svg.getAttribute('viewBox') || '0 0 1 1').split(' ').map(Number);
    const esc = parseFloat(sp.dataset.esc || '1');
    const alto = 2.1 * esc, ancho = vb[2] / vb[3] * alto;
    svg.setAttribute('width', ancho.toFixed(3) + 'em'); svg.setAttribute('height', alto.toFixed(3) + 'em');
    sp.style.width = ancho.toFixed(3) + 'em';
    // la línea guía del cuadro (72 % de alto) cae sobre la línea del papel
    svg.style.bottom = 'calc(-0.5 * var(--paso) + ' + (0.345 - 0.28 * alto).toFixed(3) + 'em)';
  }

  function trazosDe(sp) {
    const p = sp.querySelector('path'), svg = sp.querySelector('svg');
    const vb = svg.getAttribute('viewBox').split(' ').map(Number);
    const trazos = p.getAttribute('d').split('M').filter(Boolean).map(seg => seg.split('L').map(q => q.trim().split(/\s+/).map(Number)));
    return { trazos, ancho: vb[2], alto: vb[3] };
  }

  function letrasEntre(a, b) {
    const todas = [...ed.querySelectorAll('.mano, .bonita')];
    let i = todas.indexOf(a), j = todas.indexOf(b);
    if (i > j) [i, j] = [j, i];
    return todas.slice(i, j + 1);
  }

  function marcarElegidas(l) {
    ed.querySelectorAll('.elegida').forEach(x => x.classList.remove('elegida'));
    S.elegidas = l; l.forEach(x => x.classList.add('elegida'));
  }

  function tocarLetra(sp) {
    if (S.desde) {
      marcarElegidas(letrasEntre(S.desde, sp));
      S.desde = null;
      return menuLetras(S.elegidas);
    }
    marcarElegidas([sp]);
    menuLetras([sp]);
  }

  function menuLetras(l) {
    const varias = l.length > 1;
    const hayMano = l.some(x => x.classList.contains('mano'));
    const h = abrirHoja('<h2>' + (varias ? l.length + ' partes escritas' : 'Lo escrito') + '</h2>' +
      '<div class="rejilla"><button data-a="mas"><b>A＋</b>Más grande</button><button data-a="menos"><b>A−</b>Más pequeña</button>' +
      (varias ? '' : '<button data-a="reescribir"><b>✍️</b>Reescribir</button>') +
      (hayMano ? '<button data-a="bonita"><b style="font-family:Caveat">Aa</b>Letra bonita</button>' : '') +
      (varias ? '' : '<button data-a="varias"><b>↔</b>Elegir varias</button>') +
      '<button data-a="borrar"><b>🗑</b>Borrar</button></div>' +
      '<div class="campos"><label>Color</label></div><div class="colores-tapa">' +
      COLORES_LETRA.map(c => '<button data-c="' + c + '" style="background:' + (c || 'linear-gradient(135deg,#fff 45%,#D2493F 50%,#fff 55%)') + '"></button>').join('') +
      '</div><p class="texto" style="font-size:.8em;color:#877E6F">Para mover: mantén apretada la letra y arrástrala.</p>' +
      '<div class="botones"><button class="boton primario" id="le-ok">Listo</button></div>');
    h.querySelector('#le-ok').onclick = () => cerrarHoja();
    _cancelarHoja = () => marcarElegidas([]);
    h.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { l.forEach(x => x.style.color = b.dataset.c); marcarCambio(); });
    h.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      const a = b.dataset.a;
      if (a === 'mas' || a === 'menos') {
        l.forEach(x => {
          const k = a === 'mas' ? 1.2 : 1 / 1.2;
          if (x.classList.contains('mano')) { x.dataset.esc = Math.min(3, Math.max(.5, parseFloat(x.dataset.esc || '1') * k)).toFixed(3); ajustarMano(x); }
          else { const f = Math.min(3, Math.max(.5, parseFloat(x.dataset.esc || '1') * k)); x.dataset.esc = f.toFixed(3); x.style.fontSize = (1.45 * f).toFixed(3) + 'em'; }
        });
        marcarCambio(); return;
      }
      cerrarHoja();
      if (a === 'borrar') { l.forEach(x => x.remove()); marcarCambio(); }
      else if (a === 'varias') { S.desde = l[0]; marcarElegidas([l[0]]); avisar('Ahora toca la última letra que quieres elegir'); }
      else if (a === 'reescribir') { L.reemplazar = l[0]; if (!L.abierto) abrirLupa(); avisar('Escribe de nuevo en el cuadro'); }
      else if (a === 'bonita') await aLetraBonita(l);
    });
  }

  /** Pasa la letra a mano elegida a letra bonita (texto). */
  async function aLetraBonita(l) {
    for (const x of l) {
      if (!x.classList.contains('mano')) continue;
      let t = (x.querySelector('title') || {}).textContent || '';
      if (!t) {
        const d = trazosDe(x);
        const r = await pedir('reconocerEscritura', JSON.stringify([d.trazos]), '', d.ancho, d.alto);
        t = r.ok ? (r.lineas[0] || '') : '';
      }
      if (!t) { avisar('No se pudo leer una parte'); continue; }
      const sp = document.createElement('span'); sp.className = 'bonita'; sp.textContent = t;
      if (x.style.color) sp.style.color = x.style.color;
      x.replaceWith(sp);
    }
    marcarElegidas([]); marcarCambio();
  }

  // ----- Mover: mantener apretado y arrastrar -----
  function iniciarMover() {
    let timer = null, inicio = null, fantasma = null;
    ed.addEventListener('pointerdown', e => {
      const sp = e.target.closest && e.target.closest('.mano, .bonita');
      if (!sp) return;
      inicio = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        N.vibrar();
        S.mover = sp; sp.classList.add('moviendo');
        fantasma = sp.cloneNode(true); fantasma.className = sp.className + ' fantasma';
        document.body.appendChild(fantasma);
        moverFantasma(e.clientX, e.clientY);
      }, 450);
    });
    const moverFantasma = (x, y) => { if (fantasma) { fantasma.style.left = (x - 20) + 'px'; fantasma.style.top = (y - 70) + 'px'; } };
    ed.addEventListener('pointermove', e => {
      if (!S.mover) { if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 10) clearTimeout(timer); return; }
      moverFantasma(e.clientX, e.clientY);
    });
    ed.addEventListener('touchmove', e => { if (S.mover) e.preventDefault(); }, { passive: false });
    const soltar = e => {
      clearTimeout(timer); inicio = null;
      if (!S.mover) return;
      const sp = S.mover; S.mover = null;
      sp.classList.remove('moviendo');
      if (fantasma) { fantasma.remove(); fantasma = null; }
      const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY - 40) : null;
      if (r && ed.contains(r.startContainer) && !sp.contains(r.startContainer)) {
        r.insertNode(sp); marcarCambio();
      }
      S.movido = Date.now();
    };
    ed.addEventListener('pointerup', soltar);
    ed.addEventListener('pointercancel', soltar);
  }

  // ================= Tipo de hoja =================
  const PAPEL_DEF = { tipo: 'lineas', paso: 36, color: 'crema' };
  const COLORES_PAPEL = [['crema', 'Crema cálida', '#FBF6EA'], ['blanco', 'Blanco', '#FFFFFF'], ['amarillo', 'Amarillo', '#FFF4C8'],
    ['menta', 'Menta', '#E8F5EC'], ['cielo', 'Cielo', '#E7F1FB'], ['rosa', 'Rosa', '#FBEAEE'], ['pizarra', 'Pizarra', '#2D3033']];

  function aplicarPapel(p) {
    p = Object.assign({}, PAPEL_DEF, D.ajustes.papel || {}, p || {});
    caja.classList.remove('papel-lineas', 'papel-cuadricula', 'papel-punteado', 'papel-blanco');
    caja.classList.add('papel-' + p.tipo);
    const c = COLORES_PAPEL.find(x => x[0] === p.color) || COLORES_PAPEL[0];
    caja.style.setProperty('--papel-color', c[2]);
    caja.style.setProperty('--paso', p.paso + 'px');
    caja.classList.toggle('oscuro', p.color === 'pizarra');
  }

  function menuPapel() {
    if (!nota) return;
    const p = Object.assign({}, PAPEL_DEF, D.ajustes.papel || {}, nota.papel || {});
    const tipos = [['lineas', 'Líneas'], ['cuadricula', 'Cuadrícula'], ['punteado', 'Punteado'], ['blanco', 'Blanco']];
    const h = abrirHoja('<h2>Opciones de papel</h2><div class="tipos-papel">' +
      tipos.map(t => '<button data-tipo="' + t[0] + '" class="' + (t[0] === p.tipo ? 'sel' : '') + '"><span class="muestra ' + t[0] + '"></span>' + t[1] + '</button>').join('') +
      '</div><div class="campos"><label>Espaciado de pauta: <span id="pp-val">' + p.paso + '</span> px</label><input type="range" id="pp-paso" min="26" max="60" step="2" value="' + p.paso + '"></div>' +
      '<div class="campos"><label>Color de fondo</label></div><div class="colores-papel">' +
      COLORES_PAPEL.map(c => '<button data-color="' + c[0] + '" class="' + (c[0] === p.color ? 'sel' : '') + '"><span style="background:' + c[2] + '"></span>' + c[1] + '</button>').join('') +
      '</div><div class="campos"><label><input type="checkbox" id="pp-def"> Usar en todas las notas nuevas</label></div>' +
      '<div class="botones"><button class="boton primario" id="pp-ok">Listo</button></div>');
    const cambiar = () => { nota.papel = Object.assign({}, p); aplicarPapel(nota.papel); cambios = true; marcarCambio(); };
    h.querySelectorAll('[data-tipo]').forEach(b => b.onclick = () => { p.tipo = b.dataset.tipo; h.querySelectorAll('[data-tipo]').forEach(x => x.classList.toggle('sel', x === b)); cambiar(); });
    h.querySelectorAll('[data-color]').forEach(b => b.onclick = () => { p.color = b.dataset.color; h.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('sel', x === b)); cambiar(); });
    h.querySelector('#pp-paso').oninput = e => { p.paso = +e.target.value; h.querySelector('#pp-val').textContent = p.paso; cambiar(); };
    h.querySelector('#pp-ok').onclick = () => {
      if (h.querySelector('#pp-def').checked) { D.ajustes.papel = Object.assign({}, p); guardarAjustes(); avisar('Las notas nuevas usarán este papel'); }
      cerrarHoja();
    };
  }

  // ================= Etiquetas rápidas =================
  function menuEtiquetas() {
    const etq = todasEtiquetas();
    const h = abrirHoja('<h2>Etiquetas</h2><div class="chips" style="margin:0 18px 6px">' +
      (etq.length ? etq.map(([e]) => '<button class="chip" data-e="' + esc(e) + '">#' + esc(e) + '</button>').join('') : '<small style="color:#877E6F">Aún no tienes etiquetas</small>') +
      '</div><div class="campos"><label>Etiqueta nueva</label><input type="text" id="et-nueva" placeholder="ej: bodega, anatomía, compras"></div>' +
      '<div class="botones"><button class="boton primario" id="et-ok">Poner etiqueta</button></div>');
    h.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => e.preventDefault()));
    const poner = e => { cerrarHoja(); const limpio = e.trim().replace(/^#/, '').replace(/\s+/g, '_'); if (limpio) insertarTexto(' #' + limpio + ' '); };
    h.querySelectorAll('[data-e]').forEach(b => b.onclick = () => poner(b.dataset.e));
    h.querySelector('#et-ok').onclick = () => poner(h.querySelector('#et-nueva').value);
  }

  // ================= Menús de la nota =================
  function menuCompartir() {
    if (!nota) return;
    hoja('Compartir nota', [
      { ico: '💬', t: 'Enviar como texto', sub: 'WhatsApp, correo, etc.', f: () => { guardar(); N.compartirTexto(nota.titulo, textoPlano(nota.html).trim()); } },
      { ico: '📕', t: 'Guardar o enviar como PDF', f: () => { guardar(); N.imprimir(nota.titulo); } },
      { ico: '📦', t: 'Enviar para editar en Cuaderno JAT', sub: 'Con fotos, audios y dibujos (.zip). La otra persona la importa, la edita y te la devuelve', f: () => { guardar(); N.compartirNotas(JSON.stringify([nota.id]), nota.titulo, ''); } },
      { ico: '📋', t: 'Copiar texto', f: () => Escritura.copiar(textoPlano(htmlActual()).trim()) }
    ]);
  }

  function menuNota() {
    if (!nota) return;
    const n = nota;
    const tieneCheck = !!ed.querySelector('ul.check');
    const ops = [
      { ico: '❤️', t: n.fijada ? 'Quitar de favoritos' : 'Agregar a favoritos', f: () => { n.fijada = !n.fijada; guardarNota(n, { sinFecha: true, sinHistorial: true }); avisar(n.fijada ? '❤️ En favoritos' : 'Quitada de favoritos'); } },
      { ico: '📒', t: 'Mover a otro cuaderno', f: () => App.elegirCarpeta(c => { n.carpeta = c; guardarNota(n, { sinFecha: true, sinHistorial: true }); document.getElementById('editor-carpeta').textContent = nombreCarpeta(c); }) },
      { ico: '🔍', t: 'Buscar en la nota', f: async () => { const q = await preguntar('Buscar en la nota', '', 'Palabra'); if (q) resaltar(q); } },
      { ico: n.bloqueada ? '🔓' : '🔒', t: n.bloqueada ? 'Quitar bloqueo' : 'Bloquear con contraseña', f: () => n.bloqueada ? quitarBloqueo() : bloquear() },
      { ico: '🕘', t: 'Historial de cambios', f: () => verHistorial(n) },
      { ico: '↕️', t: 'Plegar todas las secciones', f: () => { ed.querySelectorAll(':scope > h1, :scope > h2, :scope > h3').forEach(h => h.classList.add('plegado')); aplicarPliegues(); marcarCambio(); } },
      { ico: '↔️', t: 'Expandir todas las secciones', f: () => { ed.querySelectorAll('.plegado').forEach(h => h.classList.remove('plegado')); aplicarPliegues(); marcarCambio(); } }
    ];
    if (tieneCheck) {
      ops.push({ ico: '⬜', t: 'Desmarcar todas las casillas', f: () => { ed.querySelectorAll('ul.check > li.hecho').forEach(li => li.classList.remove('hecho')); marcarCambio(); } });
      ops.push({ ico: '🧹', t: 'Borrar los elementos marcados', f: () => { ed.querySelectorAll('ul.check > li.hecho').forEach(li => li.remove()); marcarCambio(); } });
    }
    ops.push({ ico: '🖨️', t: 'Imprimir o guardar PDF', f: () => { guardar(); N.imprimir(n.titulo); } });
    ops.push({ ico: '🗑️', t: 'Eliminar nota', peligro: true, f: async () => { await guardar(); borrarNota(n); App.atras(); avisar('Nota enviada a la papelera'); } });
    hoja(null, ops);
  }

  function resaltar(q) {
    if (!CSS.highlights) return;
    CSS.highlights.clear();
    const nq = normalizar(q);
    const rangos = [];
    for (const t of nodosTexto(false)) {
      const v = normalizar(t.nodeValue);
      let i = v.indexOf(nq);
      while (i >= 0) { const r = new Range(); r.setStart(t, i); r.setEnd(t, i + nq.length); rangos.push(r); i = v.indexOf(nq, i + 1); }
    }
    if (!rangos.length) {
      const enAdj = Object.values(nota.textos || {}).some(t => normalizar(t.texto).includes(nq));
      return avisar(enAdj ? 'Está dentro de una foto, escaneo o audio de esta nota' : 'No aparece en esta nota');
    }
    CSS.highlights.set('busqueda', new Highlight(...rangos));
    const el = rangos[0].startContainer.parentNode;
    el.scrollIntoView({ block: 'center' });
    avisar(rangos.length + (rangos.length === 1 ? ' coincidencia' : ' coincidencias'));
  }

  // ----- Bloqueo -----
  async function pedirClaveSesion() {
    if (D.claveSesion) return true;
    if (N.huellaActiva()) {
      const r = await pedir('huellaLeer');
      if (r.ok && await claveCorrecta(r.clave)) { D.claveSesion = r.clave; return true; }
    }
    const c = await preguntar('Contraseña de notas', D.ajustes.pista ? 'Pista: ' + D.ajustes.pista : '', 'Contraseña', 'password');
    if (c == null) return false;
    if (await claveCorrecta(c)) { D.claveSesion = c; return true; }
    avisar('Contraseña incorrecta');
    return false;
  }

  async function desbloquear() {
    if (!(await pedirClaveSesion())) return;
    if (await abrirNotaBloqueada(nota)) abrir(nota);
    else avisar('No se pudo abrir la nota');
  }

  async function bloquear() {
    if (!D.ajustes.verificador) { if (!(await App.crearContrasena())) return; }
    else if (!(await pedirClaveSesion())) return;
    nota.html = htmlActual();
    nota.bloqueada = true; nota._abierta = true;
    await guardarNota(nota, { sinHistorial: true });
    // Las versiones viejas sin bloqueo se borran del historial
    N.borrar('historial/' + nota.id);
    avisar('🔒 Nota bloqueada');
  }

  async function quitarBloqueo() {
    if (!(await pedirClaveSesion())) return;
    nota.bloqueada = false; nota.cifrado = null; nota._abierta = false;
    nota.html = htmlActual(); cambios = true;
    await guardar();
    avisar('🔓 Bloqueo quitado');
  }

  // ----- Historial -----
  function verHistorial(n) {
    const versiones = listarHistorial(n.id);
    if (!versiones.length) return avisar('Todavía no hay versiones anteriores');
    hoja('Historial de cambios', versiones.map(v => ({
      ico: '🕘', t: fechaLarga(v), f: async () => {
        const p = leerJSON('historial/' + n.id + '/' + v + '.json', null);
        if (!p) return;
        let html = p.html;
        if (p.bloqueada && p.cifrado) { if (!(await pedirClaveSesion())) return; try { html = await descifrar(p.cifrado, D.claveSesion); } catch (e) { return avisar('No se pudo abrir'); } }
        const h = abrirHoja('<h2>Versión del ' + fechaLarga(v) + '</h2><div class="resultado-ia editor" id="h-vista"></div>' +
          '<div class="botones"><button class="boton" onclick="cerrarHoja()">Cerrar</button><button class="boton primario" id="h-rest">Restaurar esta versión</button></div>');
        const vista = h.querySelector('#h-vista'); vista.innerHTML = html; refrescarRutas(vista);
        h.querySelector('#h-rest').onclick = async () => {
          cerrarHoja();
          await guardar();
          n._ultimaFoto = 0;
          n.html = html; cargarHtml(html); cambios = true; await guardar();
          avisar('Versión restaurada (la anterior quedó en el historial)');
        };
      }
    })));
  }

  function notaActual() { return nota; }

  return { iniciar, abrir, cerrar, guardar, notaActual, insertarBloque, figuraAdjunto, figuraImagen, figuraPaginas,
    empezarGrabacion, escanear: () => escanear(), alternarCheck, indexar, refrescarRutas, figuraImg: figuraImagen };
})();

function reloj(s) { s = Math.round(s || 0); const m = Math.floor(s / 60); return m + ':' + String(s % 60).padStart(2, '0'); }
function tamano(b) { if (!b) return ''; return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function fechaLarga(ms) {
  return new Date(ms).toLocaleString('es-EC', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
