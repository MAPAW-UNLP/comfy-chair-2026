// -------------------------------------------------------------------------------------- 
//
// Grupo 1 - Componente para mostrar todos los campos completos de un articulo.
//
// -------------------------------------------------------------------------------------- 

// Importaciones
import { Button } from "../ui/button";
import { useEffect, useState } from 'react';
import ReviewBox from "@/components/reviews/ReviewBox";
import { useArticleFiles } from "@/hooks/Grupo1/useArticleFiles";
import { useFetchReviewCounts } from "@/hooks/Grupo1/useFetchReviewCounts";
import { getReviewsByArticle } from '@/services/reviewerServices';
import type { ReviewsByArticleId } from '@/services/reviewerServices';
import type { Article, Status, Type } from "@/services/articleServices";
import { downloadMainFile, downloadSourceFile, downloadFileByUrl } from "@/services/articleServices";
import { Clock, FileDownIcon, UploadIcon } from "lucide-react";
import { getCameraReadyInfo, textoDiasRestantes } from "@/lib/cameraReady";
import { useNavigate } from "@tanstack/react-router";

// Lo que espera recibir el componente
export interface ArticleDetailProps {
  article: Article;
  /** Id del usuario logueado, para saber si puede subir/reemplazar el camera-ready */
  currentUserId?: number;
}

// Textos asociados a cada tipo
const tipoTexto: Record<Type, string> = {
  regular: "Regular",
  poster: "Poster",
};

// Textos asociados a cada estado
const estadoTexto: Record<Status, string> = {
  draft: "Borrador",
  accepted: "Aceptado",
  reception: "Recibido",
  bidding: "Bidding",
  assignment: "Asignación",
  review: "Revisión",
  selection: "Selección",
  rejected: "Rechazado",
};

