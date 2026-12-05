/* Datos de Cuaderno JAT: notas, carpetas, ajustes, historial y bloqueo con contraseña.
   Todo se guarda como archivos en Documentos/CuadernoJAT (respaldo que no se pierde). */
'use strict';

const AJUSTES_DEF = {
  letra: 20, marcadosAlFinal: true, vista: 'lista', orden: 'modificada', autoActualizar: true,
  geminiClave: '', geminiModelo: 'gemini-flash-latest', verificador: null, pista: '',
  firmas: [], sincronizarAuto: true, expandidas: {}
};

const D = {
  notas: new Map(),
  carpetas: [],       // {id, nombre, padre}
  inteligentes: [],   // {id, nombre, criterios}
  ajustes: Object.assign({}, AJUSTES_DEF),
  claveSesion: null   // contraseña de notas mientras la app está abierta
};

const NOTAS_RAPIDAS = 'rapidas';

function cargarTodo() {
  D.notas.clear();
  let lista = [];
  try { lista = JSON.parse(N.leerTodos('notas')); } catch (e) { lista = []; }
  for (const n of lista) if (n && n.id) D.notas.set(n.id, n);
  const c = leerJSON('carpetas.json', { carpetas: [], inteligentes: [] });
  D.carpetas = c.carpetas || [];
  D.inteligentes = c.inteligentes || [];
  D.ajustes = Object.assign({}, AJUSTES_DEF, leerJSON('ajustes.json', {}));
  // La papelera se vacía sola a los 30 días
  const limite = Date.now() - 30 * 864e5;
  for (const n of [...D.notas.values()]) if (n.borrada && n.borrada < limite) eliminarDefinitivo(n.id);
}

function guardarCarpetas() { escribirJSON('carpetas.json', { carpetas: D.carpetas, inteligentes: D.inteligentes }); }
function guardarAjustes() { escribirJSON('ajustes.json', D.ajustes); }

function idNuevo() { return N.nuevoIdNota(); }

function nuevaNota(carpeta, html) {
  const ahora = Date.now();
  const n = { id: idNuevo(), titulo: '', html: html || '', carpeta: carpeta || null, fijada: false,
    creada: ahora, modificada: ahora, etiquetas: [], adjuntos: false, lista: false,
    bloqueada: false, cifrado: null, textos: {}, borrada: null };
  D.notas.set(n.id, n);
  return n;
}

/* ---------- Texto ---------- */
function normalizar(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

function textoPlano(html) {
  const t = document.createElement('template');
  t.innerHTML = (html || '').replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/blockquote|\/figure)[^>]*>/gi, m => m + '\n');
  t.content.querySelectorAll('.resultado,script,style,figure').forEach(e => e.remove());
  return t.content.textContent.replace(/ /g, ' ');
}

function plano(n) {
  if (n._plano == null) n._plano = n.bloqueada ? '' : textoPlano(n.html);
  return n._plano;
}

const RE_ETIQUETA = /(^|[\s(>])#([\p{L}\p{N}_-]{1,40})/gu;
function extraerEtiquetas(texto) {
  const s = new Set();
  for (const m of texto.matchAll(RE_ETIQUETA)) if (!/^\d+$/.test(m[2])) s.add(m[2].toLowerCase());
  return [...s];
}

function calcularDatos(n) {
  n._plano = null;
  if (n.bloqueada && !n._abierta) return; // cerrada: se conserva el título
  const t = textoPlano(n.html);
  const lineas = t.split('\n').map(x => x.trim()).filter(Boolean);
  n.titulo = (lineas[0] || '').slice(0, 90) || 'Nota nueva';
  n.resumen = lineas.slice(1, 3).join(' ').slice(0, 140);
  n.etiquetas = extraerEtiquetas(t);
  n.adjuntos = /<figure/i.test(n.html);
  n.lista = /class="check"/.test(n.html);
  const m = n.html.match(/<img[^>]+data-ruta="([^"]+)"/);
  n.miniatura = m ? m[1] : '';
}

/* ---------- Guardar (con historial de cambios) ---------- */
function serializar(n) {
  const o = {};
  for (const k in n) if (k[0] !== '_') o[k] = n[k];
  return o;
}

