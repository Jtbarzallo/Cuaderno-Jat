/* Conexión con el teléfono (Kotlin: Puente.kt). En una computadora usa un simulador. */
'use strict';

const N = window.Nativo || crearSimulado();
const EN_TELEFONO = !!window.Nativo;
let _pid = 0;
const _esperas = {};
const _oyentes = {};

/** Llama a una función del teléfono que responde después (cámara, escáner…). */
function pedir(fn, ...args) {
  return new Promise(res => {
    const pid = 'p' + (++_pid);
    _esperas[pid] = res;
    try { N[fn](pid, ...args); } catch (e) { delete _esperas[pid]; res({ ok: false, error: String(e) }); }
  });
}
function escuchar(ev, f) { (_oyentes[ev] = _oyentes[ev] || []).push(f); }
window.alNativo = (ev, j) => {
  if (ev === 'r') { const f = _esperas[j.pid]; delete _esperas[j.pid]; if (f) f(j); return; }
  (_oyentes[ev] || []).forEach(f => { try { f(j); } catch (e) { console.error(e); } });
};

function urlArchivo(rel) {
  if (!rel) return '';
  const r = rel.split('/').map(encodeURIComponent).join('/');
  return EN_TELEFONO ? 'https://appassets.androidplatform.net/archivos/' + r : (N._url ? N._url(rel) : r);
}

function leerJSON(rel, def) { try { const t = N.leer(rel); return t ? JSON.parse(t) : def; } catch (e) { return def; } }
function escribirJSON(rel, obj) { return N.escribir(rel, JSON.stringify(obj)); }

