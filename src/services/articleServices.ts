
// -------------------------------------------------------------------------------------- 
//
// Grupo 1 - Servicios relacionados a la app users (alta, baja y modificación).
// También fue modificado por otros grupos para adaptarse a sus necesidades.
//
// -------------------------------------------------------------------------------------- 

import { axiosInstance as api } from './api';
import axios from 'axios';
import type { User } from '@/services/userServices';
import type { Session } from '@/services/sessionServices';
import { AxiosError } from 'axios';

export type Type = "regular" | "poster";

export type Status = "draft" | "reception" | "bidding" | "assignment" | "review" | "selection" | "accepted" | "rejected";

export type EventTypeChoices =
  | 'draft_created'
  | 'submitted'
  | 'article_edited'
  | 'reviewer_assigned'
  | 'review_draft_saved'
  | 'review_received'
  | 'review_updated'
  | 'final_verdict'
  | "camera_ready_uploaded";


export type VerdictStatus = 'accepted' | 'rejected';

export interface ArticleHistoryActor {
  id: number;
  full_name: string;
  email: string;
}

export interface ArticleHistoryItem {
  event_type: EventTypeChoices;
  created_at: string;
  verdict?: VerdictStatus;
  created_by: ArticleHistoryActor | null;
  reviewed_by: ArticleHistoryActor | null;
}

export interface ArticleSource {
  id: number;
  filename: string;
}

// Registro de la tabla ArticleFile que representa el camera-ready vigente de un
// artículo, tal como lo expone el GET de /api/article/{id}/ (ya resuelto, con
// filename y uploaded_at propios: no hay que parsearlos de la URL).
export interface ArticleCameraReadyFile {
  id: number;
  filename: string;
  file: string; // URL del archivo
  uploaded_at: string;
}

export interface Article {
  id: number;
  title: string;
  main_file: File;
  status: Status;
  type: Type;
  abstract: string;
  source_file?: File | null;
  sources?: ArticleSource[];
  authors: User[];
  corresponding_author: User | null;
  session: Session | null;
  // Camera-ready: null si todavía no se subió. camera_ready_start/camera_ready_end
  // salen resueltos de la conferencia (Conference.camera_ready_start/end), no hay
  // que ir a buscarlos a session.conference.
  camera_ready?: ArticleCameraReadyFile | null;
  camera_ready_start?: string | null;
  camera_ready_end?: string | null;

  // Cantidad de revisores asignados y revisiones completadas
  assigned_reviewers?: number;
  completed_reviews?: number;
  // Promedio de puntuación de las revisiones publicadas
  average_score?: number | null;
}

export class ApiError extends Error {
  status: number;
  errors: Record<string, string[]>;
  code?: string;

  constructor(message: string, status: number, errors: Record<string, string[]> = {}, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.code = code;
  }
}

// El back devuelve los errores 400 en dos formatos: { errors: { campo: ["msg"] } } al
// crear/editar y { campo: "msg" } en submit. Los mensajes generales vienen en "detail".
function toApiError(err: any): Error {
  const data = err?.response?.data;
  if (!data) return err;

  const raw = data.errors ?? data;
  const errors: Record<string, string[]> = {};
  if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([key, value]) => {
      errors[key] = Array.isArray(value) ? value.map(String) : [String(value)];
    });
  }

  const message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data);
  return new ApiError(message, err.response.status, errors, typeof data.code === 'string' ? data.code : undefined);
}

export const isSubmissionPeriodClosed = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 403 && error.code === 'submission_period_closed';

export interface SubmissionStatus {
  session_id: number;
  submission_open: boolean;
  submission_start: string | null;
  /** Exclusive UTC boundary, sourced from Conference.submission_end. */
  submission_deadline: string | null;
}

export async function getSubmissionStatus(sessionId: number, signal?: AbortSignal): Promise<SubmissionStatus> {
  const response = await api.get<SubmissionStatus>('/api/article/submission-status/', {
    params: { session_id: sessionId },
    signal,
  });
  return response.data;
}

export interface ArticleNew {
  title: string;
  main_file: File | null;
  status: string | null;
  type: string | null;
  abstract: string;
  source_file?: File[] | null;
  authors: number[];
  corresponding_author: number | null;
  session: number | null;
}

export interface ArticleUpdate {
  title?: string;
  main_file?: File | null;
  source_file?: File[] | null;
  status?: string | null;
  type?: string | null;
  abstract?: string;
  authors?: number[];
  corresponding_author?: number | null;
  session?: number | null;
}

export interface ArticleHistory {
  event_type: EventTypeChoices;
  metadata: Record<string, unknown>;
  created_at: Date;
  article: Article;
  created_by: User | null;
  reviewed_by: User | null;
}

