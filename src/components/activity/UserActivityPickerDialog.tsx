import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import axios from 'axios'
import { ArrowLeft, ChevronRight, Loader2 } from 'lucide-react'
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
  getUserConferences,
  type User,
  type UserConference,
} from '@/services/userServices'
import { getSessionsByConference, type Session } from '@/services/sessionServices'

interface UserActivityPickerDialogProps {
  user: User | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data
    if (typeof responseData?.error === 'string') return responseData.error
    if (typeof responseData?.detail === 'string') return responseData.detail
  }
  return fallback
}

export function UserActivityPickerDialog({
  user,
  open,
  onOpenChange,
}: UserActivityPickerDialogProps) {
  const navigate = useNavigate()
  const requestId = useRef(0)
  const [step, setStep] = useState<'conference' | 'session'>('conference')
  const [conferences, setConferences] = useState<UserConference[]>([])
  const [selectedConference, setSelectedConference] =
    useState<UserConference | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [isLoadingConferences, setIsLoadingConferences] = useState(false)
  const [isLoadingSessions, setIsLoadingSessions] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !user) return

    const currentRequestId = ++requestId.current
    setStep('conference')
    setSelectedConference(null)
    setSessions([])
    setError(null)
    setIsLoadingConferences(true)

    getUserConferences(user.id)
      .then((result) => {
        if (requestId.current !== currentRequestId) return
        setConferences(
          [...result].sort((a, b) =>
            a.conference_name.localeCompare(b.conference_name),
          ),
        )
      })
      .catch((loadError: unknown) => {
        console.error('Error cargando las conferencias del usuario:', loadError)
        if (requestId.current === currentRequestId) {
          setError(
            getErrorMessage(
              loadError,
              'No se pudieron cargar las conferencias del usuario.',
            ),
          )
        }
      })
      .finally(() => {
        if (requestId.current === currentRequestId) {
          setIsLoadingConferences(false)
        }
      })

    return () => {
      requestId.current += 1
    }
  }, [open, user])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) requestId.current += 1
    onOpenChange(nextOpen)
  }

  const loadSessions = async (conference: UserConference) => {
    const currentRequestId = ++requestId.current
    setSelectedConference(conference)
    setStep('session')
    setSessions([])
    setError(null)
    setIsLoadingSessions(true)

    try {
      const result = await getSessionsByConference(conference.conference_id)
      if (requestId.current === currentRequestId) setSessions(result)
    } catch (loadError: unknown) {
      console.error('Error cargando las sesiones de la conferencia:', loadError)
      if (requestId.current === currentRequestId) {
        setError(
          getErrorMessage(
            loadError,
            'No se pudieron cargar las sesiones de la conferencia.',
          ),
        )
      }
    } finally {
      if (requestId.current === currentRequestId) {
        setIsLoadingSessions(false)
      }
    }
  }

  const handleSelectSession = (session: Session) => {
    if (!user || !selectedConference) return

    void navigate({
      to: '/activity/$userId',
      params: { userId: String(user.id) },
      search: {
        conferenceId: selectedConference.conference_id,
        sessionId: session.id,
      },
    })
    handleOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="text-left">
          <DialogTitle>
            {step === 'conference'
              ? 'Seleccioná una conferencia'
              : 'Seleccioná una sesión'}
          </DialogTitle>
          <DialogDescription>
            {step === 'conference'
              ? `Conferencias en las que participa ${user?.full_name ?? 'el usuario'}.`
              : `Sesiones de ${selectedConference?.conference_name ?? 'la conferencia'}.`}
          </DialogDescription>
        </DialogHeader>

        {step === 'conference' ? (
          <div className="space-y-2">
            {isLoadingConferences ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="size-4 animate-spin" />
                Cargando conferencias...
              </div>
            ) : error ? (
              <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            ) : conferences.length === 0 ? (
              <p className="rounded-md bg-slate-50 p-4 text-sm text-slate-600">
                No se encontraron conferencias asociadas a la participación de este usuario.
              </p>
            ) : (
              <div className="max-h-[55dvh] space-y-2 overflow-y-auto">
                {conferences.map((conference) => (
                  <Button
                    key={conference.conference_id}
                    type="button"
                    variant="outline"
                    onClick={() => void loadSessions(conference)}
                    className="h-auto w-full justify-between whitespace-normal py-3 text-left"
                  >
                    <span>{conference.conference_name}</span>
                    <ChevronRight className="size-4 shrink-0" />
                  </Button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                requestId.current += 1
                setStep('conference')
                setSelectedConference(null)
                setSessions([])
                setError(null)
              }}
              className="px-0 text-slate-600"
            >
              <ArrowLeft className="size-4" />
              Volver a conferencias
            </Button>

            {isLoadingSessions ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="size-4 animate-spin" />
                Cargando sesiones...
              </div>
            ) : error ? (
              <div role="alert" className="space-y-3">
                <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
                {selectedConference && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void loadSessions(selectedConference)}
                  >
                    Reintentar
                  </Button>
                )}
              </div>
            ) : sessions.length === 0 ? (
              <p className="rounded-md bg-slate-50 p-4 text-sm text-slate-600">
                No hay sesiones disponibles en esta conferencia.
              </p>
            ) : (
              <div className="max-h-[55dvh] space-y-2 overflow-y-auto">
                {sessions.map((session) => (
                  <Button
                    key={session.id}
                    type="button"
                    variant="outline"
                    onClick={() => handleSelectSession(session)}
                    className="h-auto w-full justify-between whitespace-normal py-3 text-left"
                  >
                    <span>{session.title}</span>
                    <ChevronRight className="size-4 shrink-0" />
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
