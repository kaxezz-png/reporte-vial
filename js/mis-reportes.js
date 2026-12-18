// "Mis reportes": el vecino ve en qué etapa va cada reporte que hizo.

import { listarReportes } from './almacen.js';
import { seguimiento } from './seguimiento.js';
import { fechaAmigable, escaparHTML } from './util.js';
import { iniciarLetraGrande, registrarServiceWorker } from './ui.js';

const $ = (id) => document.getElementById(id);

iniciarLetraGrande($('botonLetra'));
registrarServiceWorker();

const ETIQUETA = {
  Recibido: 'pendiente',
  'En revisión': 'revision',
  Confirmado: 'confirmado',
  'No confirmado': 'descartado',
};

function pintar() {
  // Solo los reportes hechos por la persona, no los de ejemplo.
  const mios = listarReportes().filter((r) => !r.ejemplo);
  const cont = $('listaMisReportes');

  if (mios.length === 0) {
    cont.innerHTML = `
      <div class="tarjeta vacio">
        Todavía no has hecho reportes desde este dispositivo.<br>
        Cuando hagas uno, aquí podrás ver en qué va.
      </div>`;
    return;
  }

  cont.innerHTML = mios.map((r) => {
    const s = seguimiento(r);
    const pasos = s.pasos.map((p, i) => {
      const clase = p.hecho ? (p.tono === 'neutro' ? 'hecho neutro' : 'hecho') : (i === s.actual ? 'actual' : '');
      return `
        <li class="${clase}">
          <b>${escaparHTML(p.titulo)}</b>
          ${p.fecha && p.hecho ? `<small>${escaparHTML(fechaAmigable(p.fecha))}</small>` : ''}
          <span>${escaparHTML(p.texto)}</span>
        </li>`;
    }).join('');
    return `
      <article class="tarjeta reporte-vecino">
        <div class="cabecera-reporte">
          <h2>${escaparHTML(r.tipo)}</h2>
          <span class="etiqueta ${ETIQUETA[s.resumen]}">${escaparHTML(s.resumen)}</span>
        </div>
        <p class="ayuda" style="margin-top:0">
          ${escaparHTML(r.patente)} · ${escaparHTML(fechaAmigable(r.fecha))}<br>${escaparHTML(r.calle)}
        </p>
        <ol class="linea-tiempo">${pasos}</ol>
        ${s.derivado ? `<p class="mensaje info">${escaparHTML(s.derivado)}</p>` : ''}
        <p class="ayuda numero-chico">N.º ${escaparHTML(r.id)}</p>
      </article>`;
  }).join('');
}

pintar();
// Si el municipio cambia el estado en otra pestaña, se actualiza al volver a esta.
document.addEventListener('visibilitychange', () => { if (!document.hidden) pintar(); });
window.addEventListener('storage', pintar);
