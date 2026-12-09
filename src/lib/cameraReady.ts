// --------------------------------------------------------------------------------------
//
// Estado del camera-ready de un artículo, compartido entre ArticleCard, ArticleDetail y
// la ruta de subida, para que todos calculen el deadline y los días restantes igual.
//
// La conferencia ya no tiene un único camera_ready_deadline: ahora tiene un período
// (camera_ready_start, camera_ready_end). El "deadline" que se muestra sigue siendo
// el fin del período (camera_ready_end); camera_ready_start solo se usa para decidir
// si el período ya está configurado.
//
// Las fechas son sin hora (YYYY-MM-DD) e inclusivas: se puede subir hasta el final de
// ese día, igual que en el back (date.today() > camera_ready_end => inválido). Se
// compara contra la fecha LOCAL: con toISOString() (UTC) en Argentina el deadline
// "vencía" a las 21 hs del día anterior.
//
// --------------------------------------------------------------------------------------

import type { Article } from "@/services/articleServices";

export type CameraReadyEstado =
  | "no-aplica"     // el artículo no está aceptado
  | "sin-deadline"  // aceptado, pero la conferencia no configuró el deadline
  | "vencido"       // ya pasó el deadline
  | "pendiente"     // dentro del plazo y todavía sin subir
  | "subido";       // dentro del plazo y ya subido (se puede reemplazar)

export type CameraReadyInfo = {
  estado: CameraReadyEstado;
  /** Días que faltan hasta el deadline (0 = vence hoy). null si no hay deadline o venció. */
  diasRestantes: number | null;
  /** Deadline formateado dd/mm/aaaa, o null si no hay. */
  deadlineTexto: string | null;
  /** true si todavía se puede subir o reemplazar (falta chequear que el usuario sea autor) */
  dentroDelPlazo: boolean;
};

// Fecha de hoy en hora local, como YYYY-MM-DD
function hoyLocal(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// Diferencia en días entre dos fechas YYYY-MM-DD (b - a), sin problemas de horario de verano
function diasEntre(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

function formatearDeadline(deadline: string): string {
  const [y, m, d] = deadline.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function getCameraReadyInfo(article: Pick<Article, "status" | "camera_ready" | "camera_ready_start" | "camera_ready_end">): CameraReadyInfo {
  const start = article.camera_ready_start?.slice(0, 10) ?? null;
  const deadline = article.camera_ready_end?.slice(0, 10) ?? null;
  const deadlineTexto = deadline ? formatearDeadline(deadline) : null;

  if (article.status !== "accepted") {
    return { estado: "no-aplica", diasRestantes: null, deadlineTexto, dentroDelPlazo: false };
  }
  if (!start || !deadline) {
    return { estado: "sin-deadline", diasRestantes: null, deadlineTexto: null, dentroDelPlazo: false };
  }

  const dias = diasEntre(hoyLocal(), deadline);
  if (dias < 0) {
    return { estado: "vencido", diasRestantes: null, deadlineTexto, dentroDelPlazo: false };
  }

  return {
    estado: article.camera_ready ? "subido" : "pendiente",
    diasRestantes: dias,
    deadlineTexto,
    dentroDelPlazo: true,
  };
}

// "Vence hoy" / "Falta 1 día" / "Faltan 12 días"
export function textoDiasRestantes(dias: number): string {
  if (dias === 0) return "Vence hoy";
  return dias === 1 ? "Falta 1 día" : `Faltan ${dias} días`;
}
