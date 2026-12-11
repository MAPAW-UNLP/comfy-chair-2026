// Grupo 3 (2026): acciones del admin sobre un reclamo de cuenta deshabilitada (página Notificaciones).
// Pendiente: Responder por email (lo envía el backend) o Marcar como resuelto. Resuelto: su estado.
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Mail } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  getAppealErrorCode,
  getAppealErrorMessage,
  resolveAppeal,
  respondAppeal,
  type AccountAppeal,
} from '@/services/appealServices'

const RESPONSE_MAX_LENGTH = 5000

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function AppealNotificationActions({ appeal }: { appeal: AccountAppeal }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [response, setResponse] = useState('')

  // resolve/respond marcan como leídas las notificaciones del reclamo de todos los admins
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] })

  const respondMutation = useMutation({
    mutationFn: () => respondAppeal(appeal.id, response.trim()),
    onSuccess: () => {
      toast.success(`Respuesta enviada a ${appeal.user_email}.`)
      setOpen(false)
      setResponse('')
      void refresh()
    },
    onError: (error) => {
      toast.error(getAppealErrorMessage(error, 'No se pudo enviar la respuesta.'))
      if (getAppealErrorCode(error) === 'appeal_already_answered') {
        setOpen(false)
        void refresh()
      }
    },
  })

  const resolveMutation = useMutation({
    mutationFn: () => resolveAppeal(appeal.id),
    onSuccess: () => {
      toast.success('Reclamo marcado como resuelto.')
      void refresh()
    },
    onError: (error) => toast.error(getAppealErrorMessage(error, 'No se pudo resolver el reclamo.')),
  })

  if (appeal.resolved_at) {
    return (
      <div className="mt-2 ml-6 space-y-1 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          Reclamo <Badge variant="secondary">Resuelto</Badge>
          {appeal.user_is_active && <span>· la cuenta ya está habilitada</span>}
        </div>
        {appeal.response_sent_at && (
          <p className="whitespace-pre-wrap">
            Respondido por email el {formatDate(appeal.response_sent_at)}: “{appeal.response}”
          </p>
        )}
      </div>
    )
  }

  const busy = respondMutation.isPending || resolveMutation.isPending

  // Motivo por el que se deshabilitó, para responder sin tener que recordarlo
  const disabledInfo = appeal.disabled_reason && (
    <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-950">
      <p className="mb-1 text-xs text-red-900/70">
        Motivo de la deshabilitación
        {appeal.disabled_by && ` · por ${appeal.disabled_by}`}
        {appeal.disabled_at && ` · ${formatDate(appeal.disabled_at)}`}
      </p>
      <p className="whitespace-pre-wrap">{appeal.disabled_reason}</p>
    </div>
  )

  return (
    <>
      {disabledInfo && <div className="mt-3 ml-6">{disabledInfo}</div>}
      {appeal.user_is_active && (
        <p className="mt-3 ml-6 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
          La cuenta ya está habilitada. Respondele por email para avisarle.
        </p>
      )}
      <div className="mt-3 ml-6 flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outline" asChild>
          <Link to="/users" search={{ usuario: String(appeal.user_id) }}>
            Ir al usuario
          </Link>
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => resolveMutation.mutate()}>
          Marcar como resuelto
        </Button>
        <Button size="sm" disabled={busy} onClick={() => setOpen(true)}>
          <Mail className="h-3 w-3 mr-1" />
          Responder por email
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(next) => !respondMutation.isPending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Responder a {appeal.user_full_name}</DialogTitle>
            <DialogDescription>
              Se envía por email a {appeal.user_email} y el reclamo queda resuelto.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (!response.trim()) {
                toast.error('Escribí una respuesta.')
                return
              }
              respondMutation.mutate()
            }}
          >
            {disabledInfo}
            <div className="rounded-md border border-gray-300 bg-muted p-3 text-sm">
              <p className="mb-1 text-xs text-muted-foreground">{appeal.reason_label}</p>
              <p className="whitespace-pre-wrap">{appeal.message}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`appeal-response-${appeal.id}`}>Respuesta</Label>
              <Textarea
                id={`appeal-response-${appeal.id}`}
                rows={5}
                maxLength={RESPONSE_MAX_LENGTH}
                className="border-gray-400"
                value={response}
                onChange={(event) => setResponse(event.target.value)}
                disabled={respondMutation.isPending}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={respondMutation.isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={respondMutation.isPending}>
                {respondMutation.isPending ? 'Enviando...' : 'Enviar respuesta'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
