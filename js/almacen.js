// Capa de almacenamiento.
// En este prototipo los reportes se guardan en el navegador (localStorage).
// En la versión con Azure, solo se reemplaza este archivo por llamadas a la API:
// el resto de la app no cambia.

import { reportesEjemplo } from './datos.js';

const CLAVE = 'reporte-vial.reportes';

function leerTodo() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE)) || [];
  } catch {
    return [];
  }
}

function guardarTodo(lista) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch (e) {
    throw new Error('Este dispositivo no tiene espacio para más reportes de prueba. Bórralos desde «Acceso municipal» → «Borrar todo».');
  }
}

export function listarReportes() {
  return leerTodo().sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function obtenerReporte(id) {
  return leerTodo().find((r) => r.id === id) || null;
}

export function guardarReporte(reporte) {
  const lista = leerTodo();
  lista.push(reporte);
  guardarTodo(lista);
  return reporte;
}

export function actualizarReporte(id, cambios, entradaHistorial) {
  const lista = leerTodo();
  const r = lista.find((x) => x.id === id);
  if (!r) return null;
  Object.assign(r, cambios);
  if (entradaHistorial) {
    r.historial = r.historial || [];
    r.historial.push({ fecha: new Date().toISOString(), ...entradaHistorial });
  }
  guardarTodo(lista);
  return r;
}

export function cargarEjemplos() {
  const lista = leerTodo().filter((r) => !r.ejemplo);
  guardarTodo([...lista, ...reportesEjemplo()]);
}

export function hayEjemplos() {
  return leerTodo().some((r) => r.ejemplo);
}

export function borrarTodo() {
  localStorage.removeItem(CLAVE);
}

export function nuevoId() {
  const f = new Date();
  const fecha = `${f.getFullYear()}${String(f.getMonth() + 1).padStart(2, '0')}${String(f.getDate()).padStart(2, '0')}`;
  const azar = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `RV-${fecha}-${azar}`;
}