function normalizeArticleShape(raw: any): Article {
  return {
    id: Number(raw?.id),
    title: raw?.title ?? raw?.titulo ?? 'Sin título',
    main_file: (raw?.main_file as unknown as File) ?? (null as unknown as File),
    status: (raw?.status as Status) ?? ('reception' as Status),
    type: raw?.type ?? null,
    abstract: raw?.abstract ?? '',
    source_file: (raw?.source_file as unknown as File) ?? null,
    sources: (raw?.sources as ArticleSource[]) ?? [],
    authors: (raw?.authors as User[]) ?? [],
    corresponding_author: (raw?.corresponding_author as User) ?? null,
    session: (raw?.session as Session) ?? null,
    camera_ready: (raw?.camera_ready as ArticleCameraReadyFile) ?? null,
    camera_ready_start: raw?.camera_ready_start ?? null,
    camera_ready_end: raw?.camera_ready_end ?? null,

    assigned_reviewers: Number(raw?.assigned_reviewers ?? 0),
    completed_reviews: Number(raw?.completed_reviews ?? 0),
    average_score: raw?.average_score != null ? Number(raw.average_score) : null,
  };
}

//------------------------------------------------------------
// GRUPO 1 - Buscar Articulo por ID
//------------------------------------------------------------
export const getArticleById = async (id: number): Promise<Article> => {
  const res = await api.get(`/api/article/${id}/`);
  if (!res.status || res.status >= 400) throw new Error("Error al obtener el artículo");
  return res.data;
};

//------------------------------------------------------------
// GRUPO 1 - Listar Articulos por ID de conferencia
//------------------------------------------------------------
export const getArticlesByConferenceId = async (conferenceId: number): Promise<Article[]> => {
  const response = await api.get(`/api/article/getArticlesByConferenceId/${conferenceId}`);
  const articles: Article[] = response.data;
  return articles;
};

