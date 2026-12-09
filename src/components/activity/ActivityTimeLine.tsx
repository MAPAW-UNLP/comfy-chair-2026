import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Link, useParams } from '@tanstack/react-router'
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  Gavel,
  Pencil,
  Search,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  getGlobalActivity,
  getUserActivity,
  type ActivityCategory,
  type UserActivityEvent,
  type UserActivityResponse,
} from '@/services/userServices'

interface ActivityTimelineProps {
  userId?: number
  compact?: boolean
  backToUsers?: boolean
  /** Datos del usuario (opcional). Se usan si la API no devuelve `user`. */
  user?: ActivityUser
}

interface EventGroup {
  key: string
  label: string
  events: ActivityEvent[]
}

interface ConferenceOption {
  id: number
  title: string
}

interface SessionOption {
  id: number
  title: string
  conferenceId?: number
}

/* Campos extra que el backend debería enviar (todos opcionales). */
type ActivityEvent = UserActivityEvent & {
  description?: string | null
  review?: { id: number } | null
  article: { id?: number; type?: string | null; status?: string | null }
  conference?: { id?: number } | null
  reviewed_by?: { id?: number; full_name?: string | null } | null
}

type ActivityUser = NonNullable<UserActivityResponse['user']> & {
  roles?: string[]
  last_activity_at?: string | null
  active_conferences?: Array<{ id: number; title: string }>
}

type Tone = 'green' | 'amber' | 'cyan' | 'slate' | 'violet'

const PAGE_SIZE = 5

const periods = [
  { value: 7, label: 'Últimos 7 días' },
  { value: 30, label: 'Últimos 30 días' },
  { value: 90, label: 'Últimos 90 días' },
  { value: 0, label: 'Todo el historial' },
]

const categories: Array<{
  value: ActivityCategory
  label: string
  pill: string
  dot?: string
}> = [
  { value: 'all', label: 'Todas', pill: '' },
  {
    value: 'loads',
    label: 'Cargas',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    dot: 'bg-emerald-500',
  },
  {
    value: 'edits',
    label: 'Ediciones',
    pill: 'border-amber-200 bg-amber-50 text-amber-800',
    dot: 'bg-amber-500',
  },
  {
    value: 'reviews',
    label: 'Revisiones',
    pill: 'border-sky-200 bg-sky-50 text-sky-800',
    dot: 'bg-sky-500',
  },
  {
    value: 'verdicts',
    label: 'Artículos aceptados/rechazados',
    pill: 'border-violet-200 bg-violet-50 text-violet-800',
    dot: 'bg-violet-500',
  },
]

const toneStyles: Record<Tone, { badge: string; dot: string }> = {
  green: {
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    dot: 'border-emerald-500 text-emerald-500',
  },
  amber: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    dot: 'border-amber-500 text-amber-500',
  },
  cyan: {
    badge: 'border-cyan-200 bg-cyan-50 text-cyan-800',
    dot: 'border-cyan-600 text-cyan-600',
  },
  slate: {
    badge: 'border-slate-200 bg-slate-100 text-slate-700',
    dot: 'border-slate-400 text-slate-500',
  },
  violet: {
    badge: 'border-violet-200 bg-violet-50 text-violet-800',
    dot: 'border-violet-500 text-violet-500',
  },
}

const eventMeta: Record<string, { label: string; icon: LucideIcon; tone: Tone }> =
  {
    draft_created: { label: 'Borrador creado', icon: FileText, tone: 'slate' },
    submitted: { label: 'Carga de artículo', icon: Upload, tone: 'green' },
    article_edited: {
      label: 'Edición de artículo',
      icon: Pencil,
      tone: 'amber',
    },
    reviewer_assigned: {
      label: 'Asignación de revisión',
      icon: ClipboardCheck,
      tone: 'cyan',
    },
    review_draft_saved: {
      label: 'Revisión guardada',
      icon: ClipboardCheck,
      tone: 'cyan',
    },
    review_received: {
      label: 'Revisión enviada',
      icon: ClipboardCheck,
      tone: 'cyan',
    },
    review_updated: {
      label: 'Edición de revisión',
      icon: Pencil,
      tone: 'amber',
    },
    final_verdict: { label: 'Decisión final', icon: Gavel, tone: 'violet' },
    camera_ready_uploaded: {
      label: 'Camera-ready subido',
      icon: Upload,
      tone: 'green',
    },
  }

