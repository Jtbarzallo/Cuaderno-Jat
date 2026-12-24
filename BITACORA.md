# Bitácora — Cuaderno JAT

> 📌 **Regla fija de Jorge (24 dic 2026), para todas las aplicaciones:** estar siempre a la vanguardia.
> En cada cambio: hacer lluvia de ideas, buscar mejoras en cualquier aspecto (no solo las que pide Jorge), avisarle y proponerle innovaciones. Lo propuesto se anota en la lista de mejoras y lo hecho, aquí.

## 2026-12-04 · v1.0 (primera versión)
**Pedido:** app de Notas para el teléfono que funcione como cuaderno digital (escritura, formato, listas, tablas, enlaces, dibujo, Math Notes, escáner, firmas, audio con transcripción, adjuntos, carpetas, etiquetas, búsqueda, nota rápida, OneDrive, bloqueo, compartir con historial y herramientas de escritura). Repositorio creado por Jorge: **Cuaderno-Jat**.

**Cómo está hecha**
- Android (Kotlin) + interfaz web dentro de la app (assets/web), igual que JAT Drive. Mismo método de compilación y actualización que JAT Cámara (GitHub Actions → Releases → CuadernoJAT.apk).
- Puente.kt conecta la página con el teléfono: archivos, cámara, escáner ML Kit, OCR y etiquetas ML Kit, PDF, ubicación, dictado, grabación (GrabadorService + Vosk), huella, OneDrive, compartir, imprimir.
- Datos: un archivo JSON por nota en Documentos/CuadernoJAT/notas; adjuntos por nota; historial por nota; carpetas.json y ajustes.json.

**Regla de respaldo (fija):** todo queda en Documentos/CuadernoJAT y sobrevive a desinstalar o borrar datos. Si falta el permiso de archivos se guarda en una carpeta privada y al darlo se copia todo a Documentos. Además respaldo .zip manual y copia en OneDrive si se conecta.

**Decisiones honestas / límites**
- "Siri" y "Centro de Control" de iPhone → en Android: mosaico de ajustes rápidos, accesos directos del ícono y Compartir.
- Transcripción sin internet con Vosk (modelo español pequeño, ~40 MB, se descarga una vez): buena pero no perfecta.
- Reescribir/tono necesita IA: se usa Gemini con clave propia (nivel gratuito con límites). Resumir y puntos clave funcionan sin internet; corregir usa LanguageTool gratis.
- OneDrive necesita registrar la app en Microsoft para tener un "ID de aplicación".
- Colaboración: no hay edición simultánea en vivo (necesitaría servidor); se comparte un paquete que la otra persona importa, edita y devuelve, y el historial guarda las versiones.

**Probado:** interfaz en navegador con simulador (notas, listas, Math Notes y gráficas, tablas, dibujo, resumen, bloqueo cifrado, enlaces, carpetas inteligentes, búsqueda en transcripciones). Falta probar en el Redmi Note 11.

## 2026-12-04 · v1.0.2
- APK más liviano: solo se incluye la versión para procesadores de 64 bits (arm64, la del Redmi Note 11). La v1.0.1 pesaba 67 MB.

## 2026-12-04 · v1.0.3
- Pedido de Jorge (después de probar en el Redmi): transformar lo escrito a mano en letra de imprenta.
- Nuevo Tinta.kt con ML Kit Digital Ink Recognition (español). Se usa con los trazos guardados del dibujo (más preciso que leer la foto).
- Los trazos se agrupan en renglones según el orden en que se escribieron y los renglones en párrafos según el espacio entre ellos.
- Respaldo: el dibujo original sigue en el historial de la nota si se cambia por el texto.
- Probado con trazos simulados: 2 párrafos reconocidos y puestos en la nota.

## 2026-12-04 · v1.0.4
- Pedido de Jorge: hacer la app más estética, como su imagen de ejemplo.
- Nuevo diseño solo en estilo.css e index.html (no cambia datos ni funciones; el respaldo sigue igual en Documentos/CuadernoJAT).
- Probado en navegador: carpetas, lista, nota y hoja de formato.

