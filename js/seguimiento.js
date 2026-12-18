// Traduce el historial interno del municipio a lo que ve el vecino.
// El vecino no ve las notas internas: solo en qué etapa va su reporte.

const ACCIONES_REVISION = ['Integridad revisada', 'Grabación solicitada', 'Derivado a la Central 1405'];

export function seguimiento(r) {
  const h = r.historial || [];
  const recibido = h.find((x) => x.accion === 'Reporte recibido') || { fecha: r.recibido || r.fecha };
  const revision = h.find((x) => ACCIONES_REVISION.includes(x.accion));
  const cierre = [...h].reverse().find((x) => x.accion === 'Infracción confirmada' || x.accion === 'Reporte descartado');
  const derivado = h.find((x) => x.accion === 'Derivado a la Central 1405');

  let resultado;
  if (r.estado === 'confirmado') {
    resultado = {
      titulo: 'Confirmado',
      texto: 'Las cámaras confirmaron lo que reportaste. El municipio decidirá si lo envía al Juzgado de Policía Local.',
      fecha: cierre?.fecha, hecho: true, tono: 'ok',
    };
  } else if (r.estado === 'descartado') {
    resultado = {
      titulo: 'No se pudo confirmar',
      texto: 'Las cámaras no permitieron confirmarlo. Gracias igual: tu reporte ayuda a saber dónde hay problemas.',
      fecha: cierre?.fecha, hecho: true, tono: 'neutro',
    };
  } else {
    resultado = {
      titulo: 'Resultado',
      texto: 'Aquí verás el resultado cuando el municipio termine de revisarlo.',
      hecho: false,
    };
  }

  const pasos = [
    { titulo: 'Recibido', texto: 'El municipio recibió tu reporte.', fecha: recibido.fecha, hecho: true },
    {
      titulo: 'En revisión',
      texto: 'Un funcionario revisa las cámaras cercanas al lugar.',
      fecha: revision?.fecha || cierre?.fecha,
      hecho: Boolean(revision || cierre),
    },
    resultado,
  ];

  // La etapa actual es la primera que todavía no está hecha.
  const actual = pasos.findIndex((p) => !p.hecho);
  const resumen = r.estado === 'confirmado' ? 'Confirmado'
    : r.estado === 'descartado' ? 'No confirmado'
      : revision ? 'En revisión' : 'Recibido';

  return {
    pasos,
    actual,
    resumen,
    derivado: derivado
      ? 'Tu reporte también fue derivado a la Central 1405 de Lo Barnechea Seguridad para seguimiento en terreno.'
      : null,
  };
}
