# Reporte Vial · Lo Barnechea

Prototipo de una app para que los vecinos reporten infracciones de tránsito con foto, GPS y hora, y de un panel donde el municipio revisa cada reporte y lo contrasta con las cámaras cercanas.

> **Prototipo de demostración.** Los datos se guardan solo en el navegador, no se envían a ninguna autoridad y las cámaras son de prueba, con ubicaciones inventadas.

## Qué hace

**App del vecino** (`index.html`)

- Toma o elige una foto y la comprime.
- Obtiene la ubicación por GPS o permite marcarla en el mapa.
- Convierte las coordenadas en nombre de calle (OpenStreetMap).
- Muestra las cámaras a menos de 400 m.
- Valida patentes chilenas (formato nuevo BBCC-12 y antiguo AB-1234).
- Calcula la huella digital SHA-256 de la foto.

**Panel municipal** (`panel.html`)

- Lista los reportes por estado: pendiente, confirmado o descartado.
- Muestra el lugar, el radio de búsqueda y las cámaras cercanas en un mapa.
- Indica el rango de horas que se debe revisar en cada cámara.
- Verifica que la foto no haya sido modificada.
- Registra cada acción del funcionario en un historial de auditoría.

## Cómo probarlo

1. Abre la página publicada en GitHub Pages desde el celular.
2. Haz un reporte en la app.
3. Abre el **Panel municipal** en el mismo celular y navegador para revisarlo.

Para correrlo en tu computador, en la carpeta del proyecto:

```bash
python -m http.server 8000
```

y abre `http://localhost:8000`.

## Estructura

```
index.html        App del vecino
panel.html        Panel municipal
css/estilos.css   Estilos
js/app.js         Lógica de la app
js/panel.js       Lógica del panel
js/almacen.js     Almacenamiento (hoy: navegador; mañana: API en Azure)
js/datos.js       Comuna, cámaras de prueba y reportes de ejemplo
js/util.js        Distancias, huella SHA-256, fotos y direcciones
vendor/leaflet    Librería de mapas Leaflet 1.9.4 (licencia BSD-2)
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
