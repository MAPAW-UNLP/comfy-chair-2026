import type { ComponentType } from "react";
import { FileText, Send, UserCheck, MessageSquareText, Gavel, UploadCloud, Pencil, Save, RefreshCw } from "lucide-react";
import type {
  ArticleHistoryItem,
  EventTypeChoices,
} from '@/services/articleServices';
import { Item, ItemContent, ItemHeader, ItemTitle, ItemDescription, ItemMedia } from "@/components/ui/item";
import { cn } from "@/lib/utils";

// Textos descriptivos para replicar el diseño de la imagen según el evento
const EVENT_CONFIG: Partial<
  Record<EventTypeChoices, { title: string; defaultDescription: string; icon: ComponentType<{ className?: string }>; color: string }>
> = {
  draft_created: {
    title: "Borrador creado",
    defaultDescription: "Se creó un nuevo borrador del artículo.",
    icon: FileText,
    color: "text-slate-500",
  },
  submitted: {
    title: "Artículo enviado a revisión",
    defaultDescription: "Se envió el artículo a revisión.",
    icon: Send,
    color: "text-sky-600",
  },
  article_edited: {
    title: "Artículo editado",
    defaultDescription: "Se actualizaron los datos del artículo.",
    icon: Pencil,
    color: "text-indigo-600",
  },
  reviewer_assigned: {
    title: "Revisor asignado",
    defaultDescription: "Se ha asignado un revisor para el artículo.",
    icon: UserCheck,
    color: "text-violet-600",
  },
  review_draft_saved: {
    title: "Revisión guardada",
    defaultDescription: "Se guardó un borrador de la revisión del artículo.",
    icon: Save,
    color: "text-slate-600",
  },
  review_received: {
    title: "Dictamen recibido",
    defaultDescription: "Se ha recibido un dictamen del artículo.",
    icon: MessageSquareText,
    color: "text-amber-600",
  },
  review_updated: {
    title: "Revisión editada",
    defaultDescription: "Se actualizó una revisión del artículo.",
    icon: RefreshCw,
    color: "text-amber-700",
  },
  final_verdict: {
    title: "Veredicto final registrado",
    defaultDescription: "Se ha registrado el veredicto final del artículo.",
    icon: Gavel,
    color: "text-slate-900",
  },
  camera_ready_uploaded: {
    title: "Camera-ready subido",
    defaultDescription: "Se subió el archivo final (camera-ready) del artículo.",
    icon: UploadCloud,
    color: "text-emerald-600",
  },
};

// Formateador de fechas similar al mockup (ej: 20 Ago 2025, 09:30)
function formatDate(dateString: string | Date): string {
  if (!dateString) return "";
  const date = new Date(dateString);
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(".", "");
}

interface ArticleLogProps {
  log: ArticleHistoryItem;
}

export function ArticleLog({ log }: ArticleLogProps) {
  const verdictConfig =
    log.event_type === "final_verdict" && log.verdict
      ? {
          title:
            log.verdict === "accepted"
              ? "Artículo aceptado"
              : "Artículo rechazado",
          defaultDescription:
            log.verdict === "accepted"
              ? "La decisión final fue aceptar el artículo."
              : "La decisión final fue rechazar el artículo.",
          icon: Gavel,
          color: log.verdict === "accepted" ? "text-emerald-600" : "text-rose-600",
        }
      : null;
  const config = verdictConfig || EVENT_CONFIG[log.event_type] || {
    title: log.event_type,
    defaultDescription: "Evento de artículo registrado.",
    icon: FileText,
    color: "text-slate-400",
  };
  const Icon = config.icon;

  return (
    <Item variant="muted" className="border border-slate-200/80 bg-[#f1f5f9]/60 p-4 shadow-sm">
      <ItemMedia variant="icon">
        <Icon className={cn("size-4", config.color)} />
      </ItemMedia>
      <ItemContent className="gap-2">
        <ItemHeader className="items-start justify-between gap-2">
          <ItemTitle className="text-base font-bold text-slate-900">
            {config.title}
          </ItemTitle>
          <span className="shrink-0 text-xs text-slate-500 sm:text-sm">
            {formatDate(log.created_at)}
          </span>
        </ItemHeader>
        <ItemDescription className="text-sm font-medium text-slate-600">
          {config.defaultDescription}
        </ItemDescription>
        {log.created_by ? (
        <p className="text-sm text-slate-600">
          Realizado por: <strong>{log.created_by.full_name}</strong>
          {' · '}{log.created_by.email}
        </p>
      ) : (
        <p className="text-sm text-slate-500">
          Autor del evento no registrado
        </p>
      )}

      {log.reviewed_by &&
        log.reviewed_by.id !== log.created_by?.id && (
          <p className="text-sm text-slate-600">
            Revisor relacionado: <strong>{log.reviewed_by.full_name}</strong>
            {' · '}{log.reviewed_by.email}
          </p>
        )}
      </ItemContent>
    </Item>
  );
}
