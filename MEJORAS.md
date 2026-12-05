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

## Pendientes / ideas
- [ ] Probar en el Redmi Note 11 y ajustar lo que haga falta.
- [ ] Transcribir audios ya grabados (y archivos de audio adjuntos).
- [ ] Colaboración en tiempo real entre varias personas (hoy: enviar/recibir paquete con historial).
- [ ] Reconocer operaciones escritas a mano en el dibujo (Math Notes manuscrito).
- [ ] Widget en la pantalla de inicio con notas fijadas.
- [ ] Recordatorios con fecha en las casillas.
