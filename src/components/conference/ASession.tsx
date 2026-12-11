/* Componente que muestra una sesión individual */

import { useState, useEffect, useCallback } from 'react';
import { axiosInstance as api } from '@/services/api';
import { deleteSession, type Session } from '@/services/sessionServices';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Route } from '@/routes/_auth/conference/session/$id';
import { formatearFecha } from './formatearFecha';
import { Button } from '../ui/button';
import ModalEliminar from './ModalDelete';
import { useNavigate } from '@tanstack/react-router';
import EditarSession from './SessionEdit';
import {
  getArticleBySessionId,
  type Article,
} from '@/services/articleServices';
import { toast } from 'sonner';
import { SearchBar } from './ConferenceSearch';
import SessionArticleCard from './SessionArticleCard';
import { Tabs, TabsList, TabsTrigger } from '../ui/tabs';
import Statistics from './Statistics';
import { useAuth } from '@/contexts/AuthContext';
import Breadcrumb from '../ui/breadcrumb';
import { useRole } from '@/contexts/RoleContext';
import { canManageSessions } from './sessionPermissions';
import ResolveReviewerAssignmentsDialog from './ResolveReviewerAssignmentsDialog';

function ASession() {
  const sessionInicial = Route.useLoaderData();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(sessionInicial);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [verEstadisticas, setVerEstadisticas] = useState(false);
  const [articles, setArticles] = useState<Article[] | []>([]);
  const [filteredArticles, setFilteredArticles] = useState<Article[] | []>([]);
  const navigate = useNavigate();
  const navigateToSession = Route.useNavigate();
  const { editar, deshabilitar, resolverRevisiones, resolverNotificacion } = Route.useSearch();
  const { user } = useAuth();
  const { selectedRole } = useRole();
  const canManage = canManageSessions(user, session?.conference);
  const conferenceId = session?.conference?.id;

  const fetchSession = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get(`/api/session/${sessionInicial.id}/`);
      setSession(response.data);
    } catch (error) {
      console.error('Error al cargar la sesión:', error);
    } finally {
      setLoading(false);
    }
  }, [sessionInicial.id]);

  const handleSessionUpdated = async () => {
    if (editar === 'true') {
      await navigateToSession({
        search: (previous) => ({ ...previous, editar: undefined }),
        replace: true,
      });
    }
    await fetchSession();
  };

  const closeReviewerResolution = async () => {
    await navigateToSession({
      search: (previous) => ({
        ...previous,
        resolverRevisiones: undefined,
        resolverNotificacion: undefined,
      }),
      replace: true,
    });
  };

  const markReviewerResolutionComplete = useCallback(() => {
    if (!resolverNotificacion) return;
    try {
      window.sessionStorage.setItem(
        `resolved-session-notification-${resolverNotificacion}`,
        'true',
      );
    } catch (storageError) {
      console.error('Could not persist session notification completion:', storageError);
      toast.error('No se pudo guardar el estado de resolución de la notificación.');
    }
  }, [resolverNotificacion]);

  const handleEliminarSession = () => {
    setShowDeleteModal(true);
  };

  const onDelete = async () => {
    try {
      await deleteSession(String(session!.id), user!.id);
      toast.warning('Sesión eliminada');
      navigate({ to: `/conference/${session!.conference?.id}` });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Error al eliminar la sesión'
      );
    }
  };

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    const fetchArticles = async () => {
      const response = await getArticleBySessionId(session!.id);
      setArticles(response);
      setFilteredArticles(response);
    };

    if (session) fetchArticles();
  }, [session]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col mt-5 px-8 w-full gap-2 ">
      <Breadcrumb
        items={[
          { label: 'Home', to: '/conference/view' },
          {
            label: 'Conferencia',
            to: `/conference/${session!.conference?.id}`,
          },
          { label: 'Sesión' },
        ]}
      />
      <div className="flex flex-col gap-1 bg-card rounded shadow border border-gray-200 p-5 w-full">
        <div className="flex justify-between items-center">
          <h1 className="text-lg sm:text-2xl font-bold">
            {session!.title.toUpperCase()}
          </h1>

          {canManage && (
            <EditarSession
              session={session!}
              onSessionUpdated={handleSessionUpdated}
              initiallyOpen={editar === 'true'}
              returnToUserId={deshabilitar}
            />
          )}
        </div>
        <p className="text-sm">
          Deadline {session!.deadline ? formatearFecha(session!.deadline) : 'Sin fecha'}
        </p>
        {selectedRole?.role === 'revisor' &&
          conferenceId !== undefined &&
          selectedRole.conferenceId === conferenceId && (
            <Button
              size={'sm'}
              className="w-fit cursor-pointer"
              onClick={() =>
                navigate({
                  to: '/reviewer/bidding',
                  search: { conferenceId, sessionId: session!.id },
                })
              }
            >
              Bidding de la sesión
            </Button>
          )}
      </div>

      <div className="flex flex-col bg-card rounded shadow border border-gray-200 p-5 w-full gap-2">
        <h2 className="text-1xl font-bold">
          Cupo máximo de artículos aceptados
        </h2>
        <span className="font-medium text-2xl text-blue-800">
          {session!.capacity}
        </span>
        <h2 className="text-1xl font-bold">Chairs</h2>
        <p>
          {session!.chairs_detail?.map((ch) => {
            return <span key={ch.id}>{ch.full_name} </span>;
          })}
        </p>
      </div>

      <div className="flex justify-center items-center my-3">
        <Tabs
          value={verEstadisticas ? 'estadisticas' : 'articulos'}
          onValueChange={(v) => setVerEstadisticas(v === 'estadisticas')}
          className="flex items-center"
        >
          <TabsList className="py-5 shadow">
            <TabsTrigger
              value="articulos"
              className="cursor-pointer data-[state=active]:font-bold p-4 text-lg"
            >
              Artículos
            </TabsTrigger>
            <TabsTrigger
              value="estadisticas"
              className="cursor-pointer data-[state=active]:font-bold p-4 text-lg"
            >
              Estadísticas
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex flex-col bg-card rounded shadow border border-gray-200 p-5 w-full gap-4">
        {verEstadisticas ? (
          <Statistics
            fromConference={false}
            acceptedArticles={
              articles.filter((a) => a.status === 'accepted').length
            }
            regularArticles={
              articles.filter((a) => a.type === 'regular').length
            }
            posterArticles={articles.filter((a) => a.type === 'poster').length}
            totalArticles={articles.length}
          />
        ) : (
          <>
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-1xl font-bold">Artículos</h2>
                <div className="flex w-full sm:w-auto sm:justify-end">
                  <Button
                    size={'lg'}
                    onClick={() => navigate({ to: '/article/create', search: { conferenceId: conferenceId, sessionId: session?.id } })}
                    className="w-full cursor-pointer text-base sm:w-auto"
                  >
                    <Plus size={16} />
                    Crear artículo
                  </Button>
                </div>
              </div>
              <SearchBar
                datos={articles}
                setResultados={setFilteredArticles}
                campos={['title']}
              />
            </div>
            {filteredArticles.length > 0 ? (
              filteredArticles.map((article) => (
                <SessionArticleCard key={article.id} article={article} />
              ))
            ) : articles.length > 0 ? (
              <p className="text-center py-4 text-muted-foreground">
                No hay coincidencias.
              </p>
            ) : (
              <p>No hay artículos asignados</p>
            )}
          </>
        )}
      </div>
      <div className="flex flex-col sm:flex-row justify-between items-center mt-5 m-2 gap-3">
        <div></div>

        {canManage && articles.length == 0 && (
          <Button
            variant="destructive"
            onClick={handleEliminarSession}
            className="flex items-center gap-2 cursor-pointer bg-red-900 text-white hover:bg-red-700"
          >
            <Trash2 size={16} />
            Eliminar sesión
          </Button>
        )}
      </div>

      {showDeleteModal && (
        <ModalEliminar
          onDelete={onDelete}
          title={session!.title}
          isConference={false}
          cerrar={() => setShowDeleteModal(false)}
        />
      )}
      {canManage && resolverRevisiones === 'true' && user && session && (
        <ResolveReviewerAssignmentsDialog
          sessionId={session.id}
          sessionTitle={session.title}
          conferenceTitle={session.conference?.title ?? 'Conferencia'}
          assignedById={Number(user.id)}
          onComplete={markReviewerResolutionComplete}
          onClose={() => void closeReviewerResolution()}
        />
      )}
    </div>
  );
}

export default ASession;
