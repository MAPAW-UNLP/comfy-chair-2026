// Grupo 3 (2026): reclamos de cuentas deshabilitadas.
import axios from 'axios'
import { axiosInstance as api } from './api'

export type AppealReason = 'motivo' | 'habilitacion' | 'otro'

// Público: el usuario deshabilitado no tiene sesión. El appeal_token lo da el login (403).
export const sendAppeal = async (appealToken: string, reason: AppealReason, message: string) => {
  const response = await api.post<{ message: string; id: number }>('/user/appeal/', {
    appeal_token: appealToken,
    reason,
    message,
  })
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
