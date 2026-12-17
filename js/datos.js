// Datos de prueba para el prototipo.
// IMPORTANTE: las ubicaciones de las cámaras son aproximadas e inventadas
// para la demostración. No corresponden a cámaras municipales reales.

export const COMUNA = {
  id: 'lo-barnechea',
  nombre: 'Lo Barnechea',
  centro: [-33.3580, -70.5150],
  zoom: 14,
};

// Radio de búsqueda de cámaras cercanas, en metros.
// En la versión con Azure esto lo hará PostGIS con ST_DWithin.
export const RADIO_CAMARAS_M = 400;

export const CAMARAS_PRUEBA = [
  { id: 'CAM-01', nombre: 'Av. La Dehesa con Av. El Rodeo', lat: -33.3612, lng: -70.5168, tipo: 'Seguridad municipal' },
  { id: 'CAM-02', nombre: 'Av. El Rodeo, sector municipalidad', lat: -33.3556, lng: -70.5152, tipo: 'Seguridad municipal' },
  { id: 'CAM-03', nombre: 'Av. La Dehesa con Av. Raúl Labbé', lat: -33.3690, lng: -70.5182, tipo: 'Semáforo (UOCT)' },
  { id: 'CAM-04', nombre: 'Plaza San Enrique', lat: -33.3578, lng: -70.5108, tipo: 'Seguridad municipal' },
  { id: 'CAM-05', nombre: 'Av. José Alcalde Délano', lat: -33.3480, lng: -70.5052, tipo: 'Seguridad municipal' },
  { id: 'CAM-06', nombre: 'Av. La Dehesa, sector comercial', lat: -33.3645, lng: -70.5175, tipo: 'Semáforo (UOCT)' },
];

// Cada tipo tiene un ícono para que sea fácil de reconocer de un vistazo.
export const TIPOS_INFRACCION = [
  { texto: 'Pasar con luz roja', icono: '🚦' },
  { texto: 'Exceso de velocidad', icono: '💨' },
  { texto: 'Uso del celular al manejar', icono: '📱' },
  { texto: 'No respetar el paso de peatones', icono: '🚶' },
  { texto: 'Adelantamiento indebido', icono: '⚠️' },
  { texto: 'Viraje indebido', icono: '↪️' },
  { texto: 'Estacionamiento prohibido', icono: '🅿️' },
  { texto: 'Conducción temeraria', icono: '🚗' },
  { texto: 'Otra', icono: '❓' },
];

export const SIN_PATENTE = 'Sin patente';

// Imagen de relleno para los reportes de ejemplo (no es una foto real).
function fotoEjemplo(texto) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='400'>
    <rect width='640' height='400' fill='#dfe5ec'/>
    <rect x='170' y='170' width='300' height='110' rx='18' fill='#9aa7b6'/>
    <rect x='265' y='245' width='110' height='32' rx='4' fill='#fff' stroke='#333'/>
    <text x='320' y='268' font-family='Arial' font-size='18' text-anchor='middle' fill='#222'>${texto}</text>
    <text x='320' y='60' font-family='Arial' font-size='22' text-anchor='middle' fill='#55606e'>Foto de ejemplo</text>
  </svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

function haceMinutos(min) {
  return new Date(Date.now() - min * 60000).toISOString();
}

export function reportesEjemplo() {
  return [
    {
      id: 'RV-DEMO-001',
      comuna: COMUNA.id,
      fecha: haceMinutos(35),
      lat: -33.3615, lng: -70.5165, precision: 12,
      calle: 'Avenida La Dehesa, Lo Barnechea',
      tipo: 'Pasar con luz roja',
      patente: 'DEMO-01',
      descripcion: 'Auto gris cruzó con luz roja mientras peatones iniciaban el cruce.',
      foto: fotoEjemplo('DEMO-01'),
      hash: null,
      estado: 'pendiente',
      ejemplo: true,
      historial: [{ fecha: haceMinutos(35), accion: 'Reporte recibido', detalle: 'Enviado desde la app' }],
    },
    {
      id: 'RV-DEMO-002',
      comuna: COMUNA.id,
      fecha: haceMinutos(140),
      lat: -33.3572, lng: -70.5112, precision: 20,
      calle: 'Plaza San Enrique, Lo Barnechea',
      tipo: 'Uso del celular al manejar',
      patente: 'DEMO-02',
      descripcion: 'Conductor escribiendo en el celular durante el viraje.',
      foto: fotoEjemplo('DEMO-02'),
      hash: null,
      estado: 'pendiente',
      ejemplo: true,
      historial: [{ fecha: haceMinutos(140), accion: 'Reporte recibido', detalle: 'Enviado desde la app' }],
    },
    {
      id: 'RV-DEMO-003',
      comuna: COMUNA.id,
      fecha: haceMinutos(1500),
      lat: -33.3420, lng: -70.4890, precision: 35,
      calle: 'Camino a Farellones, Lo Barnechea',
      tipo: 'Adelantamiento indebido',
      patente: 'DEMO-03',
      descripcion: 'Adelantó en curva con doble línea continua.',
      foto: null,
      hash: null,
      estado: 'pendiente',
      ejemplo: true,
      historial: [{ fecha: haceMinutos(1500), accion: 'Reporte recibido', detalle: 'Registrado a mano, sin foto' }],
    },
  ];
}
