import { createFileRoute, redirect } from '@tanstack/react-router'
import { ActivityTimeline } from '@/components/activity/ActivityTimeLine'

function positiveId(value: unknown): number | undefined {
  const parsed = typeof value === 'string' ? Number(value) : value
  return typeof parsed === 'number' && Number.isInteger(parsed) && parsed > 0
    ? parsed
    : undefined
}

export const Route = createFileRoute('/_auth/activity/$userId')({
  validateSearch: (search: Record<string, unknown>) => ({
    conferenceId: positiveId(search.conferenceId),
    sessionId: positiveId(search.sessionId),
  }),
  beforeLoad: ({ context, params }) => {
    const isAdmin = context.user.role === 'admin'
    const isOwnHistory = String(context.user.id) === params.userId

    if (!isAdmin && !isOwnHistory) {
      throw redirect({ to: '/dashboard' })
    }
  },
  component: UserActivityPage,
})

function UserActivityPage() {
  const { userId } = Route.useParams()
  const { conferenceId, sessionId } = Route.useSearch()

  return (
    <ActivityTimeline
      userId={Number(userId)}
      conferenceId={conferenceId}
      sessionId={sessionId}
      backToUsers
    />
  )
}
