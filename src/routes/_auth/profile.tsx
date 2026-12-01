import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ActivityTimeline } from '@/components/activity/ActivityTimeLine'

export const Route = createFileRoute('/_auth/profile')({
  component: ProfilePage,
})

function ProfilePage() {
  const { user } = Route.useRouteContext()

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-background p-4 md:p-8">
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Información Personal</CardTitle>
          </CardHeader>

          <CardContent className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">Nombre</p>
              <p className="font-medium">{user.full_name}</p>
            </div>

            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="text-sm font-medium">{user.email}</p>
            </div>

            <div>
              <p className="text-sm text-muted-foreground">Afiliación</p>
              <p className="font-medium">{user.affiliation}</p>
            </div>

            <Link to="/dashboard/update" className="block pt-1">
              <Button variant="outline" size="sm" className="w-full">
                Actualizar Datos
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden">
          <CardContent className="p-4 sm:p-6">
            <ActivityTimeline
              userId={Number(user.id)}
              compact
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}