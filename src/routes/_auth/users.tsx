import axios from 'axios'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, useMemo, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ChevronLeft, ChevronRight, Loader2, Search, TriangleAlert, UserRoundCheck, Clock3} from 'lucide-react'
import {
  DISABLE_REASON_MAX_LENGTH,
  DISABLE_REASON_MIN_LENGTH,
  getAllUsers,
  getUserDisableCheck,
  requestChairReplacement,
  updateConferenceUserRole,
  updateUserStatus,
  type DisableCheckResponse,
  type DisableConflict,
  type UpdateConferenceUserRolePayload,
  type User,
} from '@/services/userServices'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'sonner'

export const Route = createFileRoute('/_auth/users')({
  validateSearch: (search: Record<string, unknown>): { deshabilitar?: string; usuario?: string } => ({
    deshabilitar: typeof search.deshabilitar === 'string'
      ? search.deshabilitar
      : undefined,
    // Grupo 3 (2026): abrir la lista en la página donde está este usuario (ej. desde un reclamo)
    usuario: typeof search.usuario === 'string' || typeof search.usuario === 'number'
      ? String(search.usuario)
      : undefined,
  }),
  beforeLoad: ({ context }) => {
    if (context.user.role !== 'admin') {
      throw redirect({ to: '/dashboard' })
    }
  },
  component: UsersPage,
})

interface DisableDialogState {
  user: User
  check: DisableCheckResponse
  view: 'confirm' | 'conflicts'
}

type UserStatusFilter = 'all' | 'active' | 'disabled'

const USERS_PAGE_SIZE = 6

function getRequestErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data
    if (typeof responseData?.error === 'string') return responseData.error
    if (typeof responseData?.detail === 'string') return responseData.detail
  }
  return fallback
}

function isDisableConflict(value: unknown): value is DisableConflict {
  if (typeof value !== 'object' || value === null) return false
  const conflict = value as Record<string, unknown>
  return (
    (conflict.type === 'conference' || conflict.type === 'session') &&
    typeof conflict.id === 'number' &&
    typeof conflict.title === 'string'
  )
}

function getConflictDescription(conflict: DisableConflict): string {
  if (conflict.type === 'session') {
    const conferenceDescription = conflict.conference_title
      ? ` de la conferencia "${conflict.conference_title}"`
      : ''
    return `Este usuario es el único chair de la sesión "${conflict.title}"${conferenceDescription}. Asigná un nuevo chair a esa sesión antes de deshabilitarlo.`
  }
  return `Este usuario es el único chair de la conferencia "${conflict.title}". Asigná un nuevo chair a esa conferencia antes de deshabilitarlo.`
}

// Helper function to extract initials from full name
function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0][0]?.toUpperCase() || '?'
  return (parts[0][0]?.toUpperCase() || '') + (parts[parts.length - 1][0]?.toUpperCase() || '')
}

// Generate a random color for avatar background
function getRandomColor(): string {
  const colors = [
    '#3B82F6', // blue
    '#8B5CF6', // purple
    '#EC4899', // pink
    '#F59E0B', // amber
    '#10B981', // emerald
    '#EF4444', // red
    '#06B6D4', // cyan
    '#F97316', // orange
    '#6366F1', // indigo
    '#14B8A6', // teal
    '#A855F7', // violet
    '#84CC16', // lime
  ]
  return colors[Math.floor(Math.random() * colors.length)]
}

interface UserRowProps {
  user: User
  isCurrentAdmin: boolean
  isUpdating: boolean
  isHighlighted?: boolean
  onDisable: () => void
  onEnable: () => void
  onHistory: () => void
  onShowReason: () => void
}

const HIGHLIGHT_CLASS = 'ring-2 ring-inset ring-amber-400 transition-shadow'

// Grupo 3 (2026): motivo de la deshabilitación vigente, para que el admin recuerde por qué
function getDisableDetail(user: User): string {
  return [
    user.disabled_by && `Deshabilitado por ${user.disabled_by}`,
    user.disabled_at && `el ${new Date(user.disabled_at).toLocaleDateString('es-AR')}`,
  ].filter(Boolean).join(' ')
}

function DisableReasonNote({ user, className = '' }: { user: User; className?: string }) {
  if (user.is_active || !user.disabled_reason) return null
  const detail = getDisableDetail(user)

  return (
    <div className={`text-sm ${className}`}>
      <p className="mb-1 text-xs text-slate-500">Motivo de la deshabilitación</p>
      <p className="whitespace-pre-wrap break-words text-slate-900">{user.disabled_reason}</p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </div>
  )
}

