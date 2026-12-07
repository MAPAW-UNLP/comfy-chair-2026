// Vive separado de AConference para no importar ese componente (y su ruta) solo por esta función:
// eso generaba un import circular con routes/_auth/conference/$id.tsx.
export function formatearFecha(fecha?: string): string {
  if (!fecha) return 'Sin fecha';
  const [year, month, day] = fecha.split('-');
  return `${day}/${month}/${year}`;
}
