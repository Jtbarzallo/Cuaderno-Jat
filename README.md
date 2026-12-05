# **Cuaderno JAT**

Cuaderno digital para Android: escribir, dibujar, escanear, calcular, grabar audio con transcripción y organizar notas. Interfaz clara, letra grande, mismo estilo que el Reproductor JAT.

**Descargar:** sección *Releases* → `CuadernoJAT.apk` (se compila sola con GitHub Actions en cada cambio).
La app avisa sola cuando hay versión nueva (⚙️ Ajustes → Actualizaciones).

## Qué hace

**Escribir y dar formato**
- Teclado, dictado por voz 🗣️ y pegar enlaces o texto de otras apps.
- Estilos: Título, Encabezado, Subtítulo, Cuerpo, Cita, Código, viñetas, números, negrita, cursiva, subrayado, tachado, resaltado y exponentes.
- Secciones plegables: toca a la izquierda de un título para ocultar o mostrar lo que tiene debajo.
- Listas de verificación ☑️ (o escribe `[] `), con opción de mandar los marcados al final.
- Tablas ▦ con botones para agregar o quitar filas y columnas.
- Enlaces entre notas 🔗 (o escribe `[[Nombre de la nota]]`; si no existe, se crea).
- Atajos: `- ` viñetas, `1. ` números, `x^2 ` se escribe x².

**Dibujo y cálculo**
- ✍️ Bolígrafo, marcador, resaltador, borrador, regla (líneas rectas), 8 colores y 3 grosores, deshacer/rehacer.
- **Math Notes:** escribe `25 * 4 + 3² =` y aparece el resultado. Variables: `precio = 2.5` y abajo `precio * 4 =`. Funciones: sen, cos, tan, √, raiz, log, ln, abs, !, %, π.
- Gráficas: escribe `y = x² − 3` → toca **📈 Graficar**. La gráfica sigue al renglón de arriba; botones ＋/− para acercar.

**Archivos, cámara y audio**
- 📄 Escáner de documentos (Google ML Kit): detecta bordes, recorta y endereza; guarda PDF de varias páginas y las imágenes en la nota.
- Anotar y firmar fotos, escaneos y PDF ✒️ (firmas dibujadas y guardadas para reusar). Exporta el PDF con las anotaciones. La original no se toca.
- 🎙️ Grabación de notas de voz y reuniones (sigue con la pantalla apagada) con **transcripción en tiempo real sin internet** (modelo de voz en español, 40 MB, se descarga una vez).
- Fotos, videos, archivos (Word, Excel…), PDF y ubicación con mapa.

**Organizar y buscar**
- Carpetas y subcarpetas, notas fijadas, papelera (se vacía sola a los 30 días).
- Etiquetas con `#` en cualquier parte y **carpetas inteligentes** por etiquetas, fechas, adjuntos, listas, fijadas o bloqueadas.
- Búsqueda en el texto, en la **letra manuscrita** de los dibujos, en el **texto de fotos y escaneos**, en **objetos** de las fotos (perro, carro, recibo…) y en las **transcripciones de audio**.
- Vista de lista o de galería con miniaturas.

**Acceso rápido, seguridad y compartir**
- **Nota rápida**: botón en el panel de ajustes rápidos (también con el teléfono bloqueado: solo deja ver la nota nueva), accesos al mantener apretado el ícono (Nueva nota, Lista, Escanear, Grabar) y **Compartir → Cuaderno JAT** desde cualquier app (guarda el enlace/texto y de qué app vino).
- **Bloqueo** con contraseña (cifrado AES-256) y huella.
- **Historial de cambios** de cada nota con opción de restaurar.
- Compartir como texto, PDF, o paquete .zip con fotos y audios para que otra persona lo importe, lo edite y lo devuelva (la versión anterior queda en el historial). También se comparten carpetas enteras.
- **OneDrive:** sincroniza con la carpeta OneDrive/CuadernoJAT (cuenta Hotmail/Outlook). Necesita un "ID de aplicación" de Microsoft (ver abajo).
- **Herramientas de escritura ✨:** resumir y puntos clave (sin internet), corregir ortografía (LanguageTool, gratis), reescribir, tono profesional/amigable/conciso y convertir en tabla (Gemini, con clave propia de Google AI Studio). También resumen de audios.

## Respaldo (regla fija)
Todo se guarda como archivos en **Documentos/CuadernoJAT** (notas en `notas/`, fotos/audios/dibujos en `adjuntos/`, historial en `historial/`). No se borra si se desinstala la app o se borran sus datos. Además: ⚙️ → Respaldo completo (.zip) en Descargas/CuadernoJAT.

## OneDrive: ID de aplicación
Microsoft pide registrar la app una vez: portal.azure.com → *Registros de aplicaciones* → *Nuevo registro* → tipo de cuenta "Solo cuentas personales de Microsoft" → en *Autenticación* activar "Permitir flujos de clientes públicos" → copiar el *Id. de aplicación (cliente)* y pegarlo en ⚙️ Ajustes → OneDrive → Conectar.

## Requisitos
Android 10 o más nuevo.

---
JanOceans · JAT – Jorge Andrés Toledo · Cuenca, Ecuador · diciembre 2026