// Link chico debajo del estado: abre el motivo sin pasar por "Habilitar"
function ShowReasonButton({ user, onClick, className = '' }: { user: User; onClick: () => void; className?: string }) {
  if (user.is_active || !user.disabled_reason) return null
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block text-xs font-medium text-red-800 underline underline-offset-2 hover:text-red-950 cursor-pointer ${className}`}
    >
      Ver motivo
    </button>
  )
}

function UserRow({
  user,
  isCurrentAdmin,
  isUpdating,
  isHighlighted = false,
  onDisable,
  onEnable,
  onHistory,
  onShowReason,
}: UserRowProps) {
  const [avatarColor] = useState(() => getRandomColor())
  const initials = getInitials(user.full_name)

  return (
    <tr
      data-user-id={user.id}
      className={`border-t ${user.is_active ? 'bg-white' : 'bg-red-50/40'} ${isHighlighted ? HIGHLIGHT_CLASS : ''}`}
    >
      <td className="px-4 py-3 sm:px-5">
        <div className="flex min-w-56 items-center gap-3">
          <div
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
            style={{ backgroundColor: avatarColor }}
            aria-hidden="true"
          >
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">
              {user.full_name}{isCurrentAdmin ? ' (Tú)' : ''}
            </p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          {user.role === 'admin' && (
            <Badge className="shrink-0 border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-50">
              Administrador
            </Badge>
          )}
        </div>
      </td>
      <td className="min-w-52 px-4 py-3 text-sm text-slate-600 sm:px-5">
        {user.affiliation || 'Sin afiliación'}
      </td>
      <td className="px-4 py-3 sm:px-5">
        <span className={`inline-flex min-w-20 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${
          user.is_active
            ? 'bg-green-100 text-green-800'
            : 'bg-red-100 text-red-800'
        }`}>
          <span className={`size-1.5 rounded-full ${user.is_active ? 'bg-green-600' : 'bg-red-600'}`} />
          {user.is_active ? 'Activo' : 'Deshabilitado'}
        </span>
        <ShowReasonButton user={user} onClick={onShowReason} className="mt-1" />
      </td>
      <td className="px-4 py-3 text-right sm:px-5">
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onHistory}
            className="border-teal-300 text-teal-700"
          >
            <Clock3 className="size-4" />
            Ver actividad
          </Button>

          {isCurrentAdmin ? (
            <Button
              type="button"
              variant="outline"
              disabled
              className="min-w-28 border-slate-200 bg-slate-50 text-slate-400"
            >
              Protegida
            </Button>
          ) : (
            <Button
              type="button"
              variant={user.is_active ? 'outline' : 'default'}
              onClick={user.is_active ? onDisable : onEnable}
              disabled={isUpdating}
              className={`min-w-28 ${
                user.is_active
                  ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {isUpdating
                ? 'Procesando...'
                : user.is_active ? 'Deshabilitar' : 'Habilitar'}
            </Button>
          )}
        </div>
      </td>
    </tr>
  )
}

function UserMobileCard({
  user,
  isCurrentAdmin,
  isUpdating,
  isHighlighted = false,
  onDisable,
  onEnable,
  onHistory,
  onShowReason,
}: UserRowProps) {
  const [avatarColor] = useState(() => getRandomColor())
  const initials = getInitials(user.full_name)

  return (
    <Card data-user-id={user.id} className={`rounded-xl p-3.5 shadow-none ${isHighlighted ? HIGHLIGHT_CLASS : ''} ${
      isCurrentAdmin
        ? 'border-indigo-200 bg-white'
        : user.is_active
          ? 'border-slate-200 bg-white'
          : 'border-red-200 bg-red-50/60'
    }`}>
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className="flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
          style={{ backgroundColor: avatarColor }}
          aria-hidden="true"
        >
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-slate-900">
            {user.full_name}{isCurrentAdmin ? ' (Tú)' : ''}
          </p>
          <p className="truncate text-sm text-slate-500">{user.email}</p>
        </div>
        <Badge className={`shrink-0 border-0 bg-slate-100 text-slate-700 hover:bg-slate-100 ${
          user.role === 'admin' ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-50' : ''
        }`}>
          {user.role === 'admin' ? 'Admin' : 'Usuario'}
        </Badge>
      </div>

      <div className="mt-3 flex min-h-7 flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-sm font-semibold ${
          user.is_active
            ? 'border-green-300 bg-green-100 text-green-800'
            : 'border-red-300 bg-red-100 text-red-800'
        }`}>
          <span className={`size-2.5 rounded-full ${
            user.is_active ? 'bg-green-700' : 'bg-red-700'
          }`} />
          {user.is_active ? 'Activo' : 'Deshabilitado'}
        </span>
        <ShowReasonButton user={user} onClick={onShowReason} className="text-sm" />
        {isCurrentAdmin && (
          <span className="text-xs font-medium text-indigo-600">
            Cuenta protegida anti-bloqueo
          </span>
        )}
      </div>
      <Button
          type="button"
          variant="outline"
          onClick={onHistory}
          className="mt-3 h-12 w-full border-teal-300 text-teal-700"
        >
        <Clock3 className="size-4" />
            Ver actividad
      </Button>

      {isCurrentAdmin ? (
        <Button
          type="button"
          variant="outline"
          disabled
          className="mt-4 h-12 w-full border-slate-300 bg-slate-50 text-slate-400"
        >
          Protegida
        </Button>
      ) : (
        <Button
          type="button"
          variant={user.is_active ? 'outline' : 'default'}
          onClick={user.is_active ? onDisable : onEnable}
          disabled={isUpdating}
          className={`mt-4 h-12 w-full text-base font-semibold ${
            user.is_active
              ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {isUpdating
            ? 'Procesando...'
            : user.is_active ? 'Deshabilitar Cuenta' : 'Habilitar Cuenta'}
        </Button>
      )}
    </Card>
  )
}

