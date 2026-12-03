import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Mail, UserCheck, Users } from "lucide-react";

interface Revisor {
  id: number;
  full_name: string;
  email: string;
  invitation_status: "pending" | "accepted" | "rejected" | "expired" | null;
}

export function SessionReviewers() {
  const navigate = useNavigate();
  const [revisores, setRevisores] = useState<Revisor[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);

  // Pestaña activa: 'pending_or_new' (Por invitar / Invitados) o 'committee' (Aceptados)
  const [activeTab, setActiveTab] = useState<"pending_or_new" | "committee">("pending_or_new");

  // Estados para invitar por correo
  const [inviteEmail, setInviteEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  useEffect(() => {
    const fetchReviewers = async () => {
      const sessionIdString = localStorage.getItem("selectedSession");
      const token = localStorage.getItem("authToken");

      if (!sessionIdString) return;

      try {
        const response = await fetch(`http://localhost:8000/user/sessions/${sessionIdString}/reviewers/`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: token ? `Bearer ${token}` : "",
          },
        });

        if (!response.ok) {
          throw new Error("Error al obtener los datos");
        }

        const data = await response.json();
        setRevisores(data);
      } catch (error) {
        console.error("Error obteniendo revisores:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchReviewers();
  }, []);

  // Invitar usuario ya registrado desde la lista
  const handleInvite = async (userId: number) => {
    const sessionIdString = localStorage.getItem("selectedSession");
    const token = localStorage.getItem("authToken");

    if (!sessionIdString) return;

    try {
      const response = await fetch(`http://localhost:8000/api/sessions/${sessionIdString}/invite/${userId}/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
      });

      const data = await response.json();

      if (response.ok || data.error === "El usuario ya tiene una invitación para esta sesión") {
        setRevisores((prev) =>
          prev.map((rev) => (rev.id === userId ? { ...rev, invitation_status: "pending" } : rev))
        );
      } else {
        alert(data.error || "Error al invitar al revisor");
      }
    } catch (error) {
      console.error("Error enviando invitación:", error);
      alert("Error de conexión al intentar enviar la invitación.");
    }
  };

  // Invitar por correo electrónico (envía link de registro)
  const handleInviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const sessionIdString = localStorage.getItem("selectedSession");
    const token = localStorage.getItem("authToken");

    if (!sessionIdString || !inviteEmail.trim()) return;

    setSendingEmail(true);
    try {
      const response = await fetch(`http://localhost:8000/api/sessions/${sessionIdString}/invite-email/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({ email: inviteEmail.trim() }),
      });

      const data = await response.json();

      if (response.ok) {
        alert(data.message || "Invitación enviada por correo");
        // Si el correo pertenecía a un usuario que ya estaba en la lista, actualizamos su estado visual
        if (data.user_id) {
          setRevisores((prev) =>
            prev.map((rev) => (rev.id === data.user_id ? { ...rev, invitation_status: "pending" } : rev))
          );
        }
        setInviteEmail("");
      } else {
        alert(data.error || "No se pudo enviar la invitación por correo");
      }
    } catch (error) {
      console.error("Error invitando por correo:", error);
      alert("Error de conexión al enviar el correo.");
    } finally {
      setSendingEmail(false);
    }
  };

  // Separación de grupos según estado
  const committeeMembers = revisores.filter((r) => r.invitation_status === "accepted");
  const nonCommitteeMembers = revisores.filter((r) => r.invitation_status !== "accepted");

  const currentList = activeTab === "committee" ? committeeMembers : nonCommitteeMembers;

  // Filtro de búsqueda sobre la pestaña activa
  const filteredReviewers = currentList.filter(
    (revisor) =>
      revisor.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      revisor.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-3xl mx-auto p-6">
      {/* Botón volver */}
      <button
        onClick={() => navigate({ to: "/chairs/panel-session" })}
        className="flex items-center gap-2 mb-4 text-sm font-medium text-gray-600 hover:text-gray-900 transition"
      >
        <ArrowLeft size={18} />
        Volver a la sesión
      </button>

      <h1 className="text-3xl font-bold text-center mb-6">Revisores de la Sesión</h1>

      {/* Formulario de invitación por correo */}
      <form
        onSubmit={handleInviteByEmail}
        className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm mb-6 flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="email"
            required
            placeholder="Invitar por correo electrónico (envía link de registro)..."
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-800"
          />
        </div>
        <button
          type="submit"
          disabled={sendingEmail}
          className="bg-slate-800 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-700 transition disabled:opacity-50 whitespace-nowrap"
        >
          {sendingEmail ? "Enviando..." : "Enviar invitación"}
        </button>
      </form>

      {/* Tabs de separación */}
      <div className="flex gap-2 mb-4 bg-gray-200/70 p-1.5 rounded-xl">
        <button
          onClick={() => setActiveTab("pending_or_new")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition ${
            activeTab === "pending_or_new"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <Users size={16} />
          Por invitar / Invitados ({nonCommitteeMembers.length})
        </button>
        <button
          onClick={() => setActiveTab("committee")}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition ${
            activeTab === "committee"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-gray-600 hover:text-gray-900"
          }`}
        >
          <UserCheck size={16} />
          Comité de la Sesión ({committeeMembers.length})
        </button>
      </div>

      {/* Buscador */}
      <div className="mb-6">
        <input
          type="text"
          placeholder="Buscar por nombre o correo..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full p-3.5 bg-white border border-gray-300 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-800"
        />
      </div>

      {/* Listado */}
      {loading ? (
        <p className="text-center text-gray-500 animate-pulse font-semibold text-xl">Cargando revisores...</p>
      ) : (
        <div className="bg-white shadow-lg rounded-xl overflow-hidden border border-gray-200">
          {filteredReviewers.length > 0 ? (
            filteredReviewers.map((revisor) => (
              <div
                key={revisor.id}
                className="p-4 border-b border-gray-100 last:border-0 hover:bg-gray-50 flex justify-between items-center transition"
              >
                <div>
                  <div className="font-semibold text-gray-800 text-lg">{revisor.full_name}</div>
                  <div className="text-sm text-gray-500">{revisor.email}</div>
                </div>

                {activeTab === "committee" ? (
                  <span className="px-4 py-1.5 bg-emerald-100 text-emerald-800 text-sm rounded-full font-medium">
                    Miembro del Comité
                  </span>
                ) : (
                  <button
                    onClick={() => handleInvite(revisor.id)}
                    disabled={revisor.invitation_status !== null}
                    className={`px-5 py-2 rounded-lg text-sm font-medium shadow-sm transition ${
                      revisor.invitation_status !== null
                        ? "bg-gray-200 text-gray-500 cursor-not-allowed"
                        : "bg-slate-800 text-white hover:bg-slate-700"
                    }`}
                  >
                    {revisor.invitation_status === "pending"
                      ? "Invitado"
                      : revisor.invitation_status === "rejected"
                      ? "Rechazada"
                      : revisor.invitation_status === "expired"
                      ? "Vencida"
                      : "Invitar"}
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-gray-500">
              {activeTab === "committee"
                ? "Aún no hay revisores que hayan aceptado la invitación para esta sesión."
                : `No se encontraron revisores que coincidan con "${searchTerm}".`}
            </div>
          )}

          <div className="bg-slate-800 text-white p-3 text-center text-sm">
            Mostrando {filteredReviewers.length} de {currentList.length} revisores
          </div>
        </div>
      )}
    </div>
  );
}