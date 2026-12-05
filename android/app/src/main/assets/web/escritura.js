/* Herramientas de escritura: resumir, puntos clave, corregir, reescribir y cambiar el tono.
   - Resumir y puntos clave funcionan SIN internet.
   - Corregir usa LanguageTool (gratis, con internet, sin clave).
   - Reescribir y tono usan Gemini de Google si pones tu clave en Ajustes. */
'use strict';

const Escritura = (() => {
  const VACIAS = new Set(('de la que el en y a los del se las por un para con no una su al lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos durante todos uno les ni contra otros ese eso ante ellos e esto mí antes algunos qué unos yo otro otras otra él tanto esa estos mucho quienes nada muchos cual poco ella estar estas algunas algo nosotros mi mis tú te ti tu tus ellas nosotras vosotros os mío mía tuyo es son fue ser era han ha he hemos tiene tienen va van hace bien así entonces pues bueno vamos').split(' '));

  function oraciones(texto) {
    return texto.replace(/\s+/g, ' ').split(/(?<=[.!?¡¿])\s+|\n+/).map(s => s.trim()).filter(s => s.split(' ').length >= 4);
  }

  /** Resumen sin internet: elige las oraciones más importantes según las palabras que más se repiten. */
  function resumenLocal(texto, cuantas) {
    const or = oraciones(texto.replace(/\n/g, '. '));
    if (or.length <= 2) return or.join(' ') || texto.trim();
    const frec = {};
    for (const w of normalizar(texto).match(/[\p{L}\p{N}]{3,}/gu) || []) if (!VACIAS.has(w)) frec[w] = (frec[w] || 0) + 1;
    const puntaje = or.map((s, i) => {
      const ws = normalizar(s).match(/[\p{L}\p{N}]{3,}/gu) || [];
      const p = ws.reduce((a, w) => a + (frec[w] || 0), 0) / Math.sqrt(ws.length + 1);
      return { s, i, p: p + (i === 0 ? 1 : 0) };
    });
    const n = cuantas || Math.max(2, Math.min(6, Math.round(or.length * .3)));
    return puntaje.sort((a, b) => b.p - a.p).slice(0, n).sort((a, b) => a.i - b.i).map(x => x.s);
  }

  async function gemini(instruccion, texto) {
    const clave = D.ajustes.geminiClave;
    if (!clave) throw 'sinclave';
    const modelo = D.ajustes.geminiModelo || 'gemini-flash-latest';
    const cuerpo = JSON.stringify({
      contents: [{ parts: [{ text: instruccion + '\nResponde solo con el texto resultante, en español, sin explicaciones.\n\nTEXTO:\n' + texto }] }]
    });
    const r = await pedir('http', 'POST', 'https://generativelanguage.googleapis.com/v1beta/models/' + modelo + ':generateContent',
      JSON.stringify({ 'Content-Type': 'application/json', 'x-goog-api-key': clave }), cuerpo);
    if (!r.ok) {
      let msg = r.error || ('Error ' + r.status);
      try { msg = JSON.parse(r.texto).error.message; } catch (e) {}
      throw msg;
    }
    const j = JSON.parse(r.texto);
    return (j.candidates && j.candidates[0].content.parts.map(p => p.text).join('')) || '';
  }

  /** Corrección con LanguageTool: devuelve la lista de errores con su sugerencia. */
  async function revisarOrtografia(texto) {
    const cuerpo = 'language=es&text=' + encodeURIComponent(texto);
    const r = await pedir('http', 'POST', 'https://api.languagetool.org/v2/check',
      JSON.stringify({ 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' }), cuerpo);
    if (!r.ok) throw (r.error || 'No se pudo revisar (¿hay internet?)');
    return JSON.parse(r.texto).matches.filter(m => m.replacements && m.replacements.length);
  }

  const ACCIONES = [
    { id: 'resumen', ico: '📝', t: 'Resumir', sub: 'Sin internet (o con Gemini)' },
    { id: 'puntos', ico: '🔹', t: 'Puntos clave', sub: 'Sin internet (o con Gemini)' },
    { id: 'corregir', ico: '✅', t: 'Corregir ortografía y gramática', sub: 'LanguageTool, gratis, con internet' },
    { id: 'reescribir', ico: '🔁', t: 'Reescribir', sub: 'Gemini' },
    { id: 'profesional', ico: '👔', t: 'Tono profesional', sub: 'Gemini' },
    { id: 'amigable', ico: '😊', t: 'Tono amigable', sub: 'Gemini' },
    { id: 'conciso', ico: '✂️', t: 'Más corto y claro', sub: 'Gemini' },
    { id: 'tabla', ico: '▦', t: 'Convertir en tabla', sub: 'Gemini' },
    { id: 'lista', ico: '☑️', t: 'Convertir en lista de tareas', sub: 'Sin internet' }
  ];

  const INSTR = {
    resumen: 'Resume el siguiente texto en un párrafo corto y claro.',
    puntos: 'Extrae los puntos clave del siguiente texto como una lista con guiones (-).',
    reescribir: 'Reescribe el siguiente texto con otras palabras, más claro y fluido, manteniendo el significado.',
    profesional: 'Reescribe el siguiente texto con un tono profesional y respetuoso.',
    amigable: 'Reescribe el siguiente texto con un tono cálido y amigable.',
    conciso: 'Reescribe el siguiente texto de forma más corta y directa, sin perder información importante.',
    tabla: 'Convierte la información del siguiente texto en una tabla. Devuélvela SOLO en formato de filas separadas por saltos de línea y columnas separadas por " | ", con la primera fila como encabezado.'
  };

  /** Menú principal. ctx = {texto, haySeleccion, reemplazar(t|html), insertar(t|html), aplicarCorrecciones(lista)} */
  function menu(ctx) {
    if (!ctx.texto.trim()) return avisar('Escribe algo primero (o selecciona un texto)');
    hoja(ctx.haySeleccion ? 'Herramientas · texto seleccionado' : 'Herramientas · toda la nota',
      ACCIONES.map(a => ({ ico: a.ico, t: a.t, sub: a.sub, f: () => ejecutar(a.id, ctx) })));
  }

  async function ejecutar(id, ctx) {
    const texto = ctx.texto;
    if (id === 'corregir') return corregir(ctx);
    if (id === 'lista') {
      const items = texto.split(/\n+|(?<=[.;])\s+/).map(s => s.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
      return ctx.insertar('<ul class="check">' + items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul>', true);
    }
    const usarIA = !!D.ajustes.geminiClave;
    if (!usarIA && (id === 'resumen' || id === 'puntos')) {
      const frases = resumenLocal(texto, id === 'puntos' ? 5 : null);
      const r = id === 'puntos' ? frases.map(f => '- ' + f).join('\n') : frases.join(' ');
      return mostrar(id === 'puntos' ? 'Puntos clave' : 'Resumen', r, ctx);
    }
    if (!usarIA) return pedirClave();
    const espera = abrirHoja('<h2>✨ Pensando…</h2><p class="texto">Gemini está trabajando en tu texto.</p>');
    try {
      const r = await gemini(INSTR[id], texto);
      cerrarHoja();
      if (id === 'tabla') return mostrarTabla(r, ctx);
      mostrar(ACCIONES.find(a => a.id === id).t, r.trim(), ctx);
    } catch (e) {
      cerrarHoja();
      if (e === 'sinclave') pedirClave(); else avisar('Gemini: ' + e);
    }
  }

  function pedirClave() {
    const h = abrirHoja('<h2>Clave de Gemini</h2><p class="texto">Para reescribir y cambiar el tono se usa Gemini de Google. ' +
      'Crea una clave en aistudio.google.com (botón "Get API key") y pégala aquí. Resumir, puntos clave y corregir funcionan sin clave.</p>' +
      '<div class="campos"><label>Clave</label><input type="text" id="g-clave" placeholder="AIza…"></div>' +
      '<div class="botones"><button class="boton" id="g-abrir">Abrir AI Studio</button><button class="boton primario" id="g-ok">Guardar</button></div>');
    h.querySelector('#g-abrir').onclick = () => N.abrirUrl('https://aistudio.google.com/apikey');
    h.querySelector('#g-ok').onclick = () => {
      D.ajustes.geminiClave = h.querySelector('#g-clave').value.trim(); guardarAjustes(); cerrarHoja();
      avisar('Clave guardada');
    };
  }

  function mostrar(titulo, texto, ctx) {
    const h = abrirHoja('<h2>' + titulo + '</h2><div class="resultado-ia"></div>' +
      '<div class="botones"><button class="boton" id="r-copiar">Copiar</button><button class="boton" id="r-insertar">Insertar debajo</button>' +
      '<button class="boton primario" id="r-reemplazar">Reemplazar</button></div>');
    h.querySelector('.resultado-ia').textContent = texto;
    const html = textoAHtml(texto);
    h.querySelector('#r-copiar').onclick = () => { copiar(texto); cerrarHoja(); };
    h.querySelector('#r-insertar').onclick = () => { cerrarHoja(); ctx.insertar(html, true); };
    h.querySelector('#r-reemplazar').onclick = () => { cerrarHoja(); ctx.reemplazar(html, true); };
    if (!ctx.reemplazar) h.querySelector('#r-reemplazar').remove();
  }

  function mostrarTabla(r, ctx) {
    const filas = r.split('\n').map(f => f.trim()).filter(f => f.includes('|') && !/^\|?\s*-+/.test(f))
      .map(f => f.replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    if (!filas.length) return mostrar('Tabla', r, ctx);
    const html = '<table>' + filas.map(f => '<tr>' + f.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</table><p><br></p>';
    ctx.insertar(html, true);
  }

  function textoAHtml(t) {
    const lineas = t.split('\n');
    if (lineas.every(l => /^\s*[-•*]\s+/.test(l) || !l.trim()))
      return '<ul>' + lineas.filter(l => l.trim()).map(l => '<li>' + esc(l.replace(/^\s*[-•*]\s+/, '')) + '</li>').join('') + '</ul>';
    return lineas.map(l => '<p>' + (esc(l) || '<br>') + '</p>').join('');
  }

  async function corregir(ctx) {
    abrirHoja('<h2>✅ Revisando…</h2><p class="texto">LanguageTool está revisando tu texto.</p>');
    try {
      const nodos = ctx.nodosTexto();
      const texto = nodos.map(n => n.nodeValue).join('\n');
      const errores = await revisarOrtografia(texto);
      cerrarHoja();
      if (!errores.length) return avisar('👍 No se encontraron errores');
      // Ubica cada error en su pedazo de texto
      const inicios = []; let acc = 0;
      for (const n of nodos) { inicios.push(acc); acc += n.nodeValue.length + 1; }
      const cambios = [];
      for (const m of errores) {
        let k = inicios.length - 1; while (k > 0 && inicios[k] > m.offset) k--;
        const local = m.offset - inicios[k];
        if (local + m.length > nodos[k].nodeValue.length) continue;
        cambios.push({ nodo: nodos[k], ini: local, largo: m.length, malo: nodos[k].nodeValue.substr(local, m.length),
          bueno: m.replacements[0].value, msg: m.shortMessage || m.message, usar: true });
      }
      const h = abrirHoja('<h2>Correcciones (' + cambios.length + ')</h2><div id="lista-corr"></div>' +
        '<div class="botones"><button class="boton" onclick="cerrarHoja()">Cancelar</button><button class="boton primario" id="c-aplicar">Aplicar marcadas</button></div>');
      const l = h.querySelector('#lista-corr');
      cambios.forEach((c, i) => {
        const d = document.createElement('label');
        d.className = 'op';
        d.innerHTML = '<input type="checkbox" checked style="width:26px;height:26px"><span><s style="color:#D93025">' + esc(c.malo) +
          '</s> → <b style="color:#2EAF6B">' + esc(c.bueno) + '</b><small>' + esc(c.msg) + '</small></span>';
        d.querySelector('input').onchange = e => c.usar = e.target.checked;
        l.appendChild(d);
      });
      h.querySelector('#c-aplicar').onclick = () => {
        cerrarHoja();
        cambios.filter(c => c.usar).sort((a, b) => b.ini - a.ini).forEach(c => {
          const v = c.nodo.nodeValue;
          c.nodo.nodeValue = v.slice(0, c.ini) + c.bueno + v.slice(c.ini + c.largo);
        });
        ctx.listo();
        avisar('Correcciones aplicadas');
      };
    } catch (e) { cerrarHoja(); avisar('No se pudo revisar: ' + e); }
  }

  function copiar(t) {
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => avisar('Copiado'), () => avisar('No se pudo copiar'));
  }

  return { menu, resumenLocal, mostrar, copiar };
})();

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