const defaultMeta = {
  label: 'Actividad',
  icon: Activity,
  tone: 'slate' as Tone,
}

function getEventMeta(event: ActivityEvent) {
  const meta = eventMeta[event.event_type] ?? defaultMeta

  if (event.event_type === 'final_verdict' && event.verdict) {
    return {
      ...meta,
      label:
        event.verdict === 'accepted'
          ? 'Artículo aceptado'
          : 'Artículo rechazado',
    }
  }

  return meta
}

const articleTypeLabels: Record<string, string> = {
  regular: 'Regular',
  short: 'Corto',
  poster: 'Póster',
}

const articleStatusLabels: Record<string, string> = {
  draft: 'Borrador',
  submitted: 'Enviado',
  under_review: 'En revisión',
  accepted: 'Aceptado',
  rejected: 'Rechazado',
}

function eventHeadline(event: ActivityEvent): string {
  const title = `«${event.article.title}»`

  if (event.event_type === 'reviewer_assigned') {
    const actor = event.user
    const assignee = event.reviewed_by
    const actorLabel = actor
      ? `${actor.full_name}${actor.email ? ` (${actor.email})` : ''}`
      : null
    const assigneeLabel = assignee
      ? `${assignee.full_name}${assignee.email ? ` (${assignee.email})` : ''}`
      : null

    if (actorLabel && assigneeLabel) {
      return `${actorLabel} asignó la revisión del artículo ${title} a ${assigneeLabel}.`
    }

    if (assigneeLabel) {
      return `Se asignó la revisión del artículo ${title} a ${assigneeLabel}.`
    }

    if (actorLabel) {
      return `${actorLabel} asignó una revisión para el artículo ${title}.`
    }

    return `Se asignó una revisión para el artículo ${title}.`
  }

  switch (event.event_type) {
    case 'draft_created':
      return `Creó el borrador del artículo ${title}.`
    case 'submitted':
      return `Envió el artículo ${title} a revisión.`
    case 'article_edited':
      return `Actualizó el artículo ${title}.`
    case 'review_draft_saved':
      return `Guardó una revisión de ${title}.`
    case 'review_received':
      return `Envió un dictamen para ${title}.`
    case 'review_updated':
      return `Editó su dictamen para ${title}.`
    case 'final_verdict':
      if (event.verdict === 'accepted') {
        return `Artículo ${title} aceptado.`
      }
      if (event.verdict === 'rejected') {
        return `Artículo ${title} rechazado.`
      }
      return `Se registró la decisión final de ${title}.`
    case 'camera_ready_uploaded':
      return `Subió el camera-ready de ${title}.`
    default:
      return `Actividad registrada en ${title}.`
  }
}

function eventDescription(event: ActivityEvent): string {
  if (event.description) {
    return event.description
  }

  if (event.event_type === 'final_verdict' && event.verdict) {
    const verdict = event.verdict === 'accepted' ? 'Aceptado' : 'Rechazado'
    return `Resultado final: ${verdict}.`
  }

  switch (event.event_type) {
    case 'draft_created':
      return 'Inició la carga de un nuevo artículo en estado Borrador.'
    case 'submitted':
      return 'El artículo fue enviado para continuar el proceso.'
    case 'article_edited':
      return 'Se actualizaron los datos del artículo.'
    case 'reviewer_assigned':
      return 'Se registró una asignación de revisión.'
    case 'review_draft_saved':
    case 'review_received':
    case 'review_updated':
      return 'Se registró una actividad relacionada con la revisión.'
    case 'camera_ready_uploaded':
      return 'Se subió el archivo final (camera-ready) del artículo.'
    default:
      return 'Se registró una actividad sobre este artículo.'
  }
}

function eventDetails(
  event: ActivityEvent,
): Array<{ label: string; value: string }> {
  const details: Array<{ label: string; value: string }> = []

  if (event.conference?.title) {
    details.push({ label: 'Conferencia', value: event.conference.title })
  }

  if (event.session?.title) {
    details.push({ label: 'Sesión', value: event.session.title })
  }

  details.push({
    label: 'Artículo',
    value:
      event.article.id !== undefined
        ? `${event.article.title} (#${event.article.id})`
        : event.article.title,
  })

  if (event.review?.id !== undefined) {
    details.push({ label: 'Revisión', value: `#${event.review.id}` })
  }

  if (event.article.type) {
    details.push({
      label: 'Tipo',
      value: articleTypeLabels[event.article.type] ?? event.article.type,
    })
  }

  if (event.article.status) {
    details.push({
      label: 'Estado actual',
      value: articleStatusLabels[event.article.status] ?? event.article.status,
    })
  }

  return details
}

