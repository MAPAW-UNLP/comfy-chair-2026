import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { getConferenceById, updateConferencePeriods, type Conference } from '@/services/conferenceServices';
import { Button } from '@/components/ui/button';
import CustomCalendar from '@/components/conference/CustomCalendar';
import { useAuth } from '@/contexts/AuthContext';
import { canManageSessions } from '@/components/conference/sessionPermissions';
import type { ALLOWED_EXTENSIONS_CHOICES } from '@/components/conference/ConferenceApp';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Periods = {
  submission_start: string | null;
  submission_end: string | null;
  review_start: string | null;
  review_end: string | null;
  bidding_start: string | null;
  bidding_end: string | null;
  camera_ready_start: string | null;
  camera_ready_end: string | null;
  sources_multiple: boolean;
  allowed_extensions: ALLOWED_EXTENSIONS_CHOICES[];
};

const FORMATOS_PERMITIDOS: { value: ALLOWED_EXTENSIONS_CHOICES; label: string }[] = [
  { value: 'pdf', label: 'PDF' },
  { value: 'docx', label: 'DOCX' },
  { value: 'txt', label: 'TXT' },
];

function normalizeExtensions(
  value?: Conference['allowed_extensions'] | string | null
): ALLOWED_EXTENSIONS_CHOICES[] {
  if (Array.isArray(value)) {
    return value.filter(Boolean) as ALLOWED_EXTENSIONS_CHOICES[];
  }
  if (typeof value === 'string' && value.trim()) {
    return value
      .split(',')
      .map((ext) => ext.trim().toLowerCase().replace(/^\./, '') as ALLOWED_EXTENSIONS_CHOICES)
      .filter(Boolean);
  }
  return ['pdf'];
}

function parseDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(value?: Date): string | null {
  if (!value) return null;
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function ConferencePeriodsConfig() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { conferenceId } = useSearch({ from: '/_auth/chairs/configuration' });
  const [conference, setConference] = useState<Conference | null>(null);
  const [submissionStart, setSubmissionStart] = useState<Date>();
  const [submissionEnd, setSubmissionEnd] = useState<Date>();
  const [reviewStart, setReviewStart] = useState<Date>();
  const [reviewEnd, setReviewEnd] = useState<Date>();
  const [biddingStart, setBiddingStart] = useState<Date>();
  const [biddingEnd, setBiddingEnd] = useState<Date>();
  const [cameraReadyStart, setCameraReadyStart] = useState<Date>();
  const [cameraReadyEnd, setCameraReadyEnd] = useState<Date>();
  const [cameraReadyPeriodError, setCameraReadyPeriodError] = useState<string | null>(null);
  const [sourcesMultiple, setSourcesMultiple] = useState(false);
  const [allowedExtensions, setAllowedExtensions] = useState<ALLOWED_EXTENSIONS_CHOICES[]>(['pdf']);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const goToSessions = (id: string) => {
    navigate({
      to: '/chairs/conference/$conferenceId/sessions',
      params: { conferenceId: id },
    });
  };

  useEffect(() => {
    if (!conferenceId) {
      navigate({ to: '/dashboard' });
      return;
    }

    getConferenceById(Number(conferenceId))
      .then((data) => {
        if (!data) {
          toast.error('No se pudo cargar la conferencia.');
          navigate({ to: '/dashboard' });
          return;
        }
        if (!canManageSessions(user, data)) {
          toast.error('No tenés permiso para configurar las fechas de esta conferencia.');
          navigate({
            to: '/chairs/conference/$conferenceId/sessions',
            params: { conferenceId: String(data.id) },
          });
          return;
        }
        setConference(data);
        setSubmissionStart(parseDate(data.submission_start));
        setSubmissionEnd(parseDate(data.submission_end));
        setReviewStart(parseDate(data.review_start));
        setReviewEnd(parseDate(data.review_end));
        setBiddingStart(parseDate(data.bidding_start));
        setBiddingEnd(parseDate(data.bidding_end));
        setCameraReadyStart(parseDate(data.camera_ready_start));
        setCameraReadyEnd(parseDate(data.camera_ready_end));
        setSourcesMultiple(Boolean(data.sources_multiple));
        setAllowedExtensions(normalizeExtensions(data.allowed_extensions));
      })
      .catch((err) => {
        if (err?.response?.status === 404) {
          toast.error('Conferencia no encontrada.');
          navigate({ to: '/dashboard' });
        } else {
          toast.error('No se pudo cargar la conferencia.');
        }
      })
      .finally(() => setLoading(false));
  }, [conferenceId, navigate, user]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!conference?.id) return;
    if (!user?.id) {
      toast.error('No se pudo identificar al usuario.');
      return;
    }

    if (allowedExtensions.length === 0) {
      toast.error('Seleccioná al menos una extensión permitida.');
      return;
    }

    const periods: Periods = {
      submission_start: formatDate(submissionStart),
      submission_end: formatDate(submissionEnd),
      review_start: formatDate(reviewStart),
      review_end: formatDate(reviewEnd),
      bidding_start: formatDate(biddingStart),
      bidding_end: formatDate(biddingEnd),
      camera_ready_start: formatDate(cameraReadyStart),
      camera_ready_end: formatDate(cameraReadyEnd),
      sources_multiple: sourcesMultiple,
      allowed_extensions: allowedExtensions,
    };

    if (
      periods.submission_start &&
      periods.submission_end &&
      periods.submission_end < periods.submission_start
    ) {
      toast.error('El cierre de envío no puede ser anterior al inicio.');
      return;
    }
    if (
      periods.review_start &&
      periods.review_end &&
      periods.review_end < periods.review_start
    ) {
      toast.error('El cierre de revisión no puede ser anterior al inicio.');
      return;
    }
    if (
      periods.bidding_start &&
      periods.bidding_end &&
      periods.bidding_end < periods.bidding_start
    ) {
      toast.error('El cierre de bidding no puede ser anterior al inicio.');
      return;
    }
    if (
      periods.camera_ready_start &&
      periods.camera_ready_end &&
      periods.camera_ready_end < periods.camera_ready_start
    ) {
      toast.error('El cierre de camera-ready no puede ser anterior al inicio.');
      return;
    }

    setSaving(true);
    try {
      await updateConferencePeriods(conference.id, periods, String(user.id));
      toast.success('Configuración guardada.');
      goToSessions(String(conference.id));
    } catch (err: unknown) {
      const status = isAxiosError(err) ? err.response?.status : undefined;
      const data = isAxiosError(err) ? err.response?.data : undefined;
      if (status === 400) {
        const fieldError = data?.camera_ready_end || data?.camera_ready_start;
        if (fieldError) {
          setCameraReadyPeriodError(Array.isArray(fieldError) ? fieldError[0] : String(fieldError));
        } else {
          toast.error(data?.detail || 'No se pudo guardar la configuración.');
        }
      } else if (status === 403) {
        toast.error('Solo los chairs pueden configurar las fechas de esta conferencia.');
      } else if (status === 404) {
        toast.error('Conferencia no encontrada.');
      } else {
        toast.error('No se pudo guardar la configuración.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="mx-auto max-w-2xl p-6">Cargando...</p>;

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Configuración de la conferencia</h1>
        <p className="text-sm text-gray-500">Configurá las ventanas de la conferencia.</p>
      </div>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-gray-300 p-5">
        <legend className="px-1 font-semibold">Ventana de envío de artículos</legend>
        <label className="flex flex-col gap-1">
          Inicio
          <CustomCalendar date={submissionStart} setDate={setSubmissionStart} />
        </label>
        <label className="flex flex-col gap-1">
          Cierre
          <CustomCalendar date={submissionEnd} setDate={setSubmissionEnd} />
        </label>

        <div className="border-t border-gray-200 pt-4">
          <p className="mb-3 font-semibold">Parámetros de envío</p>
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              Cantidad de archivos
              <Select
                value={String(sourcesMultiple)}
                onValueChange={(v) => setSourcesMultiple(v === 'true')}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Seleccionar opción..." />
                </SelectTrigger>
                <SelectContent align="start" className="w-full">
                  <SelectGroup>
                    <SelectLabel>Cantidad de archivos</SelectLabel>
                    <SelectItem value="false">Un solo archivo adicional</SelectItem>
                    <SelectItem value="true">Varios archivos adicionales</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </label>

            <div className="flex flex-col gap-1">
              <label className="font-medium">Extensiones permitidas</label>
              <Select
                value=""
                onValueChange={(v) => {
                  const ext = v as ALLOWED_EXTENSIONS_CHOICES;
                  if (!allowedExtensions.includes(ext)) {
                    setAllowedExtensions([...allowedExtensions, ext]);
                  }
                }}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Agregar extensión..." />
                </SelectTrigger>
                <SelectContent align="start" className="w-full">
                  <SelectGroup>
                    <SelectLabel>Extensiones</SelectLabel>
                    {FORMATOS_PERMITIDOS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <div className="mt-2 flex flex-wrap gap-2">
                {allowedExtensions.map((fmt) => (
                  <div
                    key={fmt}
                    className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-100 px-3 py-1 text-sm shadow-sm"
                  >
                    <span className="font-medium uppercase text-slate-700">{fmt}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAllowedExtensions(allowedExtensions.filter((f) => f !== fmt))
                      }
                      className="text-gray-400 transition-colors hover:text-red-500"
                      aria-label={`Quitar ${fmt}`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-gray-300 p-5">
        <legend className="px-1 font-semibold">Ventana de bidding</legend>
        <label className="flex flex-col gap-1">
          Inicio
          <CustomCalendar date={biddingStart} setDate={setBiddingStart} />
        </label>
        <label className="flex flex-col gap-1">
          Cierre
          <CustomCalendar date={biddingEnd} setDate={setBiddingEnd} />
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-gray-300 p-5">
        <legend className="px-1 font-semibold">Ventana de revisión</legend>
        <label className="flex flex-col gap-1">
          Inicio
          <CustomCalendar date={reviewStart} setDate={setReviewStart} />
        </label>
        <label className="flex flex-col gap-1">
          Cierre
          <CustomCalendar date={reviewEnd} setDate={setReviewEnd} />
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-gray-300 p-5">
        <legend className="px-1 font-semibold">Ventana de camera-ready</legend>
        <label className="flex flex-col gap-1">
          Inicio
          <CustomCalendar
            date={cameraReadyStart}
            setDate={(value) => {
              setCameraReadyPeriodError(null);
              setCameraReadyStart(value);
            }}
          />
        </label>
        <label className="flex flex-col gap-1">
          Cierre
          <CustomCalendar
            date={cameraReadyEnd}
            setDate={(value) => {
              setCameraReadyPeriodError(null);
              setCameraReadyEnd(value);
            }}
          />
        </label>
        {cameraReadyPeriodError && (
          <p className="text-sm text-red-600">{cameraReadyPeriodError}</p>
        )}
      </fieldset>

      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (!conference?.id) {
              navigate({ to: '/dashboard' });
              return;
            }
            goToSessions(String(conference.id));
          }}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</Button>
      </div>
    </form>
  );
}
