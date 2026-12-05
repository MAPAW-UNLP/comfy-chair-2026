
import { useEffect, useRef, useState } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import {
  ClipboardCheck,
  UserSearch,
  Plus,
  Trash2,
  Search,
  X,
  LoaderCircle,
  Users,
} from "lucide-react"
import { toast } from "sonner"

import { useAuth } from "@/contexts/AuthContext"

import { getSession, type Session } from "@/services/sessionServices"
import {
  getArticleBySessionId,
  type Article,
} from "@/services/articleServices"

import {
  getReviewersByArticle,
  assignReviewerToArticle,
  removeReviewerFromArticle,
  getReviewsByArticle,
  type ReviewerInfo,
} from "@/services/reviewerServices"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"

import { Button } from "@/components/ui/button"

type CompleteReviewerInfo = Omit<ReviewerInfo, "email" | "interest"> & {
  email: string
  interest: "interesado" | "quizas" | "no_interesado" | "ninguno"
  assigned?: boolean
}

// Datos que necesitamos de cada revisión.
type ArticleReviewInfo = {
  reviewer: number
  score: number
}

const interestLabels: Record<CompleteReviewerInfo["interest"], string> = {
  interesado: "Interesado",
  quizas: "Quizás",
  no_interesado: "No interesado",
  ninguno: "No indicó",
}

const interestColors: Record<CompleteReviewerInfo["interest"], string> = {
  interesado: "bg-green-100 text-green-800 border-green-300",
  quizas: "bg-yellow-100 text-yellow-800 border-yellow-300",
  no_interesado: "bg-red-100 text-red-800 border-red-300",
  ninguno: "bg-gray-100 text-gray-700 border-gray-300",
}

const scoreLabels: Record<number, string> = {
  3: "Fuertemente aceptado",
  2: "Aceptado",
  1: "Débilmente aceptado",
  0: "Neutral",
  [-1]: "Débilmente rechazado",
  [-2]: "Rechazado",
  [-3]: "Fuertemente rechazado",
}

const statusLabels: Record<Article["status"], string> = {
  draft: "Borrador",
  reception: "Recepción",
  bidding: "Bidding",
  assignment: "Asignación",
  review: "Revisión",
  selection: "Selección",
  accepted: "Aceptado",
  rejected: "Rechazado",
}

const statusColors: Record<Article["status"], string> = {
  draft: "bg-gray-100 text-gray-700",
  reception: "bg-blue-100 text-blue-800",
  bidding: "bg-yellow-100 text-yellow-800",
  assignment: "bg-purple-100 text-purple-800",
  review: "bg-indigo-100 text-indigo-800",
  selection: "bg-orange-100 text-orange-800",
  accepted: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
}

