# Reporte Vial · Lo Barnechea

App web para que los vecinos reporten infracciones de tránsito con foto, ubicación y hora, y panel donde el municipio revisa cada reporte y lo contrasta con las cámaras de seguridad cercanas.

**Pruébala:** https://kaxezz-png.github.io/reporte-vial/

> **Prototipo de demostración.** Los datos se guardan solo en el dispositivo, no se envían a ninguna autoridad y las cámaras son de prueba, con ubicaciones inventadas.

## Funciona en cualquier celular

Es una app web: se abre desde el navegador en Android, iPhone o computador, sin descargar nada. También se puede **instalar como app**:

- **iPhone (Safari):** botón Compartir → *Agregar a pantalla de inicio*.
- **Android (Chrome o Brave):** menú ⋮ → *Agregar a pantalla principal* o *Instalar app*.

## App Android (APK)

Quien abre la página desde un teléfono Android ve el botón **Descargar app para Android**, que siempre entrega la última versión publicada:

https://github.com/kaxezz-png/reporte-vial/releases/latest/download/reporte-vial.apk

La misma app también se compila como app Android con [Capacitor](https://capacitorjs.com/), igual que se reparte Nexo TCG: se descarga `reporte-vial.apk` desde los releases de GitHub y se instala en el teléfono.

Para compilarla en Windows (requiere Node 24 o superior y Android Studio):

```powershell
powershell -ExecutionPolicy Bypass -File C:\rv\scripts\compilar-apk.ps1
```

El script instala Capacitor, crea el proyecto Android con el ícono y los permisos de ubicación, compila, firma y deja `reporte-vial.apk` en el Escritorio. La llave de firma se guarda **fuera del repositorio** (`C:\rv-llave`), porque el repositorio es público.

## Pensada para personas de todas las edades

- Tres pasos simples: **foto, lugar y qué pasó**.
- Botones grandes y tipos de infracción con íconos fáciles de reconocer.
- Botón **Aa** para agrandar la letra en toda la app.
- La patente se escribe sola con su guion (BBCC-12, AB-1234 y patentes de moto).
- Lista **"Antes de enviar"** que muestra qué está listo y qué falta.
- Mensajes claros, que aparecen en el paso que hay que corregir.
- Aviso de seguridad: nunca usar el celular mientras se maneja.
- Se puede reportar sin foto o sin patente, si no se alcanzó a ver.

## Emergencias

La app **no gestiona emergencias**. Solo recuerda los números oficiales, que se pueden tocar para llamar (el celular pide confirmar):

- **133**: Carabineros
- **1405**: Seguridad Lo Barnechea

En el panel, el funcionario puede **derivar un caso a la Central 1405** para que Lo Barnechea Seguridad le haga seguimiento.

## Qué hace

**App del vecino** (`index.html`)

- Toma una foto o la elige de la galería y la comprime (incluidas las HEIC del iPhone).
- Ubica el lugar por GPS o permite marcarlo en el mapa, y muestra el nombre de la calle.
- Avisa cuántas cámaras municipales hay cerca.
- Calcula la huella digital SHA-256 de la foto.
- **Mis reportes:** el vecino ve en qué etapa va cada reporte (recibido, en revisión, confirmado o no confirmado), con fecha y hora, sin ver las notas internas del municipio.

**Panel municipal** (`panel.html`)

- Lista de reportes por estado, con búsqueda por patente o número.
- Mapa con el radio de búsqueda y las cámaras cercanas, más el horario exacto a revisar.
- Verificación de que la foto no fue modificada.
- Observación obligatoria para confirmar o descartar.
- Historial de auditoría de cada acción.
- Informe de cada caso listo para imprimir o guardar como PDF.

## Cómo correrlo en tu computador

En la carpeta del proyecto:

```bash
python -m http.server 8000
```

y abre `http://localhost:8000`.

## Estructura

```
index.html             App del vecino
panel.html             Panel municipal
mis-reportes.html      Seguimiento de reportes para el vecino
manifest.webmanifest   Datos para instalarla como app (PWA)
sw.js                  Service worker: abre rápido y permite instalarla
css/estilos.css        Estilos (letra legible, botones grandes, impresión)
js/app.js              Lógica de la app
js/panel.js            Lógica del panel
js/mis-reportes.js     Lógica de «Mis reportes»
js/seguimiento.js      Traduce el historial interno a lo que ve el vecino
js/almacen.js          Almacenamiento (hoy: navegador; mañana: API en Azure)
js/datos.js            Comuna, cámaras de prueba, tipos de infracción y ejemplos
js/util.js             Distancias, huella SHA-256, fotos, patentes y fechas
js/ui.js               Letra grande y registro del service worker
iconos/                Íconos de la app (Android, iPhone y navegador)
scripts/aplicar-zip.ps1  Aplica una versión nueva y la sube a GitHub (Windows)
scripts/compilar-apk.ps1 Compila y firma la app Android (Windows)
android-recursos/       Ícono y pantalla de carga de la app Android
capacitor.config.json  Configuración de Capacitor
vendor/leaflet         Librería de mapas Leaflet 1.9.4 (licencia BSD-2)
```

## Próximos pasos (versión con Azure)

| Hoy (prototipo) | Mañana (Azure) |
| --- | --- |
| `localStorage` del navegador | API en Azure Functions |
| Cálculo de distancia en JavaScript | PostgreSQL + PostGIS (`ST_DWithin`) |
| Foto guardada en el navegador | Azure Blob Storage con inmutabilidad |
| Hora del celular | Hora del servidor |
| Nominatim (OpenStreetMap) | Azure Maps |
| Sin usuarios | Entra ID con roles de vecino y funcionario |

Gracias a `js/almacen.js`, el cambio a Azure solo requiere reemplazar ese archivo por llamadas a la API.

## Autor

Camilo Muñoz Ortiz · Técnico en Infraestructura Cloud (en formación), Instituto Profesional San Sebastián.