## 2026-12-04 · v1.0.5
- Jorge prefirió la interfaz de sus fotos de ejemplo (cuadernos de colores, papel crema, barra ámbar) y pidió escoger el tipo de hoja.
- Nuevos archivos: iconos.js (íconos de línea) y cuaderno.css (tema). Se quitó el diseño degradado de la v1.0.4.
- El tipo de hoja se guarda dentro de cada nota (campo "papel" del archivo JSON en Documentos/CuadernoJAT/notas) → respaldo garantizado. El color y la portada de cada cuaderno se guardan en carpetas.json / ajustes.json (también en Documentos/CuadernoJAT).
- Corrección: los cuadernos creados al mismo instante podían tener el mismo código; ahora el código lleva una parte al azar.
- Probado en navegador: biblioteca, nota con cuadrícula, opciones de papel, calendario y favoritos.

## 2026-12-04 · v1.0.6
- Idea de Jorge: como la pantalla es pequeña, escribir letra por letra en un cuadro grande y que se vaya armando la frase en la hoja. Eligió la opción C: poder escoger entre su propia letra y letra manuscrita de la app.
- Reconocimiento (Tinta.kt) ahora recibe el texto anterior y el tamaño del cuadro, y devuelve hasta 5 opciones.
- Fuente Caveat (fuentes/caveat.woff2, licencia OFL en fuentes/OFL-Caveat.txt), sin internet.
- Respaldo: lo escrito con "Mi letra" queda como dibujo dentro del archivo de la nota (Documentos/CuadernoJAT/notas), no en archivos aparte.
- Probado en navegador con trazos simulados en los dos modos, espacio y borrar.

## 2026-12-04 · v1.0.7
- Jorge probó el cuadro de escritura con una ecuación (x = quebrado) y pidió poder escoger lo escrito y modificarlo. Eligió todas las opciones: menú al tocar, mover arrastrando y elegir varias.
- Corrección: la letra a mano se veía por encima del renglón; ahora el renglón guía del cuadro cae sobre la línea del papel.
- Las letras ya escritas con la versión anterior se acomodan solas al abrir la nota.
- Respaldo: tamaño y color se guardan dentro del archivo de la nota (Documentos/CuadernoJAT/notas).
- Pendiente: cómo escribir quebrados (falta que Jorge elija la opción).

## 2026-12-04 · v1.0.8
- Jorge: "Buscar ahora" decía "Sin conexión con GitHub" (tenía la 1.0.6 instalada y ya existía la 1.0.7).
- Causa probable: GitHub permite 60 consultas por hora a su API desde un mismo teléfono y todas las apps JAT consultan al abrir. Desde aquí la API respondía bien.
- Arreglo: plan B con la página releases/latest (redirige a la última etiqueta) y descarga por releases/latest/download/CuadernoJAT.apk. Se guarda ultimaBusquedaAct en ajustes.json para no consultar a cada rato.
- Importante: este arreglo llega con la v1.0.8; para pasar de la 1.0.6 a la 1.0.8 hay que instalarla una vez con el enlace directo.

## 2026-12-05 · v1.0.9
- Jorge: en Letra bonita, x² salía como "X2" y Formato → Exponente no servía con el cuadro abierto; no funcionaba para expresiones algebraicas.
- Causa: el reconocedor de escritura de Google lee una sola línea de texto y no sabe de exponentes.
- Arreglo: la app separa por posición los trazos altos a la derecha (no cuenta puntos de la i ni la raya de la t) y los pone en <sup>; botón "Arriba" para forzarlo. Math Notes ya lee <sup> como potencia.
- Respaldo: los exponentes quedan dentro del archivo de la nota.

## 20 dic 2026 — 🔴 Ícono nuevo: sello de cera
- Ícono cambiado al sello de cera de JAT (dibujado por código, liviano): cera gruesa con relieve, brillo y burbujas; símbolo de la app en metal cromado. Colores por tipo: rojo = música, verde oscuro = estudio, azul = trabajo, negro = herramientas.
- Archivos: res/drawable/jat_sello_bg.xml, jat_sello_fg.xml, mipmap-anydpi-v26/jat_sello.xml y PNG por densidad (si es Android); .ico / favicon / sello.png según el programa. Los íconos viejos quedan sin usar.