//------------------------------------------------------------
// GRUPO 1 - Alta de Articulos
//------------------------------------------------------------
export async function createArticle(newArticle: ArticleNew) {
  if (newArticle.main_file && !(newArticle.main_file instanceof Blob)) {
    console.error("❌ ERROR: El main_file no es un archivo válido:", newArticle.main_file);
    throw new Error("El archivo principal está vacío o mal capturado en el formulario (no es tipo File).");
  }

  const formData = new FormData();

  formData.append('title', newArticle.title);
  formData.append('type', newArticle.type || "regular");
  formData.append('abstract', newArticle.abstract || "");
  formData.append('status', newArticle.status || "reception");
  
  if (newArticle.corresponding_author) {
    formData.append('corresponding_author_id', String(newArticle.corresponding_author));
  }
  
  if (newArticle.session) {
    formData.append('session_id', String(newArticle.session));
  }

  if (newArticle.authors && newArticle.authors.length > 0) {
    newArticle.authors.forEach(authorId => {
      formData.append('authors_ids', String(authorId));
    });
  }

  if (newArticle.main_file) {
    formData.append('main_file', newArticle.main_file);
  }

  if (newArticle.source_file && newArticle.source_file.length > 0) {
    newArticle.source_file.forEach(file => {
      if (file instanceof Blob) {
        formData.append('sources', file);
      } else {
        console.warn("⚠️ Un archivo source no es válido y no se envió:", file);
      }
    });
  }

  try {
    console.log("Enviando FormData del artículo...");

    for (const pair of formData.entries()) {
      console.log(`- ${pair[0]}:`, pair[1]);
    }

    const res = await api.post(`/api/article/`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    return normalizeArticleShape(res.data);
  } catch (err: any) {
    throw toApiError(err);
  }
}

//------------------------------------------------------------
// GRUPO 1 - Edición de Articulos
//------------------------------------------------------------
export async function updateArticle(id: number, updated: ArticleUpdate) {
  const formData = new FormData();

  if (updated.title !== undefined) formData.append('title', updated.title as string);
  if (updated.main_file !== undefined && updated.main_file !== null) formData.append('main_file', updated.main_file);

  if (updated.source_file !== undefined) {
    if (updated.source_file === null) {
      formData.append('source_file', '');
    } else {
      updated.source_file.forEach((file) => formData.append('sources', file));
    }
  }

  if (updated.status !== undefined) formData.append('status', updated.status ?? '');
  if (updated.type !== undefined) formData.append('type', updated.type ?? '');
  if (updated.abstract !== undefined) formData.append('abstract', updated.abstract ?? '');
  if (updated.corresponding_author !== undefined) formData.append('corresponding_author_id', String(updated.corresponding_author ?? ''));
  if (updated.session !== undefined) formData.append('session_id', String(updated.session ?? ''));

  if (updated.authors && Array.isArray(updated.authors)) {
    updated.authors.forEach((a) => formData.append('authors_ids', String(a)));
  }

  try {
    const res = await api.patch(`/api/article/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return normalizeArticleShape(res.data);
  } catch (err: any) {
    throw toApiError(err);
  }
}

//------------------------------------------------------------
// GRUPO 2 - Enviar un borrador (draft -> reception)
//------------------------------------------------------------
export async function submitArticle(id: number): Promise<Article> {
  try {
    const res = await api.post(`/api/article/${id}/submit/`);
    return normalizeArticleShape(res.data);
  } catch (err: any) {
    throw toApiError(err);
  }
}

//------------------------------------------------------------
// GRUPO 1 - Eliminar Artículo por ID
//------------------------------------------------------------
export const deleteArticle = async (id: number): Promise<void> => {
  try {
    const res = await api.delete(`/api/article/${id}/`);

    if (!res.status || res.status >= 400) {
      throw new Error("Error al eliminar el artículo");
    }
  } catch (err: any) {
    if (err.response?.data) {
      throw new Error(JSON.stringify(err.response.data));
    }
    throw err;
  }
};

//------------------------------------------------------------
// GRUPO 1 - Descargar archivo principal del artículo
//------------------------------------------------------------
export async function downloadMainFile(articleId: number, fileName: string) {
  const res = await api.get(`/api/article/${articleId}/download_main/`, {
    responseType: "blob",
  });

  if (res.status !== 200) {
    throw new Error("No se pudo descargar el archivo principal.");
  }

  const url = window.URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "archivo";
  link.click();
  window.URL.revokeObjectURL(url);
}

//------------------------------------------------------------
// Descargar un archivo por URL directa (sin pasar por un endpoint de la API).
// El camera-ready no tiene endpoint de descarga propio: el back expone la URL
// del archivo (camera_ready.file) en el GET del artículo, igual que main_file.
// Se baja con axios (blob) y no con un <a href> directo porque el middleware JWT
// del back también protege /media/: sin el header Authorization responde 401.
//------------------------------------------------------------
export async function downloadFileByUrl(url: string, fileName: string) {
  const res = await api.get(url, { responseType: "blob" });

  const blobUrl = window.URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName || "archivo";
  link.click();
  window.URL.revokeObjectURL(blobUrl);
}

//------------------------------------------------------------
// GRUPO 1 - Descargar archivo de fuentes del artículo
//------------------------------------------------------------
export async function downloadSourceFile(articleId: number, fileName: string) {
  const res = await api.get(`/api/article/${articleId}/download_source/`, {
    responseType: "blob",
  });

  if (res.status !== 200) {
    throw new Error("No se pudo descargar el archivo de fuentes.");
  }

  const url = window.URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "fuentes";
  link.click();
  window.URL.revokeObjectURL(url);
}

//------------------------------------------------------------
// GRUPO 1 - Verificar si ya existe una solicitud de baja para este artículo
//------------------------------------------------------------
export const checkDeletionRequestExists = async (articleId: number): Promise<boolean> => {
  try {
    const res = await api.get(`/api/article-deletion-request/exists/${articleId}`);
    return res.data.exists;
  } catch (err) {
    console.error("Error al verificar solicitud de baja:", err);
    return false;
  }
};

// GRUPO 3 - Obtener artículo por ID de sesión
export const getArticleBySessionId = async (id: number): Promise<Article[]> => {
  console.log('Obteniendo artículos para la sesión con ID:', id);
  const res = await api.get(`/api/article/getArticlesBySessionId/${id}/`);
  if (!res.status || res.status >= 400) throw new Error("Error al obtener los artículos");
  return res.data;
};

// Usado por el grupo 1 en el sprint 1. Se deja por si es usado por otro grupo.
export const getAllArticles = async (): Promise<Article[]> => {
  const response = await api.get('/api/article');
  return response.data;
};

//------------------------------------------------------------
// Subida del archivo camera-ready (autor, artículo accepted, dentro del deadline).
// Devuelve el registro ArticleFile recién creado (201), no el Article completo:
// para reflejar el artículo actualizado hay que volver a pedirlo con getArticleById.
//------------------------------------------------------------
export async function uploadCameraReady(
  articleId: number,
  file: File,
  onProgress?: (percent: number) => void
): Promise<ArticleCameraReadyFile> {
  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await api.post(`/api/article/${articleId}/camera_ready/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (!onProgress || !event.total) return;
        onProgress(Math.round((event.loaded / event.total) * 100));
      },
    });
    return res.data;
  } catch (err: any) {
    throw toApiError(err);
  }
}

//Usado por el grupo 4 en el sprint 1. Se utilizar para el historial de los articulos
export class ArticleHistoryError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ArticleHistoryError';
  }
}

export async function getArticleHistory(
  articleId: number
): Promise<ArticleHistoryItem[]> {
  try {
    const res = await api.get<ArticleHistoryItem[]>(`/api/article/${articleId}/history/`);
    return res.data;
  } catch (err: any) {
    if (axios.isAxiosError(err)) {
      const detail = err.response?.data?.detail;
      const message = typeof detail === 'string' ? detail : 'Error al obtener el historial del artículo.';
      throw new ArticleHistoryError(message, err.response?.status);
    }
    throw err;
  }
}
