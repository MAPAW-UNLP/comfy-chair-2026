import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getBackendErrorMessage,
  getDemoPeriods,
  resetDemo,
  updateDemoPeriods,
  type DemoPeriods,
  type DemoState,
} from "@/services/reviewerServices";

const DEMO_QUERY_KEY = ["reviewer", "demo"];

const PERIODS = [
  { key: "bidding", label: "Bidding" },
  { key: "review", label: "Revisión" },
] as const;

const STATES: { value: DemoState; label: string }[] = [
  { value: "upcoming", label: "Aún no comenzó" },
  { value: "open", label: "Abierto" },
  { value: "closed", label: "Finalizado" },
];

export default function DemoPanel() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: DEMO_QUERY_KEY,
    queryFn: getDemoPeriods,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="mb-6 rounded-2xl bg-amber-50 px-5 py-3 ring-1 ring-amber-200">
        <p className="text-amber-900">Cargando panel de demo...</p>
      </div>
    );
  }

  if (error) {
    console.error("DemoPanel error:", error);
    return (
      <div className="mb-6 rounded-2xl bg-red-50 px-5 py-3 ring-1 ring-red-200">
        <p className="text-red-900">Error al cargar datos de demo: {getBackendErrorMessage(error) || "Error desconocido"}</p>
      </div>
    );
  }

  const applied = (message: string) => async (periods: DemoPeriods) => {
    queryClient.setQueryData(DEMO_QUERY_KEY, periods);
    toast.success(message);
    await queryClient.invalidateQueries();
  };
  const failed = (fallback: string) => (error: unknown) => {
    toast.error(getBackendErrorMessage(error) ?? fallback);
  };

  const update = useMutation({
    mutationFn: updateDemoPeriods,
    onSuccess: applied("Fechas actualizadas"),
    onError: failed("No se pudieron cambiar las fechas."),
  });

  const reset = useMutation({
    mutationFn: resetDemo,
    onSuccess: applied("Demo reiniciada"),
    onError: failed("No se pudo reiniciar la demo."),
    onSettled: () => setConfirmOpen(false),
  });

  if (!data) return null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = [...new FormData(event.currentTarget)];
    update.mutate(
      Object.fromEntries(fields.map(([name, value]) => [name, String(value) || null]))
    );
  };

  return (
    <details className="mb-6 rounded-2xl bg-amber-50 px-5 py-3 ring-1 ring-amber-200">
      <summary className="cursor-pointer font-semibold text-amber-900">
        Modo demo
      </summary>

      <form key={JSON.stringify(data)} onSubmit={handleSubmit} className="mt-4 space-y-5">
        {PERIODS.map(({ key, label }) => (
          <fieldset key={key} disabled={update.isPending} className="space-y-2">
            <legend className="text-sm font-semibold text-slate-800">{label}</legend>
            <div className="flex flex-wrap gap-2">
              {STATES.map(({ value, label: stateLabel }) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={data[key].state === value ? "default" : "outline"}
                  aria-pressed={data[key].state === value}
                  onClick={() => update.mutate({ period: key, state: value })}
                >
                  {stateLabel}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="text-sm text-slate-700">
                Inicio
                <Input
                  type="date"
                  name={`${key}_start`}
                  defaultValue={data[key].start ?? ""}
                  className="bg-white"
                />
              </label>
              <label className="text-sm text-slate-700">
                Fin
                <Input
                  type="date"
                  name={`${key}_end`}
                  defaultValue={data[key].end ?? ""}
                  className="bg-white"
                />
              </label>
            </div>
          </fieldset>
        ))}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={update.isPending}>
            Guardar fechas
          </Button>
          <AlertDialog
            open={confirmOpen}
            onOpenChange={(next) => !reset.isPending && setConfirmOpen(next)}
          >
            <AlertDialogTrigger asChild>
              <Button type="button" size="sm" variant="destructive" disabled={update.isPending}>
                Reiniciar demo
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Reiniciar la demo?</AlertDialogTitle>
                <AlertDialogDescription>
                  Tus bids, revisiones, asignaciones e invitaciones de las conferencias
                  [DEMO] vuelven al estado inicial, y los períodos quedan abiertos. No se
                  puede deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={reset.isPending}>Cancelar</AlertDialogCancel>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={reset.isPending}
                  onClick={() => reset.mutate()}
                >
                  {reset.isPending ? "Reiniciando…" : "Reiniciar"}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </form>
    </details>
  );
}
