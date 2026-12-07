import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  getAppealErrorCode,
  getAppealErrorMessage,
  sendAppeal,
  type AppealReason,
} from '@/services/appealServices'

// Grupo 3 (2026): la consulta se guarda como reclamo y le llega como notificación a los admins,
// que responden por email desde el sistema.
type ContactSupportDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  email: string
  appealToken: string
}

const MESSAGE_MIN_LENGTH = 10
const MESSAGE_MAX_LENGTH = 2000

// Si el token venció o la cuenta ya no está deshabilitada, reintentar no sirve: hay que volver a ingresar.
const LOGIN_AGAIN_CODES = new Set(['appeal_token_expired', 'appeal_token_invalid', 'account_not_disabled'])

const REASONS: { value: AppealReason; label: string }[] = [
  { value: 'motivo', label: 'Conocer el motivo' },
  { value: 'habilitacion', label: 'Solicitar la habilitación' },
  { value: 'otro', label: 'Otro' },
]

export function ContactSupportDialog({ open, onOpenChange, email, appealToken }: ContactSupportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onOpenAutoFocus={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Contactar al soporte</DialogTitle>
          <DialogDescription>
            Contanos qué necesitás y te vamos a responder por email.
          </DialogDescription>
        </DialogHeader>
        <SupportForm email={email} appealToken={appealToken} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function SupportForm({
  email,
  appealToken,
  onClose,
}: {
  email: string
  appealToken: string
  onClose: () => void
}) {
  const [reason, setReason] = useState<AppealReason>('motivo')
  const [message, setMessage] = useState('')
  const [messageError, setMessageError] = useState('')
  const [isSending, setIsSending] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = message.trim()
    if (trimmed.length < MESSAGE_MIN_LENGTH) {
      setMessageError(`El mensaje debe tener al menos ${MESSAGE_MIN_LENGTH} caracteres.`)
      return
    }

    setIsSending(true)
    try {
      await sendAppeal(appealToken, reason, trimmed)
      toast.success(`Tu consulta fue enviada. Te vamos a responder a ${email}.`)
      onClose()
    } catch (error) {
      const code = getAppealErrorCode(error)
      if (code === 'appeal_pending') {
        // Ya hay una consulta en curso: para el usuario no es un error
        toast.info(getAppealErrorMessage(error, 'Ya enviaste una consulta.'))
        onClose()
      } else if (code && LOGIN_AGAIN_CODES.has(code)) {
        toast.error(getAppealErrorMessage(error, 'Volvé a ingresar para enviar la consulta.'))
        onClose()
      } else {
        toast.error(getAppealErrorMessage(error, 'No se pudo enviar la consulta. Intentá de nuevo.'))
      }
    } finally {
      setIsSending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="support-email">Email</Label>
        <Input
          id="support-email"
          type="email"
          readOnly
          className="border-gray-400 bg-muted text-muted-foreground cursor-default"
          value={email}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="support-reason">Motivo</Label>
        <Select value={reason} onValueChange={(value) => setReason(value as AppealReason)}>
          <SelectTrigger id="support-reason" className="w-full border-gray-400">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REASONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="support-message">Mensaje</Label>
        <Textarea
          id="support-message"
          required
          rows={4}
          maxLength={MESSAGE_MAX_LENGTH}
          className={messageError ? 'border-destructive' : 'border-gray-400'}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value)
            if (messageError) setMessageError('')
          }}
          disabled={isSending}
        />
        {messageError && <p className="text-sm text-destructive">{messageError}</p>}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSending}>
          {isSending ? 'Enviando...' : 'Enviar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
