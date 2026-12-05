# Lista de mejoras — Cuaderno JAT

## Hechas (v1.0 — 2026-12-04)
- [x] App Android (APK) que se compila sola en GitHub y se publica en Releases, firmada con jat.keystore; actualizaciones desde la app.
- [x] Escritura con teclado, dictado por voz y pegar enlaces/texto (limpia el formato de otras apps).
- [x] Estilos Título, Encabezado, Subtítulo, Cuerpo, Cita, Código; viñetas, números, sangría; negrita, cursiva, subrayado, tachado, resaltado, exponente.
- [x] Secciones plegables bajo encabezados (tocar el margen izquierdo), plegar/expandir todo.
- [x] Listas de verificación con casillas grandes, mover marcados al final, desmarcar todo, borrar marcados. Atajo `[] `.
- [x] Tablas editables con barra de filas/columnas.
- [x] Enlaces entre notas (botón 🔗 o `[[Nombre]]`, crea la nota si no existe).
- [x] Dibujo: bolígrafo, marcador, resaltador, borrador, regla, colores, grosores, deshacer/rehacer, mover, más espacio.
- [x] Math Notes: resultados con "=", variables, funciones, exponentes arriba (x^2 → x²), gráficas y = … con zoom.
- [x] Escáner de documentos (ML Kit): PDF multipágina + imágenes en la nota.
- [x] Anotar y firmar fotos, escaneos y PDF (páginas como imágenes); firmas guardadas; exportar PDF anotado.
- [x] Grabación de audio (servicio en primer plano, pantalla apagada) en .m4a con transcripción en tiempo real sin internet (Vosk español).
- [x] Adjuntos: foto con cámara, fotos/videos, archivos, PDF, ubicación con mapa (OpenStreetMap).
- [x] Carpetas y subcarpetas, fijadas, papelera de 30 días, mover notas.
- [x] Etiquetas # y carpetas inteligentes (etiquetas, fechas, adjuntos, listas, fijadas, bloqueadas).
- [x] Búsqueda en texto, letra manuscrita (OCR del dibujo), fotos y escaneos (OCR), objetos de fotos y transcripciones; resaltado dentro de la nota.
- [x] Vista lista y galería; ordenar por edición, creación o título.
- [x] Nota rápida: mosaico en ajustes rápidos (también con pantalla bloqueada, solo nota nueva), accesos directos del ícono, Compartir → Cuaderno JAT con contexto de la app de origen.
- [x] Bloqueo con contraseña (AES-256-GCM) y huella; bloquear ahora.
- [x] Historial de cambios (versión cada 10 min de edición, hasta 40) con restaurar.
- [x] Compartir como texto, PDF (imprimir), paquete .zip con adjuntos; compartir carpetas; importar paquetes.
- [x] Sincronización con OneDrive (Microsoft Graph, código de dispositivo, solo WiFi opcional, conflictos al historial; nunca borra).
- [x] Herramientas de escritura: resumir y puntos clave sin internet; corregir con LanguageTool; reescribir, tono y tabla con Gemini (clave propia); resumen de audios.
- [x] Respaldo: todo en Documentos/CuadernoJAT + respaldo completo .zip; registro de errores en archivo.
- [x] Letra grande ajustable, nombre del producto en negrita, firma JanOceans en Ajustes.

## Hechas (v1.0.3 — 2026-12-04)
- [x] Convertir letra escrita a mano en letra de imprenta: tocar el dibujo → 🔤. Usa el reconocimiento de escritura de Google en español (se baja una vez ~20 MB, luego sin internet). Separa renglones y párrafos, deja corregir el texto, y permite copiar, poner debajo o cambiar el dibujo por el texto (el dibujo queda en el historial). También mejora la búsqueda de ese dibujo.

## Hechas (v1.0.4 — 2026-12-04)
- [x] Diseño más estético como el ejemplo de Jorge: fondo degradado celeste-lila-rosado, tarjetas blancas con sombra suave, buscador redondo, botón lápiz con degradado azul-morado, botón "Carpeta" blanco, íconos de línea (ajustes, compartir), botones y casillas con degradado, barra de herramientas flotante y hoja de la nota en tarjeta blanca.