/* ---------- Simulador para probar en la computadora ---------- */
function crearSimulado() {
  const pre = 'sim:';
  const get = k => localStorage.getItem(pre + k);
  const set = (k, v) => localStorage.setItem(pre + k, v);
  const claves = () => Object.keys(localStorage).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length));
  const responder = (pid, j) => setTimeout(() => window.alNativo('r', Object.assign({ pid }, j)), 50);
  const blobs = {};
  return {
    _url: rel => blobs[rel] || ('data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="260"><rect width="100%" height="100%" fill="#DCE4F4"/><text x="20" y="140" font-size="26">' + rel + '</text></svg>')),
    inicio: () => JSON.stringify({ accion: 'normal' }),
    version: () => '1.0.sim', nuevoIdNota: () => 'n' + Date.now().toString(36),
    permisoArchivos: () => true, carpetaRaiz: () => '/Documentos/CuadernoJAT', pedirPermisoArchivos() {},
    leer: r => get(r) || '', escribir: (r, t) => { set(r, t); return true; }, existe: r => get(r) != null,
    listar: r => JSON.stringify(claves().filter(k => k.startsWith(r + '/')).map(k => ({ nombre: k.slice(r.length + 1), dir: false, mtime: 0 }))),
    leerTodos: r => '[' + claves().filter(k => k.startsWith(r + '/') && k.endsWith('.json') && !k.slice(r.length + 1).includes('/')).map(get).join(',') + ']',
    borrar: r => { claves().filter(k => k === r || k.startsWith(r + '/')).forEach(k => localStorage.removeItem(pre + k)); return true; },
    guardarImagen: (r, d) => { blobs[r] = d; set(r, d.slice(0, 50)); return true; },
    copiarAdjunto: (r) => JSON.stringify({ ruta: r }),
    vibrar() {},
    escanear: (pid, id) => responder(pid, { ok: true, paginas: ['adjuntos/' + id + '/escaneo_p1.jpg'], pdf: 'adjuntos/' + id + '/escaneo.pdf' }),
    tomarFoto: (pid, id) => responder(pid, { ok: true, ruta: 'adjuntos/' + id + '/foto.jpg', nombre: 'foto.jpg', mime: 'image/jpeg', tipo: 'imagen' }),
    elegirMedios: (pid, id) => responder(pid, { ok: true, archivos: [{ ruta: 'adjuntos/' + id + '/galeria.jpg', nombre: 'galeria.jpg', mime: 'image/jpeg', tipo: 'imagen' }] }),
    elegirArchivos: (pid, id, t) => responder(pid, { ok: true, archivos: [{ ruta: 'adjuntos/' + id + '/documento.pdf', nombre: 'documento.pdf', mime: 'application/pdf', tipo: 'pdf', tamano: 120000 }] }),
    importar: pid => responder(pid, { ok: false }),
    ubicacion: pid => responder(pid, { ok: true, lat: -2.9001, lon: -79.0059, direccion: 'Parque Calderón, Cuenca, Ecuador' }),
    dictar: pid => responder(pid, { ok: true, texto: 'texto dictado de prueba' }),
    leerImagen: (pid, r) => responder(pid, { ok: true, ruta: r, texto: 'FACTURA 001 total 25.30', etiquetas: ['papel documento'] }),
    paginasPdf: (pid, r, id) => responder(pid, { ok: true, paginas: ['adjuntos/' + id + '/doc_p1.jpg', 'adjuntos/' + id + '/doc_p2.jpg'] }),
    crearPdf: (pid, l, id, n) => responder(pid, { ok: true, ruta: 'adjuntos/' + id + '/' + n + '.pdf' }),
    reconocerEscritura: (pid, l, ctx, w) => {
      if (w) { const letras = 'holamundo'; N._k = ((N._k || 0) + 1); const x = letras[(N._k - 1) % letras.length]; return responder(pid, { ok: true, lineas: [x], opciones: [[x, x.toUpperCase(), 'o']] }); }
      responder(pid, { ok: true, lineas: JSON.parse(l).map((x, i) => ['puede poner', 'uno nuevo', 'no sabemos', 'cuantos', 'delantales', 'negros', 'tenemos'][i] || 'texto') });
    },
    modeloVozListo: () => true, descargarModeloVoz() {}, grabando: () => false,
    grabar: (pid, id) => {
      responder(pid, { ok: true, ruta: 'adjuntos/' + id + '/audio.m4a' });
      let t = 0; const f = ['hola esta es una reunión de prueba', 'hablamos del inventario de bodega'];
      const iv = setInterval(() => { t++; window.alNativo('grab_nivel', { nivel: Math.random(), seg: t * .5 }); if (t % 4 === 0 && f.length) window.alNativo('grab_frase', { t: t * .5, texto: f.shift() }); }, 500);
      N._parar = () => { clearInterval(iv); window.alNativo('grab_fin', { audio: 'adjuntos/' + id + '/audio.m4a', duracion: t * .5, transcribio: true, frases: [{ t: 2, texto: 'hola esta es una reunión de prueba' }, { t: 4, texto: 'hablamos del inventario de bodega' }] }); };
    },
    detenerGrabacion: () => N._parar && N._parar(),
    huellaActiva: () => false, quitarHuella() {}, huellaGuardar: pid => responder(pid, { ok: false }), huellaLeer: pid => responder(pid, { ok: false }),
    http: (pid, m, url) => responder(pid, { ok: false, error: 'simulado' }),
    compartirTexto: (t, x) => console.log('compartir', t, x), compartirArchivo: r => console.log('compartir', r),
    compartirNotas: (ids) => console.log('compartir notas', ids), abrirArchivo: r => console.log('abrir', r),
    abrirUrl: u => window.open(u), abrirMapa: () => {}, imprimir: () => window.print(),
    respaldo: pid => responder(pid, { ok: true, ruta: '/Descargas/CuadernoJAT/respaldo.zip' }),
    oneDriveEstado: () => JSON.stringify({ conectado: false, cuenta: '', idApp: '', soloWifi: true }),
    conectarOneDrive() {}, desconectarOneDrive() {}, soloWifi() {}, sincronizar() {},
    buscarActualizacion: pid => responder(pid, { ok: true, actual: '1.0.sim', hay: false }),
    instalarActualizacion() {}
  };
}