function eventLink(event: ActivityEvent): { label: string; href: string } | null {
  const articleId = event.article.id

  if (!Number.isInteger(articleId) || !articleId || articleId < 1) {
    return null
  }

  return {
    label: 'Ver historial del artículo',
    href: `/article/history/${articleId}`,
  }
}

function dateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function getDateGroupLabel(date: Date): string {
  const dateLabel = new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
    .format(date)
    .toLocaleUpperCase('es-AR')

  const diffDays = Math.round(
    (startOfDay(new Date()) - startOfDay(date)) / 86_400_000,
  )

  if (diffDays === 0) {
    return `HOY — ${dateLabel}`
  }

  if (diffDays === 1) {
    return `AYER — ${dateLabel}`
  }

  if (diffDays > 1 && diffDays < 7) {
    return `ESTA SEMANA — ${dateLabel}`
  }

  return dateLabel
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatLastActivity(value: string): string {
  const date = new Date(value)
  const time = new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
  const diffDays = Math.round(
    (startOfDay(new Date()) - startOfDay(date)) / 86_400_000,
  )

  if (diffDays === 0) {
    return `Hoy, ${time}`
  }

  if (diffDays === 1) {
    return `Ayer, ${time}`
  }

  return formatDateTime(value)
}

function getInitials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function ActivityTimeline({
  userId: userIdProp,
  compact = false,
  backToUsers,
  user: userProp,
}: ActivityTimelineProps) {
  /* Si la pantalla es /activity/$userId y no se pasó la prop, se toma de la URL. */
  const params = useParams({ strict: false }) as {
    userId?: string
    id?: string
  }
  const paramId = Number(params.userId ?? params.id)
  const userId =
    userIdProp ?? (Number.isFinite(paramId) && paramId > 0 ? paramId : undefined)

  const [data, setData] = useState<UserActivityResponse | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<ActivityCategory>('all')
  const [days, setDays] = useState(30)
  /* '' = sin filtro. La sesión solo se puede elegir con una conferencia elegida. */
  const [conferenceId, setConferenceId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [knownConferences, setKnownConferences] = useState<ConferenceOption[]>(
    [],
  )
  const [knownSessions, setKnownSessions] = useState<SessionOption[]>([])
  const [page, setPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedEvent, setSelectedEvent] = useState<ActivityEvent | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadActivity() {
      setIsLoading(true)
      setError(null)

      try {
        const filters = {
          search,
          category,
          page,
          size: PAGE_SIZE,
          ...(!compact && days > 0 ? { days } : {}),
          ...(!compact && conferenceId
            ? { conference_id: Number(conferenceId) }
            : {}),
          ...(!compact && conferenceId && sessionId
            ? { session_id: Number(sessionId) }
            : {}),
        }

        const response =
          userId !== undefined
            ? await getUserActivity(userId, filters)
            : await getGlobalActivity(filters)

        if (!cancelled) {
          setData((current) => {
            if (page === 1 || !current) {
              return response
            }

            const existingIds = new Set(current.results.map((event) => event.id))
            const newEvents = response.results.filter(
              (event) => !existingIds.has(event.id),
            )

            return {
              ...response,
              results: [...current.results, ...newEvents],
            }
          })
        }
      } catch (loadError) {
        console.error('Error cargando actividad:', loadError)

        if (!cancelled) {
          setError('No se pudo cargar la actividad. Intentá nuevamente.')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadActivity()

    return () => {
      cancelled = true
    }
  }, [userId, search, category, days, conferenceId, sessionId, page, compact])

  /* Si cambia el usuario mostrado, se descartan las opciones y filtros acumulados. */
  useEffect(() => {
    setKnownConferences([])
    setKnownSessions([])
    setConferenceId('')
    setSessionId('')
  }, [userId])

  /*
   * Opciones de los selects. Si la API no envía `filters`, se acumulan a partir
   * de los eventos cargados. Solo crecen, así que no desaparecen al filtrar.
   */
  useEffect(() => {
    if (!data || data.filters) {
      return
    }

    const events = data.results as ActivityEvent[]

    setKnownConferences((current) => {
      const map = new Map(current.map((item) => [item.id, item]))

      for (const event of events) {
        const conference = event.conference

        if (conference?.id !== undefined && conference.title) {
          map.set(conference.id, { id: conference.id, title: conference.title })
        }
      }

      return map.size === current.length ? current : Array.from(map.values())
    })

    setKnownSessions((current) => {
      const map = new Map(current.map((item) => [item.id, item]))

      for (const event of events) {
        const session = event.session

        if (session?.id !== undefined && session.title) {
          map.set(session.id, {
            id: session.id,
            title: session.title,
            conferenceId: event.conference?.id,
          })
        }
      }

      return map.size === current.length ? current : Array.from(map.values())
    })
  }, [data])

  const conferenceOptions = useMemo<ConferenceOption[]>(
    () => data?.filters?.conferences ?? knownConferences,
    [data?.filters?.conferences, knownConferences],
  )

  /* Sin conferencia elegida no hay sesiones para elegir. */
  const sessionOptions = useMemo<SessionOption[]>(() => {
    if (!conferenceId) {
      return []
    }

    const selectedConference = Number(conferenceId)

    if (data?.filters?.sessions) {
      return data.filters.sessions
        .filter((session) => session.conference_id === selectedConference)
        .map((session) => ({
          id: session.id,
          title: session.title,
          conferenceId: session.conference_id,
        }))
    }

    return knownSessions.filter(
      (session) => session.conferenceId === selectedConference,
    )
  }, [conferenceId, data?.filters?.sessions, knownSessions])

  const user = ((data?.user as ActivityUser | null | undefined) ??
    userProp ??
    null) as ActivityUser | null
  const isUserView = userId !== undefined && !compact
  const showBack = backToUsers ?? isUserView
  /* El usuario de cada evento solo se muestra en la vista global. */
  const showPerformer = userId === undefined
  const initials = user ? getInitials(user.full_name) : ''
  const firstName = user?.full_name.trim().split(/\s+/)[0]

  /* Roles: los de la API o, si faltan, los deducidos de la actividad. */
  const roleBadges = useMemo(() => {
    if (user?.roles) {
      return {
        author: user.roles.includes('author'),
        reviewer: user.roles.includes('reviewer'),
      }
    }

    return {
      author: (data?.summary.loads ?? 0) > 0,
      reviewer: (data?.summary.reviews ?? 0) > 0,
    }
  }, [user?.roles, data?.summary])

  /* Conferencias activas: las de la API o, si faltan, las vistas en eventos. */
  const activeConferences = useMemo(() => {
    if (user?.active_conferences) {
      return user.active_conferences.map((conference) => conference.title)
    }

    const titles = new Set<string>()

    for (const event of (data?.results ?? []) as ActivityEvent[]) {
      if (event.conference?.title) {
        titles.add(event.conference.title)
      }
    }

    return Array.from(titles)
  }, [user?.active_conferences, data?.results])

  /* Última actividad: la de la API o la del evento más reciente cargado. */
  const lastActivity =
    user?.last_activity_at ?? data?.results[0]?.created_at ?? null

  const groupedEvents = useMemo<EventGroup[]>(() => {
    const groups = new Map<string, EventGroup>()

    for (const event of (data?.results ?? []) as ActivityEvent[]) {
      const date = new Date(event.created_at)
      const key = dateKey(date)
      const group = groups.get(key)

      if (group) {
        group.events.push(event)
      } else {
        groups.set(key, {
          key,
          label: getDateGroupLabel(date),
          events: [event],
        })
      }
    }

    return Array.from(groups.values())
  }, [data?.results])

  const remainingEvents = data ? Math.max(data.count - data.results.length, 0) : 0
  const hasMoreEvents = remainingEvents > 0

  return (
    <section
      className={
        compact ? 'w-full' : 'min-h-screen bg-slate-100 p-4 md:p-8'
      }
    >
      <div
        className={
          compact ? 'w-full space-y-4' : 'mx-auto max-w-7xl space-y-4'
        }
      >
        {isUserView && showBack && (
          <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <Link to="/users" className="hover:text-teal-700 hover:underline">
              Usuarios
            </Link>
            <span aria-hidden="true">›</span>
            <span className="truncate">{user?.full_name ?? 'Usuario'}</span>
            <span aria-hidden="true">›</span>
            <span className="ml-6 font-semibold text-slate-800">
              Historial de actividad
            </span>
          </nav>
        )}

        <Card className="rounded-xl border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              {user || isUserView ? (
                <div
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-blue-500 text-base font-bold text-white"
                  aria-hidden="true"
                >
                  {initials || '·'}
                </div>
              ) : (
                <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                  <Activity className="size-5" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0">
                {isUserView || (user && !compact) ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-lg font-bold leading-tight text-slate-900">
                        {user?.full_name ??
                          (isLoading ? 'Cargando usuario...' : `Usuario #${userId}`)}
                      </h1>

                      {user && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            user.is_active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-red-200 bg-red-50 text-red-800'
                          }`}
                        >
                          • {user.is_active ? 'Activo' : 'Deshabilitado'}
                        </span>
                      )}
                      {user?.role === 'admin' && (
                        <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          Administrador
                        </span>
                      )}
                      {user && roleBadges.author && (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          Autor
                        </span>
                      )}
                      {user && roleBadges.reviewer && (
                        <span className="rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                          Revisor
                        </span>
                      )}
                    </div>

                    {user && (
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {user.email}
                        {user.affiliation ? ` • ${user.affiliation}` : ''}
                        {lastActivity
                          ? ` • Última actividad: ${formatLastActivity(lastActivity)}`
                          : ''}
                      </p>
                    )}

                    {user && activeConferences.length > 0 && (
                      <p className="mt-1 text-xs font-semibold text-slate-800">
                        Conferencias activas: {activeConferences.join(', ')}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h1 className="text-lg font-bold text-slate-900">
                      {compact
                        ? 'Mi actividad reciente'
                        : 'Registro de actividad'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      {compact
                        ? 'Tus acciones más recientes'
                        : 'Cargas, ediciones, revisiones y decisiones finales, ordenadas por fecha.'}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {data?.summary && (
                <div className="grid grid-cols-3 gap-2">
                  <SummaryCard
                    label="Cargas"
                    value={data.summary.loads}
                    color="emerald"
                  />
                  <SummaryCard
                    label="Ediciones"
                    value={data.summary.edits}
                    color="amber"
                  />
                  <SummaryCard
                    label="Revisiones"
                    value={data.summary.reviews}
                    color="sky"
                  />
                </div>
              )}

              {isUserView && showBack && (
                <Link to="/users" search={userId !== undefined ? { usuario: String(userId) } : {}}>
                  <Button type="button" variant="outline" size="sm">
                    <ArrowLeft className="mr-1.5 size-3.5" aria-hidden="true" />
                    Volver
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </Card>

        {compact && userId !== undefined && (
          <Link
            to="/activity/$userId"
            params={{ userId: String(userId) }}
            className="inline-flex items-center gap-2 rounded-md border border-teal-300 px-3 py-2 text-sm font-semibold text-teal-700 transition-colors hover:bg-teal-50 hover:underline"
          >
            <Clock3 className="size-4" aria-hidden="true" />
            Ver actividad
          </Link>
        )}

        {!compact && (
          <Card className="rounded-xl border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  aria-label="Buscar en el historial"
                  placeholder={
                    userId !== undefined
                      ? `Buscar en el historial de ${firstName ?? 'este usuario'}...`
                      : 'Buscar usuario o artículo...'
                  }
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {categories.map((item) => {
                  const count =
                    item.value === 'all'
                      ? data?.summary.total
                      : data?.summary[item.value]
                  const isActive = category === item.value
                  const isAll = item.value === 'all'

                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={isActive}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                        isAll
                          ? isActive
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          : `${item.pill} ${
                              isActive
                                ? 'ring-2 ring-current/40'
                                : 'hover:brightness-95'
                            }`
                      }`}
                      onClick={() => {
                        setCategory(item.value)
                        setPage(1)
                      }}
                    >
                      {item.dot && (
                        <span
                          className={`size-1.5 rounded-full ${item.dot}`}
                          aria-hidden="true"
                        />
                      )}
                      {item.label}
                      {count !== undefined && <span>({count})</span>}
                    </button>
                  )
                })}
              </div>

              <div className="ml-auto flex flex-wrap gap-2">
                <FilterSelect
                  label="Filtrar por conferencia"
                  value={conferenceId}
                  onChange={(value) => {
                    setConferenceId(value)
                    /* La sesión depende de la conferencia: se reinicia siempre. */
                    setSessionId('')
                    setPage(1)
                  }}
                >
                  <option value="">Todas las conferencias</option>
                  {conferenceOptions.map((conference) => (
                    <option key={conference.id} value={conference.id}>
                      {conference.title}
                    </option>
                  ))}
                </FilterSelect>

                <FilterSelect
                  label="Filtrar por sesión"
                  value={sessionId}
                  disabled={!conferenceId}
                  onChange={(value) => {
                    setSessionId(value)
                    setPage(1)
                  }}
                >
                  <option value="">
                    {conferenceId
                      ? 'Todas las sesiones'
                      : 'Elegí una conferencia'}
                  </option>
                  {sessionOptions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {session.title}
                    </option>
                  ))}
                </FilterSelect>

                <FilterSelect
                  label="Filtrar por período"
                  value={String(days)}
                  onChange={(value) => {
                    setDays(Number(value))
                    setPage(1)
                  }}
                >
                  {periods.map((period) => (
                    <option key={period.value} value={period.value}>
                      {period.label}
                    </option>
                  ))}
                </FilterSelect>
              </div>
            </div>
          </Card>
        )}

        <Card className="overflow-hidden rounded-xl border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              Cronología de actividad
            </h2>
            <span className="text-xs text-slate-500">
              {data
                ? `Mostrando ${data.results.length} de ${data.count} eventos registrados`
                : 'Cargando eventos...'}
            </span>
          </div>

          {isLoading && !data ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Cargando actividad...
            </p>
          ) : error && !data ? (
            <p role="alert" className="p-8 text-center text-sm text-red-700">
              {error}
            </p>
          ) : groupedEvents.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              No hay actividades registradas.
            </p>
          ) : (
            <div className="space-y-5 px-5 py-4">
              {groupedEvents.map((group) => (
                <section key={group.key} aria-label={group.label}>
                  <h3 className="mb-3 text-[11px] font-bold tracking-wide text-slate-500">
                    {group.label}
                  </h3>

                  <div className="space-y-3">
                    {group.events.map((event, index) => {
                      const meta = getEventMeta(event)
                      const tone = toneStyles[meta.tone]
                      const Icon = meta.icon
                      const isFirst = index === 0
                      const isLast = index === group.events.length - 1
                      const isSelected = selectedEvent?.id === event.id

                      return (
                        <div key={event.id} className="relative pl-9">
                          {!(isFirst && isLast) && (
                            <span
                              className={`absolute left-[9px] w-px bg-slate-200 ${
                                isFirst ? 'top-[26px]' : 'top-0'
                              } ${isLast ? 'h-[26px]' : '-bottom-3'}`}
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className={`absolute left-0 top-4 flex size-5 items-center justify-center rounded-full border-2 bg-white ${tone.dot}`}
                            aria-hidden="true"
                          >
                            <span className="size-2 rounded-full bg-current" />
                          </span>

                          <article
                            className={`rounded-lg border transition-all duration-150 ${
                              isSelected
                                ? 'border-teal-600 bg-teal-50 shadow-md ring-2 ring-teal-600/25'
                                : 'border-slate-200 bg-white hover:border-teal-400 hover:bg-teal-50/50 hover:shadow-sm'
                            }`}
                          >
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              aria-expanded={isSelected}
                              className="block w-full rounded-lg px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                              onClick={() => setSelectedEvent(event)}
                            >
                              {showPerformer && (
                                <span className="mb-2.5 flex items-center justify-between gap-3 border-b border-slate-200/80 pb-2.5">
                                  {event.user ? (
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span
                                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-500 text-[10px] font-bold text-white"
                                        aria-hidden="true"
                                      >
                                        {getInitials(event.user.full_name)}
                                      </span>
                                      <span className="min-w-0 truncate text-xs text-slate-500">
                                        <span className="font-semibold text-slate-900">
                                          {event.user.full_name}
                                        </span>
                                        <span className="hidden sm:inline">
                                          {' · '}
                                          {event.user.email}
                                        </span>
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="text-xs italic text-slate-400">
                                      Usuario del evento no registrado
                                    </span>
                                  )}

                                  <time
                                    dateTime={event.created_at}
                                    className="shrink-0 text-[11px] text-slate-500"
                                  >
                                    {formatDateTime(event.created_at)}
                                  </time>
                                </span>
                              )}

                              <span className="flex items-start justify-between gap-2 sm:gap-3">
                                <span className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2.5 sm:gap-y-1">
                                  <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                    <span
                                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-semibold ${tone.badge}`}
                                    >
                                      <Icon className="size-3" aria-hidden="true" />
                                      {meta.label}
                                    </span>
                                    {!showPerformer && (
                                      <time
                                        dateTime={event.created_at}
                                        className="text-[11px] text-slate-500 sm:hidden"
                                      >
                                        {formatDateTime(event.created_at)}
                                      </time>
                                    )}
                                  </span>
                                  <span className="min-w-0 break-words text-[13px] font-bold leading-snug text-slate-900">
                                    {eventHeadline(event)}
                                  </span>
                                </span>

                                <span className="flex shrink-0 items-center gap-1.5">
                                  {!showPerformer && (
                                    <time
                                      dateTime={event.created_at}
                                      className="hidden text-[11px] text-slate-500 sm:inline"
                                    >
                                      {formatDateTime(event.created_at)}
                                    </time>
                                  )}
                                  <ChevronRight
                                    className="size-4 text-slate-400"
                                    aria-hidden="true"
                                  />
                                </span>
                              </span>
                            </button>
                          </article>
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {error && data && (
            <p
              role="alert"
              className="border-t border-slate-200 px-5 py-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          {!compact && hasMoreEvents && (
            <div className="border-t border-slate-200 bg-slate-50/40 py-3 text-center">
              <button
                type="button"
                disabled={isLoading}
                className="text-xs font-bold text-slate-800 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-50"
                onClick={() => setPage((current) => current + 1)}
              >
                {isLoading
                  ? 'Cargando...'
                  : `Cargar eventos anteriores (${remainingEvents} restantes)`}
              </button>
            </div>
          )}
        </Card>
      </div>

      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          showPerformer={showPerformer}
          onClose={() => setSelectedEvent(null)}
        />
      )}
    </section>
  )
}

function EventDetailModal({
  event,
  showPerformer,
  onClose,
}: {
  event: ActivityEvent
  showPerformer: boolean
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  const meta = getEventMeta(event)
  const tone = toneStyles[meta.tone]
  const Icon = meta.icon
  const details = eventDetails(event)
  const link = eventLink(event)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow

    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    function handleKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === 'Escape') {
        onCloseRef.current()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4"
      onClick={(clickEvent) => {
        if (clickEvent.target === clickEvent.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-event-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 space-y-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${tone.badge}`}
            >
              <Icon className="size-3" aria-hidden="true" />
              {meta.label}
            </span>
            <h2
              id="activity-event-title"
              className="text-sm font-bold leading-snug text-slate-900"
            >
              {eventHeadline(event)}
            </h2>
            <p className="text-xs text-slate-500">
              <time dateTime={event.created_at}>
                {formatDateTime(event.created_at)}
              </time>
              {showPerformer && event.user
                ? ` · ${event.user.full_name} · ${event.user.email}`
                : ''}
            </p>
          </div>

          <button
            ref={closeRef}
            type="button"
            aria-label="Cerrar"
            className="shrink-0 rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <section>
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Descripción
            </h3>
            <p className="text-sm text-slate-700">{eventDescription(event)}</p>
          </section>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {details.map((detail) => (
              <div
                key={detail.label}
                className={detail.label === 'Artículo' ? 'sm:col-span-2' : ''}
              >
                <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  {detail.label}
                </dt>
                <dd className="mt-0.5 text-sm text-slate-800">{detail.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cerrar
          </Button>
          {link && (
            <a
              href={link.href}
              className="inline-flex h-8 items-center rounded-md bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              {link.label} →
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  disabled = false,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        disabled={disabled}
        className="h-9 max-w-[14rem] appearance-none truncate rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-xs text-slate-700 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
      <ChevronDown
        className={`pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 ${
          disabled ? 'text-slate-300' : 'text-slate-500'
        }`}
        aria-hidden="true"
      />
    </div>
  )
}

function SummaryCard({
  label,
  value,
  color,
}: {
  label: string
  value: number
  color: 'emerald' | 'amber' | 'sky'
}) {
  const colors = {
    emerald: 'text-emerald-700',
    amber: 'text-amber-700',
    sky: 'text-cyan-700',
  }

  return (
    <div className="min-w-[4.5rem] rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-center">
      <p className={`text-lg font-bold leading-tight ${colors[color]}`}>
        {value}
      </p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  )
}