// Main page component
function UsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [dialogState, setDialogState] = useState<DisableDialogState | null>(null)
  const [isCheckingDisable, setIsCheckingDisable] = useState(false)
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null)
  const [requestingSessionId, setRequestingSessionId] = useState<number | null>(null)
  const [resolvingConflictKey, setResolvingConflictKey] = useState<string | null>(null)
  const [replacementUserId, setReplacementUserId] = useState('')
  const [isSavingReplacement, setIsSavingReplacement] = useState(false)
  const { user: currentUser } = useAuth()
  const navigate = useNavigate()
  const { deshabilitar, usuario } = Route.useSearch()
  const handledReturnUserId = useRef<string | null>(null)
  const [highlightedUserId, setHighlightedUserId] = useState<number | null>(null)
  const [enableTarget, setEnableTarget] = useState<User | null>(null)
  const [reasonTarget, setReasonTarget] = useState<User | null>(null)
  const [disableReason, setDisableReason] = useState('')
  const trimmedDisableReason = disableReason.trim()
  const isDisableReasonValid =
    trimmedDisableReason.length >= DISABLE_REASON_MIN_LENGTH &&
    trimmedDisableReason.length <= DISABLE_REASON_MAX_LENGTH

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setIsLoading(true)
        setError(null)
        const data = await getAllUsers()
        setUsers(data)
      } catch (err) {
        console.error('Error fetching users:', err)
        if (axios.isAxiosError(err) && err.response?.status === 403) {
          setError('No tenés permisos para consultar la lista de usuarios.')
        } else {
          setError('Error al cargar los usuarios. Por favor, intenta nuevamente.')
        }
      } finally {
        setIsLoading(false)
      }
    }

    fetchUsers()
  }, [])

  const checkBeforeDisable = async (
    targetUser: User,
    returnedAfterResolution = false
  ) => {
    setIsCheckingDisable(true)
    setDialogState(null)
    setDisableReason('')
    setResolvingConflictKey(null)
    setReplacementUserId('')
    try {
      const check = await getUserDisableCheck(targetUser.id)
      setDialogState({
        user: targetUser,
        check,
        view: check.can_disable ? 'confirm' : 'conflicts',
      })
      if (returnedAfterResolution && check.can_disable) {
        toast.success('Conflicto resuelto. Ya podés deshabilitar a este usuario.')
      }
    } catch (err) {
      console.error('Error checking whether user can be disabled:', err)
      toast.error(getRequestErrorMessage(err, 'No se pudo comprobar si el usuario puede deshabilitarse.'))
    } finally {
      setIsCheckingDisable(false)
    }
  }

  useEffect(() => {
    if (!deshabilitar) {
      handledReturnUserId.current = null
      return
    }
    if (isLoading || handledReturnUserId.current === deshabilitar) return

    handledReturnUserId.current = deshabilitar
    const targetUser = users.find((candidate) => candidate.id === Number(deshabilitar))
    void navigate({
      to: '/users',
      search: { deshabilitar: undefined },
      replace: true,
    })
    if (!targetUser) {
      toast.error('No se encontró el usuario que estabas intentando deshabilitar.')
      return
    }
    void checkBeforeDisable(targetUser, true)
  }, [deshabilitar, isLoading, users, navigate])

  // Grupo 3 (2026): ?usuario=<id> abre la lista sin filtros, en la página de ese usuario, y lo resalta
  useEffect(() => {
    if (!usuario || isLoading) return
    void navigate({ to: '/users', search: { usuario: undefined }, replace: true })
    const index = users.findIndex((candidate) => candidate.id === Number(usuario))
    if (index === -1) {
      toast.error('No se encontró el usuario.')
      return
    }
    setSearchQuery('')
    setStatusFilter('all')
    setCurrentPage(Math.floor(index / USERS_PAGE_SIZE) + 1)
    setHighlightedUserId(users[index].id)
  }, [usuario, isLoading, users, navigate])

  useEffect(() => {
    if (highlightedUserId === null) return
    document
      .querySelectorAll(`[data-user-id="${highlightedUserId}"]`)
      .forEach((element) => {
        if ((element as HTMLElement).offsetParent !== null) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      })
    const timeout = window.setTimeout(() => setHighlightedUserId(null), 4000)
    return () => window.clearTimeout(timeout)
  }, [highlightedUserId])

  const handleDisable = async () => {
    if (!dialogState) return
    if (!isDisableReasonValid) {
      toast.error(`Escribí el motivo (entre ${DISABLE_REASON_MIN_LENGTH} y ${DISABLE_REASON_MAX_LENGTH} caracteres).`)
      return
    }
    setUpdatingUserId(dialogState.user.id)
    try {
      const response = await updateUserStatus(dialogState.user.id, false, trimmedDisableReason)
      setUsers((current) => current.map((item) =>
        item.id === response.user.id ? response.user : item
      ))
      toast.success(response.message || 'Usuario deshabilitado correctamente.')
      setDialogState(null)
    } catch (err) {
      console.error('Error disabling user:', err)
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        const responseConflicts: unknown = err.response.data?.conflicts
        if (
          Array.isArray(responseConflicts) &&
          responseConflicts.every(isDisableConflict)
        ) {
          setDialogState({
            ...dialogState,
            check: {
              ...dialogState.check,
              can_disable: false,
              conflicts: responseConflicts,
            },
            view: 'conflicts',
          })
          return
        }
      }
      toast.error(getRequestErrorMessage(err, 'No se pudo deshabilitar al usuario.'))
    } finally {
      setUpdatingUserId(null)
    }
  }

  const handleEnable = async (targetUser: User) => {
    setUpdatingUserId(targetUser.id)
    try {
      const response = await updateUserStatus(targetUser.id, true)
      setUsers((current) => current.map((item) =>
        item.id === response.user.id ? response.user : item
      ))
      toast.success(response.message || 'Usuario habilitado correctamente.')
      setEnableTarget(null)
    } catch (err) {
      console.error('Error enabling user:', err)
      toast.error(getRequestErrorMessage(err, 'No se pudo habilitar al usuario.'))
    } finally {
      setUpdatingUserId(null)
    }
  }

  const handleRequestChairReplacement = async (conflict: DisableConflict) => {
    if (!dialogState || conflict.type !== 'session') return

    setRequestingSessionId(conflict.id)
    try {
      const response = await requestChairReplacement(dialogState.user.id, conflict.id)
      const notifiedChairs = response.notified_chairs.join(', ')
      toast.success(
        conflict.pending_request
          ? 'Ya había una solicitud pendiente para reemplazar al chair.'
          : notifiedChairs
            ? `Solicitud enviada a: ${notifiedChairs}.`
            : 'Solicitud de reemplazo enviada.'
      )

      try {
        const refreshedCheck = await getUserDisableCheck(dialogState.user.id)
        setDialogState({
          user: dialogState.user,
          check: refreshedCheck,
          view: refreshedCheck.can_disable ? 'confirm' : 'conflicts',
        })
      } catch (refreshError) {
        console.error('Error refreshing disable conflicts after request:', refreshError)
        toast.error(
          getRequestErrorMessage(
            refreshError,
            'La solicitud se envió, pero no se pudo actualizar el estado de los conflictos.'
          )
        )
      }
    } catch (err) {
      console.error('Error requesting a chair replacement:', err)
      toast.error(
        getRequestErrorMessage(err, 'No se pudo solicitar el reemplazo del chair.')
      )
    } finally {
      setRequestingSessionId(null)
    }
  }

  const getConflictKey = (conflict: DisableConflict) => `${conflict.type}-${conflict.id}`

  const replacementCandidates = useMemo(() => {
    if (!dialogState) return []
    return users
      .filter(
        (candidate) =>
          candidate.role === 'user' &&
          candidate.is_active !== false &&
          candidate.id !== dialogState.user.id
      )
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'es'))
  }, [users, dialogState])

  const handleToggleResolveConflict = (conflict: DisableConflict) => {
    const key = getConflictKey(conflict)
    if (resolvingConflictKey === key) {
      setResolvingConflictKey(null)
      setReplacementUserId('')
      return
    }
    setResolvingConflictKey(key)
    setReplacementUserId('')
  }

  const handleReplaceConflictChair = async (conflict: DisableConflict) => {
    if (!dialogState || !replacementUserId) return
    const conferenceId =
      conflict.type === 'conference' ? conflict.id : conflict.conference_id

    if (!conferenceId) {
      toast.error('No se encontró la conferencia asociada a este conflicto.')
      return
    }

    const replacementId = Number(replacementUserId)
    const addPayload: UpdateConferenceUserRolePayload = {
      role: conflict.type === 'session' ? 'session_chair' : 'conference_chair',
      action: 'add',
      ...(conflict.type === 'session' ? { session_id: conflict.id } : {}),
    }
    const removePayload: UpdateConferenceUserRolePayload = {
      ...addPayload,
      action: 'remove',
    }

    setIsSavingReplacement(true)
    try {
      await updateConferenceUserRole(conferenceId, replacementId, addPayload)
      try {
        await updateConferenceUserRole(conferenceId, dialogState.user.id, removePayload)
        toast.success('Se asignó el chair reemplazante y se quitó el anterior.')
      } catch (removeErr) {
        console.error('Replacement assigned, but removing previous chair failed:', removeErr)
        toast.error(
          `El nuevo chair quedó asignado, pero no se pudo quitar el anterior: ${getRequestErrorMessage(
            removeErr,
            'Ocurrió un error al quitar el rol anterior.'
          )}`
        )
      }

      setResolvingConflictKey(null)
      setReplacementUserId('')

      try {
        const refreshedCheck = await getUserDisableCheck(dialogState.user.id)
        setDialogState({
          user: dialogState.user,
          check: refreshedCheck,
          view: refreshedCheck.can_disable ? 'confirm' : 'conflicts',
        })
        if (refreshedCheck.can_disable) {
          toast.success('Conflicto resuelto. Ya podés deshabilitar a este usuario.')
        }
      } catch (refreshError) {
        console.error('Error refreshing disable conflicts after replacement:', refreshError)
        toast.error(
          getRequestErrorMessage(
            refreshError,
            'Se asignó el nuevo chair, pero no se pudo actualizar el estado de los conflictos.'
          )
        )
      }
    } catch (err) {
      console.error('Error assigning replacement chair:', err)
      toast.error(
        getRequestErrorMessage(err, 'No se pudo asignar el chair reemplazante.')
      )
    } finally {
      setIsSavingReplacement(false)
    }
  }

  // Apply search and status filters to the loaded admin user list.
  const filteredUsers = useMemo(() => {
    const query = searchQuery.toLowerCase().trim()
    return users.filter((user) => {
      const matchesQuery = !query || [
        user.full_name,
        user.email,
        user.affiliation || '',
        user.role === 'admin' ? 'administrador' : 'usuario',
      ].some((value) => value.toLowerCase().includes(query))
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && user.is_active) ||
        (statusFilter === 'disabled' && !user.is_active)

      return matchesQuery && matchesStatus
    })
  }, [users, searchQuery, statusFilter])

  const activeUsersCount = users.filter((user) => user.is_active).length
  const disabledUsersCount = users.length - activeUsersCount
  const pageSize = USERS_PAGE_SIZE
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize))
  const visiblePage = Math.min(currentPage, pageCount)
  const paginatedUsers = filteredUsers.slice(
    (visiblePage - 1) * pageSize,
    visiblePage * pageSize
  )

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="text-center">
          <p className="text-lg text-muted-foreground">Cargando usuarios...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="text-destructive">Error</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-3">
        <Card className="rounded-xl border-slate-200 shadow-none">
          <CardHeader className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="space-y-1.5">
                <CardTitle className="text-xl font-bold leading-tight text-slate-900">
                Administración y Control de Usuarios
                </CardTitle>
              <p className="text-xs leading-relaxed text-slate-500">
                Gestioná el estado de las cuentas sin eliminar sus artículos, revisiones ni datos históricos.
              </p>
            </div>
          </CardHeader>
        </Card>

        <Card className="rounded-xl border-slate-200 shadow-none">
          <div className="flex flex-col gap-2 p-2 md:flex-row md:items-center">
            <div className="relative w-full md:max-w-[280px]">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                placeholder="Buscar por nombre, email o institución..."
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value)
                  setCurrentPage(1)
                }}
                className="h-10 border-slate-300 bg-slate-50 pl-9 text-base md:h-8 md:text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                aria-pressed={statusFilter === 'all'}
                onClick={() => { setStatusFilter('all'); setCurrentPage(1) }}
                className={statusFilter === 'all'
                  ? 'rounded-full bg-slate-900 px-4 text-white hover:bg-slate-800'
                  : 'rounded-full bg-slate-100 px-4 text-slate-700 hover:bg-slate-200'}
              >
                Todos ({users.length})
              </Button>
              <Button
                type="button"
                size="sm"
                aria-pressed={statusFilter === 'active'}
                onClick={() => { setStatusFilter('active'); setCurrentPage(1) }}
                className={statusFilter === 'active'
                  ? 'rounded-full border border-green-300 bg-green-100 px-4 text-green-800 hover:bg-green-200'
                  : 'rounded-full border border-green-200 bg-green-50 px-4 text-green-700 hover:bg-green-100'}
              >
                <span className="size-2 rounded-full bg-green-600" />
                Activos ({activeUsersCount})
              </Button>
              <Button
                type="button"
                size="sm"
                aria-pressed={statusFilter === 'disabled'}
                onClick={() => { setStatusFilter('disabled'); setCurrentPage(1) }}
                className={statusFilter === 'disabled'
                  ? 'rounded-full border border-red-300 bg-red-100 px-4 text-red-800 hover:bg-red-200'
                  : 'rounded-full border border-red-200 bg-red-50 px-4 text-red-700 hover:bg-red-100'}
              >
                <span className="size-2 rounded-full bg-red-600" />
                Deshabilitados ({disabledUsersCount})
              </Button>
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden rounded-xl border-slate-200 shadow-none">
          {users.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No se encontraron usuarios registrados.
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No hay usuarios que coincidan con la búsqueda o el filtro seleccionado.
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 sm:px-5">Participante / Correo</th>
                      <th className="px-4 py-3 sm:px-5">Afiliación institucional</th>
                      <th className="px-4 py-3 sm:px-5">Estado de acceso</th>
                      <th className="px-4 py-3 text-right sm:px-5">Acción operativa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedUsers.map((listedUser) => (
                      <UserRow
                        key={listedUser.id}
                        user={listedUser}
                        isCurrentAdmin={String(listedUser.id) === String(currentUser?.id)}
                        isUpdating={updatingUserId === listedUser.id}
                        isHighlighted={highlightedUserId === listedUser.id}
                        onDisable={() => void checkBeforeDisable(listedUser)}
                        onEnable={() => setEnableTarget(listedUser)}
                        onHistory={() =>
                          void navigate({
                            to: '/activity/$userId',
                            params: { userId: String(listedUser.id) },
                          })
                        }
                        onShowReason={() => setReasonTarget(listedUser)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-4 p-3 md:hidden">
                {paginatedUsers.map((listedUser) => (
                  <UserMobileCard
                    key={listedUser.id}
                    user={listedUser}
                    isCurrentAdmin={String(listedUser.id) === String(currentUser?.id)}
                    isUpdating={updatingUserId === listedUser.id}
                    isHighlighted={highlightedUserId === listedUser.id}
                    onDisable={() => void checkBeforeDisable(listedUser)}
                    onEnable={() => setEnableTarget(listedUser)}
                    onHistory={() =>
                      void navigate({
                        to: '/activity/$userId',
                        params: { userId: String(listedUser.id) },
                      })
                    }
                    onShowReason={() => setReasonTarget(listedUser)}
                  />
                ))}
              </div>

              <div className="flex flex-col gap-3 border-t bg-slate-50 px-3 py-3 text-xs text-slate-500 sm:px-5 md:flex-row md:items-center md:justify-between">
                <p className="text-center md:text-left">
                  Mostrando {(visiblePage - 1) * pageSize + 1}–{Math.min(visiblePage * pageSize, filteredUsers.length)} de {filteredUsers.length} usuarios
                  {' '}• {activeUsersCount} activos, {disabledUsersCount} deshabilitados
                </p>
                <nav aria-label="Paginación de usuarios" className="flex flex-wrap items-center justify-center gap-0.5 md:justify-end md:gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={visiblePage === 1}
                    onClick={() => setCurrentPage(visiblePage - 1)}
                    className="text-slate-600"
                  >
                    <ChevronLeft className="size-3" />
                    Anterior
                  </Button>
                  {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
                    <Button
                      key={page}
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-current={visiblePage === page ? 'page' : undefined}
                      onClick={() => setCurrentPage(page)}
                      className={visiblePage === page
                        ? 'min-w-8 bg-slate-200 px-2 text-slate-900'
                        : 'min-w-8 px-2 text-slate-600'}
                    >
                      {page}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={visiblePage === pageCount}
                    onClick={() => setCurrentPage(visiblePage + 1)}
                    className="text-slate-600"
                  >
                    Siguiente
                    <ChevronRight className="size-3" />
                  </Button>
                </nav>
              </div>
            </>
          )}
        </Card>
      </div>

      <Dialog
        open={dialogState !== null || isCheckingDisable}
        onOpenChange={(open) => {
          if (!open && updatingUserId === null && !isSavingReplacement) {
            setDialogState(null)
            setResolvingConflictKey(null)
            setReplacementUserId('')
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90dvh] overflow-y-auto p-4 sm:max-w-xl sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-start gap-2 text-base leading-snug sm:text-lg">
              {dialogState?.view === 'conflicts'
                ? 'No se puede deshabilitar todavía'
                : dialogState
                  ? (
                    <>
                      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-700" />
                      <span>
                        ¿Deshabilitar la cuenta de {dialogState.user.full_name}? ({dialogState.user.email})
                      </span>
                    </>
                  )
                  : 'Deshabilitar usuario'}
            </DialogTitle>
            {isCheckingDisable ? (
              <DialogDescription>
                Comprobando si hay conflictos...
              </DialogDescription>
            ) : dialogState && (
              <DialogDescription>
                {dialogState.view === 'confirm'
                  ? (
                    <>
                      Esta acción suspenderá el acceso del usuario a la plataforma de inmediato.
                      Si tiene una sesión iniciada, se cerrará automáticamente.
                    </>
                  )
                  : 'Resolvé los conflictos siguientes antes de deshabilitar esta cuenta.'}
              </DialogDescription>
            )}
          </DialogHeader>

          {dialogState?.view === 'confirm' && (
            <div className="space-y-4 text-sm">
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
                <ul className="list-disc space-y-1 pl-4 leading-snug">
                  <li>La cuenta permanecerá en la base de datos sin pérdida de artículos ni dictámenes.</li>
                  <li>El usuario verá un mensaje de cuenta suspendida si intenta iniciar sesión.</li>
                  <li>Puedes revertir esta acción y rehabilitar la cuenta en cualquier momento.</li>
                </ul>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="disable-reason">Motivo de la deshabilitación</Label>
                <Textarea
                  id="disable-reason"
                  rows={3}
                  maxLength={DISABLE_REASON_MAX_LENGTH}
                  placeholder="Ej: cuenta duplicada, uso indebido de la plataforma..."
                  className="border-gray-400"
                  value={disableReason}
                  onChange={(event) => setDisableReason(event.target.value)}
                  disabled={updatingUserId !== null}
                />
                <p className="text-right text-xs text-slate-500">
                  {disableReason.length}/{DISABLE_REASON_MAX_LENGTH}
                </p>
              </div>
              {dialogState.check.chair_removals.length > 0 && (
                <section>
                  <p className="font-semibold">También se lo quitará como chair de:</p>
                  <ul className="list-disc pl-5">
                    {dialogState.check.chair_removals.map((item) => (
                      <li key={`${item.type}-${item.id}`}>
                        {item.type === 'session' ? 'Sesión' : 'Conferencia'}: {item.title}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {dialogState.check.pending_reviews.length > 0 && (
                <section>
                  <p className="font-semibold">Tiene revisiones pendientes en:</p>
                  <ul className="list-disc pl-5">
                    {dialogState.check.pending_reviews.map((item) => (
                      <li key={item.session_id}>
                        {item.session_title} → {item.articles.map((article) => article.title).join(', ')}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2">
                    Se notificará a los chairs para que las reasignen.
                  </p>
                </section>
              )}
            </div>
          )}

          {dialogState?.view === 'conflicts' && (
            <div className="max-h-[60dvh] space-y-3 overflow-y-auto overscroll-contain pr-1">
              {dialogState.check.conflicts.map((conflict) => {
                const conflictKey = getConflictKey(conflict)
                const isResolvingThis =
                  conflict.type === 'conference' && resolvingConflictKey === conflictKey
                return (
                  <div
                    key={conflictKey}
                    className="rounded-lg border p-3.5"
                  >
                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="break-words text-sm leading-relaxed">
                        {getConflictDescription(conflict)}
                      </p>
                      <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
                        {conflict.type === 'session' ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void handleRequestChairReplacement(conflict)}
                              disabled={
                                requestingSessionId !== null ||
                                isSavingReplacement ||
                                !conflict.can_request_conference_chair ||
                                Boolean(conflict.pending_request)
                              }
                              className="w-full"
                            >
                              {requestingSessionId === conflict.id
                                ? 'Enviando solicitud...'
                                : conflict.pending_request
                                  ? 'Solicitud pendiente'
                                  : 'Solicitar reemplazo'}
                            </Button>
                            {!conflict.can_request_conference_chair && !conflict.pending_request && (
                              <p className="text-xs text-muted-foreground">
                                No hay chairs activos de la conferencia para recibir la solicitud.
                              </p>
                            )}
                          </>
                        ) : (
                          <Button
                            type="button"
                            variant={isResolvingThis ? 'secondary' : 'outline'}
                            onClick={() => handleToggleResolveConflict(conflict)}
                            disabled={requestingSessionId !== null || isSavingReplacement}
                            className="w-full shrink-0 sm:w-auto"
                          >
                            Resolver
                          </Button>
                        )}
                      </div>
                    </div>

                    {isResolvingThis && (
                      <div
                        role="alert"
                        className="mt-3 rounded-lg border-2 border-amber-400 bg-amber-50 p-4 animate-in fade-in-0 slide-in-from-top-1 duration-200"
                      >
                        <div className="mb-3 flex items-start gap-2">
                          <UserRoundCheck className="mt-0.5 size-5 shrink-0 text-amber-800" />
                          <div>
                            <h4 className="font-semibold text-amber-950">
                              Asigná un chair reemplazante
                            </h4>
                            <p className="text-sm text-amber-900">
                              No se puede deshabilitar a {dialogState.user.full_name} porque es el único chair activo de la conferencia “{conflict.title}”. Elegí primero a quién asignar como chair.
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Select
                            value={replacementUserId}
                            onValueChange={setReplacementUserId}
                            disabled={isSavingReplacement || replacementCandidates.length === 0}
                          >
                            <SelectTrigger className="w-full bg-white">
                              <SelectValue placeholder="Seleccioná un reemplazante" />
                            </SelectTrigger>
                            <SelectContent>
                              {replacementCandidates.map((candidate) => (
                                <SelectItem key={candidate.id} value={String(candidate.id)}>
                                  {candidate.full_name} ({candidate.email})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            disabled={isSavingReplacement || !replacementUserId}
                            onClick={() => void handleReplaceConflictChair(conflict)}
                          >
                            {isSavingReplacement && <Loader2 className="size-4 animate-spin" />}
                            Asignar y quitar anterior
                          </Button>
                        </div>
                        {replacementCandidates.length === 0 && (
                          <p className="mt-2 text-sm text-amber-900">
                            No hay otros usuarios habilitados disponibles para asignar como chair.
                          </p>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isSavingReplacement}
                          onClick={() => {
                            setResolvingConflictKey(null)
                            setReplacementUserId('')
                          }}
                          className="mt-2"
                        >
                          Cancelar resolución
                        </Button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <DialogFooter>
            {dialogState?.view === 'confirm' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogState(null)}
                  disabled={updatingUserId !== null}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void handleDisable()}
                  disabled={updatingUserId !== null || !isDisableReasonValid}
                >
                  {updatingUserId === dialogState.user.id
                    ? 'Deshabilitando...'
                    : 'Deshabilitar'}
                </Button>
              </>
            ) : dialogState?.view === 'conflicts' ? (
              <Button
                type="button"
                onClick={() => setDialogState(null)}
              >
                Cerrar
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Grupo 3 (2026): ver el motivo de la deshabilitación sin pasar por "Habilitar" */}
      <Dialog open={reasonTarget !== null} onOpenChange={(open) => !open && setReasonTarget(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] p-4 sm:max-w-sm sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base leading-snug">
              {reasonTarget?.full_name}
            </DialogTitle>
            <DialogDescription>{reasonTarget?.email}</DialogDescription>
          </DialogHeader>
          {reasonTarget && (
            <DisableReasonNote user={reasonTarget} className="rounded-md border border-slate-200 bg-slate-50 p-3" />
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReasonTarget(null)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Grupo 3 (2026): confirmación para habilitar (incluye el aviso de que no recupera sus roles) */}
      <Dialog
        open={enableTarget !== null}
        onOpenChange={(open) => {
          if (!open && updatingUserId === null) setEnableTarget(null)
        }}
      >
        <DialogContent className="w-[calc(100vw-1.5rem)] p-4 sm:max-w-md sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-base leading-snug sm:text-lg">
              ¿Habilitar la cuenta de {enableTarget?.full_name}? ({enableTarget?.email})
            </DialogTitle>
            <DialogDescription>
              Va a poder volver a iniciar sesión.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <p>
              La habilitación no recupera sus roles de chair; volvé a asignarlos si corresponde.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEnableTarget(null)}
              disabled={updatingUserId !== null}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => enableTarget && void handleEnable(enableTarget)}
              disabled={updatingUserId !== null}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {enableTarget && updatingUserId === enableTarget.id
                ? 'Habilitando...'
                : 'Habilitar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