async function guardarNota(n, opciones) {
  opciones = opciones || {};
  if (!opciones.sinFecha) n.modificada = Date.now();
  calcularDatos(n);
  const o = serializar(n);
  if (n.bloqueada) {
    if (n._abierta && D.claveSesion) {
      o.cifrado = await cifrar(n.html, D.claveSesion);
      n.cifrado = o.cifrado;
    }
    o.html = '';
    o.resumen = '';
    o.textos = {};
    o.miniatura = '';
  }
  // Historial: guarda la versión anterior cada 10 minutos de edición
  const ruta = 'notas/' + n.id + '.json';
  if (!opciones.sinHistorial) {
    const previo = N.leer(ruta);
    if (previo && Date.now() - (n._ultimaFoto || 0) > 10 * 60e3) {
      try {
        const p = JSON.parse(previo);
        if (p.html !== o.html || JSON.stringify(p.cifrado) !== JSON.stringify(o.cifrado)) {
          N.escribir('historial/' + n.id + '/' + (p.modificada || Date.now()) + '.json', previo);
          n._ultimaFoto = Date.now();
          recortarHistorial(n.id);
        }
      } catch (e) {}
    }
  }
  const ok = N.escribir(ruta, JSON.stringify(o));
  if (!ok) avisar('⚠️ No se pudo guardar la nota');
  return ok;
}

function recortarHistorial(id) {
  try {
    const l = JSON.parse(N.listar('historial/' + id)).map(x => x.nombre).filter(x => x.endsWith('.json')).sort();
    while (l.length > 40) N.borrar('historial/' + id + '/' + l.shift());
  } catch (e) {}
}

function listarHistorial(id) {
  try {
    return JSON.parse(N.listar('historial/' + id)).map(x => x.nombre).filter(x => x.endsWith('.json'))
      .map(x => parseInt(x)).filter(x => !isNaN(x)).sort((a, b) => b - a);
  } catch (e) { return []; }
}

function borrarNota(n) { n.borrada = Date.now(); guardarNota(n, { sinFecha: true, sinHistorial: true }); }
function restaurarNota(n) { n.borrada = null; guardarNota(n, { sinFecha: true, sinHistorial: true }); }
function eliminarDefinitivo(id) {
  N.borrar('notas/' + id + '.json');
  N.borrar('adjuntos/' + id);
  N.borrar('historial/' + id);
  D.notas.delete(id);
}

/* ---------- Carpetas ---------- */
function nombreCarpeta(id) {
  if (!id) return 'Notas generales';
  if (id === NOTAS_RAPIDAS) return 'Notas rápidas';
  const c = D.carpetas.find(x => x.id === id);
  return c ? c.nombre : 'Notas generales';
}
function hijas(padre) { return D.carpetas.filter(c => (c.padre || null) === (padre || null)).sort((a, b) => a.nombre.localeCompare(b.nombre)); }
function descendientes(id) {
  const r = [id];
  for (const h of hijas(id)) r.push(...descendientes(h.id));
  return r;
}
function crearCarpeta(nombre, padre) {
  const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nombre, padre: padre || null };
  D.carpetas.push(c); guardarCarpetas(); return c;
}
function eliminarCarpeta(id) {
  const ids = descendientes(id);
  const c = D.carpetas.find(x => x.id === id);
  for (const n of D.notas.values()) if (ids.includes(n.carpeta)) { n.carpeta = c ? c.padre : null; borrarNota(n); }
  D.carpetas = D.carpetas.filter(x => !ids.includes(x.id));
  guardarCarpetas();
}

function notasVivas() { return [...D.notas.values()].filter(n => !n.borrada); }

/* Carpetas inteligentes: agrupan por etiquetas, fechas, adjuntos o listas */
function cumpleCriterios(n, c) {
  if (c.etiquetas && c.etiquetas.length) {
    const tiene = c.etiquetas.map(e => (n.etiquetas || []).includes(e));
    if (c.modo === 'todas' ? !tiene.every(Boolean) : !tiene.some(Boolean)) return false;
  }
  if (c.dias) {
    const f = c.fechaCampo === 'creada' ? n.creada : n.modificada;
    if (Date.now() - f > c.dias * 864e5) return false;
  }
  if (c.adjuntos && !n.adjuntos) return false;
  if (c.listas && !n.lista) return false;
  if (c.fijadas && !n.fijada) return false;
  if (c.bloqueadas && !n.bloqueada) return false;
  if (c.carpeta && !descendientes(c.carpeta).includes(n.carpeta)) return false;
  return true;
}