## Hechas (v1.0.5 — 2026-12-04)
- [x] Nueva interfaz estilo cuaderno (fotos de ejemplo de Jorge): papel crema, color ámbar, "Cuaderno **JAT**" con JAT en ámbar, íconos de línea.
- [x] Biblioteca: las carpetas son cuadernos de colores con elástico; cada cuaderno con color y portada (ícono) elegibles; botón "Cuaderno nuevo"; subcuadernos dentro de cada cuaderno.
- [x] Barra de abajo: Biblioteca, Calendario, Favoritos, Ajustes.
- [x] Calendario: mes con puntos en los días con notas; al tocar un día salen sus notas.
- [x] Favoritos (antes "fijadas").
- [x] Opciones de papel por nota: Líneas, Cuadrícula, Punteado o Blanco; espaciado de pauta; color de fondo (Crema cálida, Blanco, Amarillo, Menta, Cielo, Rosa, Pizarra); opción de usarlo en todas las notas nuevas. El texto queda alineado a las líneas.
- [x] Barra de herramientas ámbar con nombres: Formato, Lápiz, Cámara, Micrófono, Tareas, Etiquetas, Tabla, Dictar, Enlace, IA.
- [x] Botón Etiquetas: elegir una etiqueta existente o crear una nueva.

## Hechas (v1.0.6 — 2026-12-04)
- [x] Cuadro de escritura grande (botón "Escribir"): se escribe letra por letra (o palabra) con el dedo en un cuadro grande con renglón guía; al parar un momento la letra pasa a la hoja.
- [x] Modo "Mi letra": la letra se achica y queda en el renglón con la letra de Jorge (dibujo SVG guardado dentro de la nota; además se lee en segundo plano para poder buscarla).
- [x] Modo "Letra bonita": se reconoce cada letra (con el texto anterior como ayuda) y se escribe con letra manuscrita Caveat (licencia libre OFL, incluida en la app); muestra "Leí:" con otras opciones para corregir con un toque.
- [x] Botones Espacio, Borrar, Renglón nuevo y Listo; botón para cambiar de modo (se recuerda).

## Hechas (v1.0.7 — 2026-12-04)
- [x] La letra a mano ("Mi letra") queda asentada sobre la línea del papel y ya no agranda el renglón.
- [x] Tocar lo escrito a mano abre un menú: más grande, más pequeña, color, reescribir (en el cuadro, reemplaza lo anterior), pasar a letra bonita y borrar. Con el cuadro abierto también funciona sobre la letra bonita.
- [x] Mover: mantener apretada una letra y arrastrarla a otro lugar.
- [x] Elegir varias: desde una letra hasta otra, y cambiar todo junto (tamaño, color, letra bonita, borrar).

## Hechas (v1.0.8 — 2026-12-04)
- [x] Arreglado "Sin conexión con GitHub" al buscar actualizaciones: si la consulta a GitHub falla (límite de 60 consultas por hora que comparten todas las apps JAT del teléfono), se usa el enlace directo de la última versión, que no tiene límite. El mensaje de error ahora dice el motivo.
- [x] La búsqueda automática al abrir se hace como máximo cada 6 horas.

## Hechas (v1.0.9 — 2026-12-05)
- [x] Exponentes en "Letra bonita": lo que se escribe arriba y a la derecha (el 2 de x²) se separa solo y queda como exponente.
- [x] Botón "x² Arriba" en el cuadro: lo próximo que se escriba va como exponente (en Mi letra y en Letra bonita).
- [x] Math Notes: x y X son la misma variable (el reconocedor a veces lee X mayúscula).

## Pendientes / ideas
- [ ] Escribir quebrados (fracciones) en el cuadro de escritura: Jorge no pudo escribir uno; se le dieron opciones (botón Fracción / escribir sin cortes) y falta que elija.
- [ ] Probar en el Redmi Note 11 y ajustar lo que haga falta.
- [ ] Transcribir audios ya grabados (y archivos de audio adjuntos).
- [ ] Colaboración en tiempo real entre varias personas (hoy: enviar/recibir paquete con historial).
- [ ] Reconocer operaciones escritas a mano en el dibujo (Math Notes manuscrito).
- [ ] Widget en la pantalla de inicio con notas fijadas.
- [ ] Recordatorios con fecha en las casillas.