//Cuerpo del Componente
const ArticleDetail : React.FC<ArticleDetailProps> = ({ article, currentUserId }) => {

  // Hook custom para el manejo de archivos
  const { mainFileName, sourceFileName, cameraReadyName, cameraReadyUrl } = useArticleFiles(article);

  // Estado y carga de reviews
  const [reviews, setReviews] = useState<ReviewsByArticleId>();
  const [loadingReviews, setLoadingReviews] = useState<boolean>(false);
  const navigate = useNavigate();

  // Conteo de revisiones: mismo hook que el listado, para que coincida con la card
  const conferenceId = article.session?.conference?.id;
  const { getReviewCount } = useFetchReviewCounts(conferenceId ?? 0, conferenceId !== undefined);
  const reviewCount = getReviewCount(article.id);

  useEffect(() => {
    let mounted = true;
    const fetchReviews = async () => {
      setLoadingReviews(true);
      try {
        const data = await getReviewsByArticle(article.id);
        if (mounted) setReviews(data ?? []);
      } catch (e) {
        console.error('Error fetching reviews', e);
      } finally {
        if (mounted) setLoadingReviews(false);
      }
    };

    if (article.status === 'accepted' || article.status === 'rejected') {
      fetchReviews();
    }

    return () => { mounted = false };
  }, [article.id, article.status]);

  const irArticleHistoryPage = () => {
    navigate({ to: `/article/history/${article.id}` });
  }

  const irCameraReadyPage = () => {
    navigate({ to: `/article/camera-ready/${article.id}` });
  }

  // Camera-ready: solo tiene sentido una vez que el artículo fue aceptado.
  // Autor = está en `authors` o es el corresponding_author (igual que el back, ver is_article_author).
  const esAutor =
    article.authors?.some((a) => a.id === currentUserId) ||
    article.corresponding_author?.id === currentUserId;

  const cameraReady = getCameraReadyInfo(article);
  const puedeSubir = esAutor && cameraReady.dentroDelPlazo;

  //------------------------------------------------------------
  // Renderizado del componente
  // Las dos cards (Detalle y Camera-ready) comparten estructura: DetailCard (encabezado
  // + separador), InfoRow para cada dato y una fila de botones al final.
  //------------------------------------------------------------
  return (
    <div className="flex flex-col items-start gap-4 max-w-5xl w-full">

      {/* Card con los detalles del articulo */}
      <DetailCard
        title="Detalle del Artículo"
        action={
          <button
            onClick={irArticleHistoryPage}
            className="p-1 rounded hover:bg-gray-200 transition-colors"
            title="Ver historial del artículo"
          >
            <Clock className="w-4 h-4 cursor-pointer" />
          </button>
        }
      >
        <InfoRow label="Título">{article?.title}</InfoRow>
        <InfoRow label="Tipo">{tipoTexto[article?.type] ?? "Desconocido"}</InfoRow>
        <InfoRow label="Sesión">{article?.session?.title}</InfoRow>
        <InfoRow label="Conferencia">{article?.session?.conference?.title}</InfoRow>
        <InfoRow label="Estado">{estadoTexto[article?.status] ?? "Desconocido"}</InfoRow>
        <InfoRow label="Autor de Notificación">{article?.corresponding_author?.email}</InfoRow>
        <InfoRow label="Autores">{article?.authors?.map((author) => author?.email).join(", ")}</InfoRow>
        <InfoRow label="Abstract">{article?.abstract}</InfoRow>
        <InfoRow label="Revisiones completadas">
          {reviewCount.status === "loading" && "Cargando…"}
          {reviewCount.status === "error" && "No disponible"}
          {reviewCount.status === "success" && reviewCount.count}
        </InfoRow>
        <InfoRow label="Archivo">{mainFileName ?? "—"}</InfoRow>
        {sourceFileName && <InfoRow label="Fuentes">{sourceFileName}</InfoRow>}

        {/* Botones de Archivos */}
        {(mainFileName || sourceFileName) && (
          <ActionRow>
            {mainFileName && (
              <Button onClick={() => downloadMainFile(article.id, mainFileName)} className={botonDescarga}>
                <FileDownIcon /> Descargar Artículo
              </Button>
            )}
            {sourceFileName && (
              <Button onClick={() => downloadSourceFile(article.id, sourceFileName)} className={botonDescarga}>
                <FileDownIcon /> Descargar Fuentes
              </Button>
            )}
          </ActionRow>
        )}
      </DetailCard>

      {/* Card de Camera-ready: solo para artículos aceptados */}
      {article.status === "accepted" && (
        <DetailCard title="Camera-ready">
          {/* El archivo inicial no se repite acá: se descarga con "Descargar Artículo" de la card de arriba */}
          <InfoRow label="Archivo">{cameraReadyName ?? "Sin subir"}</InfoRow>
          <InfoRow label="Fecha de subida">
            {article.camera_ready?.uploaded_at ? new Date(article.camera_ready.uploaded_at).toLocaleDateString("es-AR") : "—"}
          </InfoRow>
          <InfoRow label="Deadline">
            {cameraReady.deadlineTexto ?? "Sin configurar"}
            {cameraReady.diasRestantes !== null && (
              <span className="text-slate-500"> ({textoDiasRestantes(cameraReady.diasRestantes).toLowerCase()})</span>
            )}
          </InfoRow>

          {currentUserId !== undefined && !esAutor && (
            <Aviso tipo="error" titulo="Sin permisos">
              Solo los autores del artículo pueden subir el camera-ready.
            </Aviso>
          )}

          {esAutor && cameraReady.estado === "sin-deadline" && (
            <Aviso tipo="warning" titulo="Todavía no hay un deadline configurado">
              Los chairs de la conferencia tienen que configurarlo antes de que puedas subir el camera-ready.
            </Aviso>
          )}

          {esAutor && cameraReady.estado === "vencido" && (
            <Aviso tipo="error" titulo="El deadline venció">
              Ya no se puede subir ni reemplazar el camera-ready.
            </Aviso>
          )}

          {((cameraReadyName && cameraReadyUrl) || puedeSubir) && (
            <ActionRow>
              {cameraReadyName && cameraReadyUrl && (
                <Button onClick={() => downloadFileByUrl(cameraReadyUrl, cameraReadyName)} className={botonDescarga}>
                  <FileDownIcon /> Descargar Camera-ready
                </Button>
              )}
              {puedeSubir && (
                <Button onClick={irCameraReadyPage} className={botonPrincipal}>
                  <UploadIcon /> {cameraReadyName ? "Reemplazar Camera-ready" : "Subir Camera-ready"}
                </Button>
              )}
            </ActionRow>
          )}
        </DetailCard>
      )}

      {/* Card de Reviews si el artículo está aceptado o rechazado
      No tiene sentido mostrar esto
      {(article.status === "accepted" || article.status === "rejected") && !loadingReviews && reviews && (
        <ReviewBox reviews={reviews} />
      )}
        */}
    </div>
  );
};

//------------------------------------------------------------
// Piezas de layout compartidas por las cards del detalle
//------------------------------------------------------------

const botonBase = "flex-1 text-white hover:text-white hover:cursor-pointer transition-all hover:shadow-md active:scale-[0.98]";
const botonDescarga = `${botonBase} bg-green-900 hover:bg-green-800`;
const botonPrincipal = `${botonBase} bg-slate-900 hover:bg-slate-700`;

function DetailCard({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white shadow-lg rounded-2xl p-6 w-full">
      <div className="text-start flex flex-col gap-2">
        <div className="flex justify-between items-center gap-2 min-h-6">
          <h2 className="text-lg font-bold italic text-slate-500">{title}</h2>
          {action}
        </div>
        <hr className="bg-slate-100" />
        {children}
      </div>
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return <p><b>{label}:</b> {children}</p>;
}

function ActionRow({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col sm:flex-row gap-2 w-full pt-2">{children}</div>;
}

function Aviso({ tipo, titulo, children }: { tipo: "error" | "warning"; titulo: string; children: React.ReactNode }) {
  const colores = tipo === "error"
    ? "border-red-300 bg-red-50 text-red-700"
    : "border-amber-300 bg-amber-50 text-amber-800";
  return (
    <div className={`rounded-md border px-3 py-2 text-sm ${colores}`}>
      <p className="font-semibold">{titulo}</p>
      <p>{children}</p>
    </div>
  );
}

export default ArticleDetail;