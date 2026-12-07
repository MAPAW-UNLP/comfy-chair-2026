import { createFileRoute, redirect } from '@tanstack/react-router'
import { ActivityTimeline } from '@/components/activity/ActivityTimeLine'
import { getUserFullData } from '@/services/userServices'

export const Route = createFileRoute('/_auth/activity')({
  beforeLoad: async ({ context }) => {
    if (context.user.role === 'admin') return

    const conferences = await getUserFullData()
    const isChair = conferences.some((conference) =>
      conference.roles.some(
        (role) => role.trim().toLowerCase() === 'chair',
      ),
    )

    if (!isChair) {
      throw redirect({ to: '/dashboard' })
    }
  },
  component: GlobalActivityPage,
})

function GlobalActivityPage() {
  return <ActivityTimeline />
}