function todasEtiquetas() {
  const m = new Map();
  for (const n of notasVivas()) for (const e of (n.etiquetas || [])) m.set(e, (m.get(e) || 0) + 1);
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

/* ---------- Búsqueda (texto, letra manuscrita, fotos, escaneos y audios) ---------- */
const TIPO_FUENTE = { imagen: '📷 en una foto', escaneo: '📄 en un escaneo', pdf: '📄 en un PDF', dibujo: '✍️ en letra manuscrita', audio: '🎙️ en un audio' };

function buscarNotas(q, lista) {
  const nq = normalizar(q.trim());
  if (!nq) return [];
  const palabras = nq.split(/\s+/);
  const r = [];
  for (const n of lista) {
    const fuentes = [['titulo', n.titulo || ''], ['texto', plano(n)]];
    for (const [ruta, t] of Object.entries(n.textos || {})) fuentes.push([t.tipo || 'imagen', (t.texto || '') + ' ' + (t.etiquetas || []).join(' ')]);
    const todo = normalizar(fuentes.map(f => f[1]).join(' '));
    if (!palabras.every(p => todo.includes(p))) continue;
    let donde = 'texto', frag = '';
    for (const [tipo, t] of fuentes) {
      const i = normalizar(t).indexOf(palabras[0]);
      if (i >= 0) { donde = tipo; frag = t.slice(Math.max(0, i - 30), i + 70).replace(/\s+/g, ' '); break; }
    }
    r.push({ nota: n, donde, frag, puntos: normalizar(n.titulo).includes(nq) ? 2 : 1 });
  }
  return r.sort((a, b) => b.puntos - a.puntos || b.nota.modificada - a.nota.modificada);
}

/* ---------- Bloqueo con contraseña (AES-GCM) ---------- */
function aB64(buf) { let s = ''; new Uint8Array(buf).forEach(b => s += String.fromCharCode(b)); return btoa(s); }
function deB64(t) { return Uint8Array.from(atob(t), c => c.charCodeAt(0)); }

async function derivarLlave(clave, sal) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: sal, iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function cifrar(texto, clave) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const llave = await derivarLlave(clave, sal);
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, new TextEncoder().encode(texto));
  return { sal: aB64(sal), iv: aB64(iv), datos: aB64(datos) };
}
async function descifrar(obj, clave) {
  const llave = await derivarLlave(clave, deB64(obj.sal));
  const t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(obj.iv) }, llave, deB64(obj.datos));
  return new TextDecoder().decode(t);
}
async function claveCorrecta(clave) {
  if (!D.ajustes.verificador) return false;
  try { return (await descifrar(D.ajustes.verificador, clave)) === 'cuaderno-jat-ok'; } catch (e) { return false; }
}
async function crearClave(clave, pista) {
  D.ajustes.verificador = await cifrar('cuaderno-jat-ok', clave);
  D.ajustes.pista = pista || '';
  guardarAjustes();
  D.claveSesion = clave;
}
async function cambiarClave(vieja, nueva, pista) {
  if (!(await claveCorrecta(vieja))) return false;
  for (const n of D.notas.values()) {
    if (n.bloqueada && n.cifrado) {
      const html = await descifrar(n.cifrado, vieja);
      n.cifrado = await cifrar(html, nueva);
      const o = serializar(n); o.html = '';
      N.escribir('notas/' + n.id + '.json', JSON.stringify(o));
    }
  }
  await crearClave(nueva, pista);
  if (N.huellaActiva()) N.quitarHuella();
  return true;
}
async function abrirNotaBloqueada(n) {
  if (!n.bloqueada || n._abierta) return true;
  if (!D.claveSesion) return false;
  try { n.html = await descifrar(n.cifrado, D.claveSesion); n._abierta = true; return true; }
  catch (e) { return false; }
}
/** "Bloquear ahora": vuelve a cerrar todas las notas bloqueadas. */
function cerrarBloqueadas() {
  D.claveSesion = null;
  for (const n of D.notas.values()) if (n.bloqueada) { n._abierta = false; n.html = ''; }
}
