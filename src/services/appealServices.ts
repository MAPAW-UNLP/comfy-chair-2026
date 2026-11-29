// Grupo 3 (2026): reclamos de cuentas deshabilitadas.
import axios from 'axios'
import { axiosInstance as api } from './api'

export type AppealReason = 'motivo' | 'habilitacion' | 'otro'

// Viene anidado en la notificación del admin (notification.appeal)
export interface AccountAppeal {
  id: number
  user_id: number
  user_email: string
  user_full_name: string
  user_is_active: boolean
  reason: AppealReason
  reason_label: string
  message: string
  created_at: string
  resolved_at: string | null
  response: string
  response_sent_at: string | null
  // Deshabilitación vigente: por qué, cuándo y quién (null si no hay motivo cargado)
  disabled_reason: string | null
  disabled_at: string | null
  disabled_by: string | null
}

// Público: el usuario deshabilitado no tiene sesión. El appeal_token lo da el login (403).
export const sendAppeal = async (appealToken: string, reason: AppealReason, message: string) => {
  const response = await api.post<{ message: string; id: number }>('/user/appeal/', {
    appeal_token: appealToken,
    reason,
    message,
  })
  return response.data
}

// Admin: responde y el backend envía el email al usuario. También resuelve el reclamo.
export const respondAppeal = async (appealId: number, responseText: string) => {
  const response = await api.post<{ id: number; resolved_at: string; response_sent_at: string }>(
    `/user/appeals/${appealId}/respond/`,
    { response: responseText }
  )
  return response.data
}

// Admin: marca como resuelto sin enviar email (por ejemplo, si ya lo habilitó).
export const resolveAppeal = async (appealId: number) => {
  const response = await api.post<{ id: number; resolved_at: string }>(
    `/user/appeals/${appealId}/resolve/`
  )
  return response.data
}

export const getAppealErrorCode = (error: unknown): string | undefined =>
  axios.isAxiosError(error) ? error.response?.data?.code : undefined

export const getAppealErrorMessage = (error: unknown, fallback: string): string => {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'No se pudo conectar con el servidor.'
    if (typeof error.response.data?.error === 'string') return error.response.data.error
  }
  return fallback
}
