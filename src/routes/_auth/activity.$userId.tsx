import { createFileRoute, redirect } from '@tanstack/react-router'
import { ActivityTimeline } from '@/components/activity/ActivityTimeLine'

export const Route = createFileRoute('/_auth/activity/$userId')({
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

  return (
    <ActivityTimeline
      userId={Number(userId)}
      backToUsers
    />
  )
}
