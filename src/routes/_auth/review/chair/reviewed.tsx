import { createFileRoute } from "@tanstack/react-router"
import { ReviewedArticlesList } from "@/components/reviews/chair/list"

export const Route = createFileRoute("/_auth/review/chair/reviewed")({
  validateSearch: (search: Record<string, unknown>): { conferenceId?: string } => ({
    conferenceId: search.conferenceId == null ? undefined : String(search.conferenceId),
  }),
  component: ReviewedArticlesList,
})
