/* Math Notes: escribe una operación seguida de "=" y aparece el resultado.
   Variables (x = 5) que actualizan los cálculos de abajo y gráficas de y = … */
'use strict';

const Mate = (() => {
  const SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
  const FUN = {
    sen: 'sin', sin: 'sin', cos: 'cos', tan: 'tan', tg: 'tan', asen: 'asin', asin: 'asin', acos: 'acos', atan: 'atan',
    raiz: 'sqrt', sqrt: 'sqrt', abs: 'abs', ln: 'ln', log: 'log', exp: 'exp', redondear: 'round', round: 'round',
    piso: 'floor', floor: 'floor', techo: 'ceil', ceil: 'ceil'
  };
  const CONST = { pi: Math.PI, 'π': Math.PI, e: Math.E };

  function tokenizar(s) {
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, m => '^(' + [...m].map(c => SUPER[c]).join('') + ')')
      .replace(/[×·]/g, '*').replace(/[÷:]/g, '/').replace(/−/g, '-').replace(/\*\*/g, '^');
    const t = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.,]/.test(c)) {
        let j = i; while (j < s.length && /[0-9.,]/.test(s[j])) j++;
        let num = s.slice(i, j);
        // 1.234,5 o 1,5 → punto decimal
        if (num.includes(',') && num.includes('.')) num = num.replace(/\./g, '').replace(',', '.');
        else if (num.includes(',')) num = /,\d{3}$/.test(num) && num.split(',').length > 2 ? num.replace(/,/g, '') : num.replace(',', '.');
        const v = parseFloat(num);
        if (isNaN(v)) throw 'número';
        t.push({ t: 'n', v }); i = j; continue;
      }
      if (/[\p{L}_π√]/u.test(c)) {
        if (c === '√') { t.push({ t: 'f', v: 'sqrt' }); i++; continue; }
        let j = i; while (j < s.length && /[\p{L}\p{N}_π]/u.test(s[j])) j++;
        const pal = s.slice(i, j);
        const baja = pal.toLowerCase();
        if (FUN[baja]) t.push({ t: 'f', v: FUN[baja] });
        else if (baja === 'pi' || pal === 'π') t.push({ t: 'c', v: 'pi' });
        else if (/^[a-zA-Z]$/.test(pal)) t.push({ t: 'v', v: pal.toLowerCase() });
        else if (!/^[a-z]+$/i.test(pal)) t.push({ t: 'v', v: pal });
        else {
          // varias letras seguidas: si es una variable conocida se usa entera, si no se separa (2xy = 2·x·y)
          t.push({ t: 'v', v: pal, partes: [...pal].map(x => x.toLowerCase()) });
        }
        i = j; continue;
      }
      if ('+-*/^()!%'.includes(c)) { t.push({ t: 'o', v: c }); i++; continue; }
      throw 'símbolo ' + c;
    }
    return t;
  }

  function parsear(texto) {
    const tk = tokenizar(texto);
    let p = 0;
    const ver = () => tk[p];
    const es = (v) => tk[p] && tk[p].t === 'o' && tk[p].v === v;
    function expr() {
      let a = termino();
      while (es('+') || es('-')) { const o = tk[p++].v; const b = termino(); a = { o, a, b }; }
      return a;
    }
    function empiezaFactor() {
      const k = ver();
      return k && (k.t === 'n' || k.t === 'v' || k.t === 'c' || k.t === 'f' || (k.t === 'o' && k.v === '('));
    }
    function termino() {
      let a = unario();
      while (true) {
        if (es('*') || es('/')) { const o = tk[p++].v; const b = unario(); a = { o, a, b }; }
        else if (empiezaFactor()) { const b = potencia(); a = { o: '*', a, b }; }
        else break;
      }
      return a;
    }
    function unario() {
      if (es('-')) { p++; return { o: 'neg', a: unario() }; }
      if (es('+')) { p++; return unario(); }
      return potencia();
    }
    function potencia() {
      const a = postfijo();
      if (es('^')) { p++; return { o: '^', a, b: unario() }; }
      return a;
    }
    function postfijo() {
      let a = primario();
      while (es('!') || es('%')) { const o = tk[p++].v; a = { o, a }; }
      return a;
    }
    function primario() {
      const k = tk[p++];
      if (!k) throw 'incompleto';
      if (k.t === 'n') return { n: k.v };
      if (k.t === 'c') return { n: CONST[k.v] };
      if (k.t === 'v') return { v: k.v, partes: k.partes };
      if (k.t === 'f') {
        let arg;
        if (es('(')) { p++; arg = expr(); if (!es(')')) throw 'falta )'; p++; }
        else arg = potencia();
        return { f: k.v, a: arg };
      }
      if (k.t === 'o' && k.v === '(') {
        const e = expr();
        if (es(')')) p++;
        return e;
      }
      throw 'inesperado';
    }
    const arbol = expr();
    if (p < tk.length) throw 'sobra';
    return arbol;
  }

  function fact(n) { if (n < 0 || n % 1) return NaN; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }

  function evaluar(nodo, vars, grados) {
    const ang = x => grados ? x * Math.PI / 180 : x;
    const angInv = x => grados ? x * 180 / Math.PI : x;
    function ev(n) {
      if ('n' in n) return n.n;
      if (n.v !== undefined) {
        if (n.v in vars) return vars[n.v];
        if (n.v.toLowerCase() in CONST) return CONST[n.v.toLowerCase()];
        if (n.partes) {
          let r = 1;
          for (const l of n.partes) { if (l in vars) r *= vars[l]; else if (l in CONST) r *= CONST[l]; else throw { libre: l }; }
          return r;
        }
        throw { libre: n.v };
      }
      if (n.f) {
        const a = ev(n.a);
        switch (n.f) {
          case 'sin': return Math.sin(ang(a)); case 'cos': return Math.cos(ang(a)); case 'tan': return Math.tan(ang(a));
          case 'asin': return angInv(Math.asin(a)); case 'acos': return angInv(Math.acos(a)); case 'atan': return angInv(Math.atan(a));
          case 'sqrt': return Math.sqrt(a); case 'abs': return Math.abs(a); case 'ln': return Math.log(a);
          case 'log': return Math.log10(a); case 'exp': return Math.exp(a); case 'round': return Math.round(a);
          case 'floor': return Math.floor(a); case 'ceil': return Math.ceil(a);
        }
      }
      switch (n.o) {
        case '+': return ev(n.a) + ev(n.b);
        case '-': return ev(n.a) - ev(n.b);
        case '*': return ev(n.a) * ev(n.b);
        case '/': return ev(n.a) / ev(n.b);
        case '^': return Math.pow(ev(n.a), ev(n.b));
        case 'neg': return -ev(n.a);
        case '!': return fact(ev(n.a));
        case '%': return ev(n.a) / 100;
      }
      throw 'raro';
    }
    return ev(nodo);
  }

  function formato(v) {
    if (!isFinite(v)) return isNaN(v) ? 'no definido' : (v > 0 ? '∞' : '−∞');
    if (Math.abs(v) >= 1e15 || (Math.abs(v) < 1e-9 && v !== 0)) return v.toExponential(6).replace('e', ' × 10^');
    const r = parseFloat(v.toPrecision(12));
    const [ent, dec] = String(r).split('.');
    const conMiles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return dec ? conMiles + '.' + dec : conMiles;
  }

  /** Texto de un renglón: los exponentes <sup> se leen como ^( ). */
  function textoBloque(el) {
    let s = '';
    for (const n of el.childNodes) {
      if (n.nodeType === 3) s += n.nodeValue;
      else if (n.nodeType === 1) {
        if (n.classList.contains('resultado') || n.tagName === 'FIGURE' || n.tagName === 'UL' || n.tagName === 'OL') continue;
        if (n.tagName === 'SUP') s += '^(' + n.textContent + ')';
        else if (n.tagName === 'BR') s += ' ';
        else s += textoBloque(n);
      }
    }
    return s.replace(/ /g, ' ');
  }

  function renglones(editor) {
    const r = [];
    for (const el of editor.children) {
      if (el.tagName === 'FIGURE' || el.tagName === 'TABLE') continue;
      if (el.tagName === 'UL' || el.tagName === 'OL') el.querySelectorAll(':scope > li').forEach(li => r.push(li));
      else r.push(el);
    }
    return r;
  }

  const RE_ASIG = /^\s*([\p{L}_][\p{L}\p{N}_]*)\s*=\s*(.+?)\s*$/u;

  /** Revisa toda la nota y pone los resultados. */
  function procesar(editor, grados) {
    const vars = {};
    for (const el of renglones(editor)) {
      const t = textoBloque(el).trim();
      let res = null, clase = '';
      if (t.includes('=') && t.length < 400 && !/https?:/.test(t)) {
        try {
          const termina = /=\s*$/.test(t);
          const cuerpo = t.replace(/=\s*$/, '');
          const asig = cuerpo.match(RE_ASIG);
          if (termina) {
            const exprT = asig ? asig[2] : cuerpo;
            if (exprT.trim()) {
              const v = evaluar(parsear(exprT), vars, grados);
              if (asig) vars[asig[1].length === 1 ? asig[1].toLowerCase() : asig[1]] = v;
              res = formato(v);
            }
          } else if (asig && !/[=<>]/.test(asig[2])) {
            const nombre = asig[1].length === 1 ? asig[1].toLowerCase() : asig[1];
            const arbol = parsear(asig[2]);
            try {
              const v = evaluar(arbol, vars, grados);
              vars[nombre] = v;
              if (/[+\-*/^√(]/.test(asig[2].replace(/^-/, ''))) res = formato(v);
            } catch (e) {
              if (e && e.libre && (nombre === 'y' || /^f/.test(nombre)) && e.libre === 'x') { res = '📈 Graficar'; clase = 'grafico'; }
              else if (e && e.libre) { /* falta una variable: no se muestra nada */ }
              else throw e;
            }
          }
        } catch (e) { res = null; }
      }
      let sp = el.querySelector(':scope > .resultado');
      if (res == null) { if (sp) sp.remove(); continue; }
      if (!sp) {
        sp = document.createElement('span');
        sp.contentEditable = 'false';
        el.appendChild(sp);
      } else if (sp !== el.lastChild && !(el.lastChild && el.lastChild.nodeName === 'BR' && sp === el.lastChild.previousSibling)) {
        el.appendChild(sp);
      }
      sp.className = 'resultado ' + clase;
      const txt = clase === 'grafico' ? res : '' + res;
      if (sp.textContent !== txt) sp.textContent = txt;
      if (clase === 'grafico') sp.dataset.expr = textoBloque(el).match(RE_ASIG)[2];
    }
    // Actualiza las gráficas con las variables nuevas
    editor.querySelectorAll('figure.grafica').forEach(f => {
      // La gráfica sigue al renglón "y = …" que tiene justo arriba
      const ant = f.previousElementSibling;
      const m = ant && textoBloque(ant).trim().match(RE_ASIG);
      if (m && (m[1] === 'y' || /^f/.test(m[1])) && m[2] !== f.dataset.expr) {
        f.dataset.expr = m[2];
        const b = f.querySelector('.controles b'); if (b) b.innerHTML = bonita(m[2]);
      }
      dibujarGrafica(f, vars, grados);
    });
    return vars;
  }

  /** "x^(2) - 3" → "y = x² − 3" para mostrar */
  function bonita(expr) {
    return 'y = ' + expr.replace(/[<>&]/g, '').replace(/\^\(([^)]*)\)|\^(-?[\w.]+)/g, (m, a, b) => '<sup>' + (a || b) + '</sup>').replace(/\*/g, '·');
  }

  function crearGrafica(expr) {
    const f = document.createElement('figure');
    f.className = 'grafica';
    f.contentEditable = 'false';
    f.dataset.expr = expr;
    f.dataset.xmin = '-10'; f.dataset.xmax = '10';
    f.innerHTML = '<canvas></canvas><div class="controles"><b style="flex:1">' + bonita(expr) +
      '</b><button data-g="menos">−</button><button data-g="mas">＋</button><button data-g="quitar">✕</button></div>';
    return f;
  }

  function dibujarGrafica(f, vars, grados) {
    const cv = f.querySelector('canvas');
    if (!cv) return;
    const ancho = cv.clientWidth || 320, alto = 240, dpr = window.devicePixelRatio || 1;
    cv.width = ancho * dpr; cv.height = alto * dpr;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = '#fff'; g.fillRect(0, 0, ancho, alto);
    let arbol;
    try { arbol = parsear(f.dataset.expr); } catch (e) { return; }
    const x0 = parseFloat(f.dataset.xmin), x1 = parseFloat(f.dataset.xmax);
    const pts = [];
    const v = Object.assign({}, vars);
    for (let i = 0; i <= ancho; i++) {
      v.x = x0 + (x1 - x0) * i / ancho;
      let y; try { y = evaluar(arbol, v, grados); } catch (e) { y = NaN; }
      pts.push(y);
    }
    const buenos = pts.filter(isFinite).sort((a, b) => a - b);
    let y0 = -10, y1 = 10;
    if (buenos.length) {
      y0 = buenos[Math.floor(buenos.length * .02)]; y1 = buenos[Math.floor(buenos.length * .98)];
      if (y1 - y0 < 1e-9) { y0 -= 1; y1 += 1; }
      const m = (y1 - y0) * .12; y0 -= m; y1 += m;
    }
    const X = x => (x - x0) / (x1 - x0) * ancho, Y = y => alto - (y - y0) / (y1 - y0) * alto;
    // cuadrícula
    const paso = n => { const p = Math.pow(10, Math.floor(Math.log10(n / 5))); return [1, 2, 5, 10].map(k => k * p).find(k => n / k <= 10); };
    g.strokeStyle = '#EEF0F4'; g.lineWidth = 1; g.font = '11px sans-serif'; g.fillStyle = '#8A8F99';
    const px = paso(x1 - x0), py = paso(y1 - y0);
    for (let x = Math.ceil(x0 / px) * px; x <= x1; x += px) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), alto); g.stroke(); g.fillText(+x.toPrecision(4), X(x) + 2, alto - 4); }
    for (let y = Math.ceil(y0 / py) * py; y <= y1; y += py) { g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(ancho, Y(y)); g.stroke(); g.fillText(+y.toPrecision(4), 3, Y(y) - 3); }
    g.strokeStyle = '#9AA0AA'; g.lineWidth = 1.5;
    if (y0 < 0 && y1 > 0) { g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(ancho, Y(0)); g.stroke(); }
    if (x0 < 0 && x1 > 0) { g.beginPath(); g.moveTo(X(0), 0); g.lineTo(X(0), alto); g.stroke(); }
    g.strokeStyle = '#1E3A8A'; g.lineWidth = 3; g.beginPath();
    let arriba = false;
    pts.forEach((y, i) => {
      if (!isFinite(y) || Y(y) < -alto || Y(y) > 2 * alto) { arriba = false; return; }
      if (!arriba) g.moveTo(i, Y(y)); else g.lineTo(i, Y(y));
      arriba = true;
    });
    g.stroke();
  }

  return { parsear, evaluar, formato, procesar, crearGrafica, dibujarGrafica, textoBloque };
})();