export function PanelSessionChair() {
  const navigate = useNavigate()
  const { user } = useAuth()

  const [sessionTitle, setSessionTitle] = useState("Panel del Chair")
  const [sessionId, setSessionId] = useState("ID de sesión")
  const [loadingTitle, setLoadingTitle] = useState(true)

  const [articles, setArticles] = useState<Article[]>([])
  const [loadingArticles, setLoadingArticles] = useState(true)

  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null)
  const [reviewers, setReviewers] = useState<CompleteReviewerInfo[]>([])
  const [articleReviews, setArticleReviews] = useState<ArticleReviewInfo[]>([])
  const [loadingReviewers, setLoadingReviewers] = useState(false)

  const [processingReviewerId, setProcessingReviewerId] = useState<number | null>(
    null,
  )
  const [reviewerSearch, setReviewerSearch] = useState("")
  const [showReviewerOptions, setShowReviewerOptions] = useState(false)
  const reviewerComboboxRef = useRef<HTMLDivElement>(null)

  const articleAuthorIds = new Set(
    selectedArticle?.authors.map((author) => author.id) ?? [],
  )

  const assignedReviewers = reviewers.filter((reviewer) => reviewer.assigned)
  const availableReviewers = reviewers.filter((reviewer) => {
    // Los autores del artículo no pueden ser asignados como sus revisores.
    if (reviewer.assigned || articleAuthorIds.has(reviewer.id)) return false

    const search = reviewerSearch.trim().toLowerCase()
    if (!search) return true

    return (
      reviewer.full_name.toLowerCase().includes(search) ||
      reviewer.email.toLowerCase().includes(search)
    )
  })

  const assignedCount = assignedReviewers.length

  // Cierra la lista cuando se hace clic fuera del buscador y sus resultados.
  useEffect(() => {
    if (!showReviewerOptions) return

    const handleClickOutside = (event: PointerEvent) => {
      const target = event.target

      if (
        target instanceof Node &&
        reviewerComboboxRef.current &&
        !reviewerComboboxRef.current.contains(target)
      ) {
        setShowReviewerOptions(false)
      }
    }

    document.addEventListener("pointerdown", handleClickOutside)

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside)
    }
  }, [showReviewerOptions])

  useEffect(() => {
    const fetchSessionData = async () => {
      const sessionIdString = localStorage.getItem("selectedSession")

      if (!sessionIdString) {
        navigate({ to: "/dashboard" })
        return
      }

      try {
        const sessionData: Session = await getSession(sessionIdString)

        setSessionTitle(sessionData.title)
        setSessionId(sessionData.id.toString())

        const articlesData = await getArticleBySessionId(sessionData.id)
        setArticles(articlesData)
      } catch (error) {
        console.error("Error fetching session data:", error)
        toast.error("No se pudieron cargar los datos de la sesión.")
      } finally {
        setLoadingTitle(false)
        setLoadingArticles(false)
      }
    }

    fetchSessionData()
  }, [navigate])

  const handleOpenAssignment = async (article: Article) => {
    setSelectedArticle(article)
    setReviewers([])
    setArticleReviews([])
    setReviewerSearch("")
    setShowReviewerOptions(false)
    setLoadingReviewers(true)

    try {
      const [reviewersData, reviewsData] = await Promise.all([
        getReviewersByArticle(Number(article.id)),
        getReviewsByArticle(Number(article.id)),
      ])

      const reviewersWithAssigned = (reviewersData ?? []).map((reviewer) => ({
        ...reviewer,
        assigned: reviewer.assigned ?? false,
      })) as CompleteReviewerInfo[]

      reviewersWithAssigned.sort(
        (a, b) => Number(b.assigned) - Number(a.assigned),
      )

      setReviewers(reviewersWithAssigned)

      // Relacionamos cada revisión con el ID de su revisor.
      setArticleReviews(
        (reviewsData.reviews ?? []) as ArticleReviewInfo[],
      )
    } catch (error) {
      console.error("Error fetching reviewers or reviews:", error)
      toast.error("No se pudieron cargar los revisores o sus revisiones.")
      setReviewers([])
      setArticleReviews([])
    } finally {
      setLoadingReviewers(false)
    }
  }

  const handleCloseAssignment = (open: boolean) => {
    if (!open && processingReviewerId === null) {
      setSelectedArticle(null)
      setReviewers([])
      setArticleReviews([])
      setReviewerSearch("")
      setShowReviewerOptions(false)
    }
  }

  const handleAssign = async (reviewerId: number) => {
    if (!selectedArticle || processingReviewerId !== null) {
      return
    }

    if (!user) {
      toast.error("No se pudo identificar al usuario autenticado.")
      return
    }

    setProcessingReviewerId(reviewerId)

    try {
      await assignReviewerToArticle(
        reviewerId,
        Number(selectedArticle.id),
        Number(user.id),
      )

      setReviewers((previous) =>
        previous.map((reviewer) =>
          reviewer.id === reviewerId
            ? { ...reviewer, assigned: true }
            : reviewer,
        ),
      )

      setArticles((previous) =>
        previous.map((article) =>
          article.id === selectedArticle.id
            ? {
              ...article,
              assigned_reviewers: (article.assigned_reviewers ?? 0) + 1,
            }
            : article,
        ),
      )

      setReviewerSearch("")
      setShowReviewerOptions(false)
      toast.success("Revisor asignado correctamente.")
    } catch (error) {
      console.error("Error assigning reviewer:", error)
      toast.error("No se pudo asignar el revisor.")
    } finally {
      setProcessingReviewerId(null)
    }
  }

  const handleRemove = async (reviewerId: number) => {
    if (!selectedArticle || processingReviewerId !== null) {
      return
    }

    // Protección adicional: no permitir quitar revisores que ya revisaron.
    const hasReviewed = articleReviews.some(
      (review) => review.reviewer === reviewerId,
    )

    if (hasReviewed) {
      toast.error("No se puede quitar un revisor que ya completó su revisión.")
      return
    }

    setProcessingReviewerId(reviewerId)

    try {
      await removeReviewerFromArticle(
        reviewerId,
        Number(selectedArticle.id),
      )

      setReviewers((previous) =>
        previous.map((reviewer) =>
          reviewer.id === reviewerId
            ? { ...reviewer, assigned: false }
            : reviewer,
        ),
      )

      setArticles((previous) =>
        previous.map((article) =>
          article.id === selectedArticle.id
            ? {
              ...article,
              assigned_reviewers: Math.max(
                0,
                (article.assigned_reviewers ?? 0) - 1,
              ),
            }
            : article,
        ),
      )

      toast.success("Asignación eliminada correctamente.")
    } catch (error) {
      console.error("Error removing reviewer:", error)
      toast.error("No se pudo quitar la asignación.")
    } finally {
      setProcessingReviewerId(null)
    }
  }

  if (loadingTitle) {
    return (
      <div className="max-w-3xl mx-auto p-6 text-center">
        <h1 className="text-3xl font-bold mb-10 text-gray-400 animate-pulse">
          Cargando...
        </h1>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-3xl font-bold text-center mb-10">
        Sesión #{sessionId}:<br />
        {sessionTitle}
      </h1>

      <div className="flex flex-col gap-4 mb-10">
        <div className="bg-white border border-gray-300 rounded-xl shadow-sm p-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="bg-gray-100 rounded-lg p-3">
              <ClipboardCheck size={32} className="text-gray-700" />
            </div>

            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Corte de sesión
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Definí el criterio de corte para esta sesión.
              </p>
            </div>
          </div>

          <Link
            to="/chairs/selection/selection-method"
            search={{ method: "cutoff", value: "" }}
            className="shrink-0 bg-gray-800 text-white px-5 py-2.5 rounded-lg font-medium hover:bg-gray-700 transition"
          >
            Seleccionar corte
          </Link>
        </div>

        <div className="bg-white border border-gray-300 rounded-xl shadow-sm p-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="bg-gray-100 rounded-lg p-3">
              <UserSearch size={32} className="text-gray-700" />
            </div>

            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Revisores de la sesión
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Consultá y buscá el padrón de revisores disponibles.
              </p>
            </div>
          </div>

          <Link
            to="/chairs/reviewers"
            className="shrink-0 bg-gray-800 text-white px-5 py-2.5 rounded-lg font-medium hover:bg-gray-700 transition"
          >
            Ver revisores
          </Link>
        </div>
      </div>

      <div>
        <h2 className="text-2xl font-bold mb-4">
          Artículos de la sesión
        </h2>

        {loadingArticles ? (
          <p className="text-gray-500">Cargando artículos...</p>
        ) : articles.length === 0 ? (
          <p className="text-gray-500">No hay artículos en esta sesión.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-300 shadow-sm">
            <table className="w-full bg-white">
              <thead className="bg-gray-100 border-b border-gray-300">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold text-gray-700">
                    Artículo
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-700">
                    Tipo
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-700">
                    Estado
                  </th>
                  <th className="text-center px-4 py-3 font-semibold text-gray-700">
                    Revisiones
                  </th>
                  <th className="text-center px-4 py-3 font-semibold text-gray-700">
                    Promedio
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-700">
                    Autores
                  </th>
                  <th className="text-center px-4 py-3 font-semibold text-gray-700">
                    Revisores
                  </th>
                </tr>
              </thead>

              <tbody>
                {articles.map((article) => (
                  <tr
                    key={article.id}
                    className="border-b border-gray-200 hover:bg-gray-50 transition"
                  >
                    <td className="px-4 py-4">
                      <p className="font-medium text-gray-900">
                        {article.title}
                      </p>
                    </td>

                    <td className="px-4 py-4 text-gray-700">
                      {article.type}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${statusColors[article.status]}`}
                      >
                        {statusLabels[article.status]}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-center text-gray-700">
                      <span className="font-semibold">
                        {article.completed_reviews ?? 0}
                      </span>
                      {" / "}
                      {article.assigned_reviewers ?? 0}
                    </td>

                    <td className="px-4 py-4 text-center text-gray-700">
                      {article.average_score != null
                        ? article.average_score.toFixed(1)
                        : "—"}
                    </td>

                    <td className="px-4 py-4 text-gray-700">
                      {article.authors
                        .map((author) => author.full_name)
                        .join(", ")}
                    </td>

                    <td className="px-4 py-4 text-center">
                      <button
                        type="button"
                        className="bg-gray-800 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition"
                        onClick={() => handleOpenAssignment(article)}
                      >
                        Gestionar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog
        open={selectedArticle !== null}
        onOpenChange={handleCloseAssignment}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-2xl max-h-[85vh] overflow-hidden flex flex-col gap-0 p-0 rounded-2xl border border-gray-200 shadow-2xl">
          <div className="bg-gray-50 border-b border-gray-200 px-6 py-5 pr-12">
            <DialogHeader className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-800 text-white shadow-sm">
                  <Users className="h-5 w-5" />
                </div>

                <div>
                  <DialogTitle className="text-xl font-bold tracking-tight text-gray-900">
                    Asignación de revisores
                  </DialogTitle>

                  <p className="mt-1 text-sm text-gray-500">
                    Administrá los revisores de este artículo.
                  </p>
                </div>
              </div>

              <DialogDescription className="pt-2 text-sm leading-relaxed text-gray-600">
                <span className="font-semibold text-gray-800">
                  Artículo:
                </span>{" "}
                {selectedArticle?.title}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {loadingReviewers ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-gray-200 py-12">
                <LoaderCircle className="h-8 w-8 animate-spin text-gray-500" />
                <p className="text-sm text-gray-500">
                  Cargando revisores...
                </p>
              </div>
            ) : (
              <div className="space-y-7">
                {/* Buscador y selector de revisores disponibles */}
                <section>
                  <div className="mb-3">
                    <h3 className="font-semibold text-gray-900">
                      Agregar revisores
                    </h3>
                    <p className="mt-0.5 text-sm text-gray-500">
                      Buscá por nombre o email y seleccioná a quién querés asignar.
                    </p>
                  </div>

                  <div className="relative" ref={reviewerComboboxRef}>
                    <div className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2.5 shadow-sm focus-within:border-gray-500 focus-within:ring-2 focus-within:ring-gray-100">
                      <Search className="h-4 w-4 shrink-0 text-gray-400" />
                      <input
                        type="text"
                        value={reviewerSearch}
                        onChange={(event) => {
                          setReviewerSearch(event.target.value)
                          setShowReviewerOptions(true)
                        }}
                        onFocus={() => setShowReviewerOptions(true)}
                        placeholder="Buscar revisor..."
                        className="w-full border-0 bg-transparent text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:ring-0"
                      />
                      {reviewerSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewerSearch("")
                            setShowReviewerOptions(true)
                          }}
                          className="rounded p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                          aria-label="Limpiar búsqueda"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {showReviewerOptions && (
                      <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                        {availableReviewers.length > 0 ? (
                          availableReviewers.map((reviewer) => (
                            <div
                              key={reviewer.id}
                              className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition hover:bg-gray-50"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium text-gray-900">
                                  {reviewer.full_name}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-gray-500">
                                  {reviewer.email}
                                </span>
                              </span>

                              <span className="flex shrink-0 items-center gap-2">
                                <span
                                  className={`rounded-md border px-2 py-1 text-xs font-medium ${
                                    interestColors[reviewer.interest] ??
                                    interestColors.ninguno
                                  }`}
                                >
                                  {interestLabels[reviewer.interest] ?? "No indicó"}
                                </span>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  disabled={processingReviewerId !== null}
                                  onClick={() => handleAssign(reviewer.id)}
                                  aria-label={`Asignar a ${reviewer.full_name}`}
                                  className="h-8 w-8 shrink-0 rounded-md text-gray-600 hover:bg-gray-200 hover:text-gray-900"
                                >
                                  {processingReviewerId === reviewer.id ? (
                                    <LoaderCircle className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Plus className="h-4 w-4" />
                                  )}
                                </Button>
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="px-3 py-4 text-center text-sm text-gray-500">
                            {reviewers.some(
                              (reviewer) =>
                                !reviewer.assigned && !articleAuthorIds.has(reviewer.id),
                            )
                              ? "No se encontraron revisores con esa búsqueda."
                              : "No hay más revisores disponibles para asignar."}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                    <span>
                      {reviewers.filter(
                        (reviewer) =>
                          !reviewer.assigned && !articleAuthorIds.has(reviewer.id),
                      ).length}{" "}
                      disponibles
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowReviewerOptions((current) => !current)}
                      className="font-medium text-gray-600 hover:text-gray-900"
                    >
                      {showReviewerOptions ? "Ocultar resultados" : "Mostrar resultados"}
                    </button>
                  </div>
                </section>

                {/* Lista independiente de revisores ya asignados */}
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-gray-900">
                        Revisores asignados
                      </h3>
                      <p className="mt-0.5 text-sm text-gray-500">
                        Personas asignadas a este artículo.
                      </p>
                    </div>
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
                      {assignedCount}
                    </span>
                  </div>

                  {assignedReviewers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-5 py-8 text-center">
                      <Users className="mx-auto mb-2 h-6 w-6 text-gray-400" />
                      <p className="text-sm font-medium text-gray-700">
                        Todavía no hay revisores asignados
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Usá el buscador para agregar revisores al artículo.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-gray-200 divide-y divide-gray-200">
                      {assignedReviewers.map((reviewer) => {
                        const review = articleReviews.find(
                          (item) => item.reviewer === reviewer.id,
                        )
                        const hasReviewed = Boolean(review)
                        const isProcessing = processingReviewerId === reviewer.id

                        return (
                          <div
                            key={reviewer.id}
                            className="flex items-center justify-between gap-3 bg-white p-4"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-800 text-sm font-bold text-white">
                                {reviewer.full_name
                                  .split(" ")
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .map((part) => part[0])
                                  .join("")
                                  .toUpperCase()}
                              </div>

                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-gray-900">
                                  {reviewer.full_name}
                                </p>
                                <p className="truncate text-xs text-gray-500">
                                  {reviewer.email}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <span
                                    className={`rounded-md border px-2 py-1 text-xs font-medium ${
                                      interestColors[reviewer.interest] ??
                                      interestColors.ninguno
                                    }`}
                                  >
                                    {interestLabels[reviewer.interest] ?? "No indicó"}
                                  </span>

                                  {hasReviewed && review && (
                                    <span className="rounded-md border border-green-200 bg-green-50 px-2 py-1 text-xs font-semibold text-green-800">
                                      {scoreLabels[review.score] ?? `Valor ${review.score}`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {hasReviewed ? (
                              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-green-200 bg-green-100 px-2.5 py-1.5 text-xs font-semibold text-green-800">
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                Completado
                              </span>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={processingReviewerId !== null}
                                onClick={() => handleRemove(reviewer.id)}
                                className="shrink-0 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                              >
                                {isProcessing ? (
                                  <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 className="mr-1.5 h-4 w-4" />
                                )}
                                Quitar
                              </Button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-gray-200 bg-gray-50 px-6 py-4">
            <p className="hidden text-xs text-gray-500 sm:block">
              Gestioná los revisores asignados a este artículo.
            </p>

            <Button
              type="button"
              variant="outline"
              onClick={() => handleCloseAssignment(false)}
              disabled={processingReviewerId !== null}
              className="ml-auto border-gray-300 bg-white px-5 hover:bg-gray-100"
            >
              Cerrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
