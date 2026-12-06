#!/bin/bash

# Script de inicio completo para demostración de ComfyChair
# Inicia: Backend Django + Frontend Vite + Expo Mobile
# Incluye: Configuración automática de red local y modo demo
#
# Ubicación: comfy-chair-2026/demo/demo-start.sh
# Layout esperado:
#   COMFYCHAIR/
#   ├── comfy-chair-api-2026/
#   └── comfy-chair-2026/
#       └── demo/
#           ├── demo-start.sh
#           └── mobile/

set -e

# Colores
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# Detectar directorios base
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
API_DIR="$(cd "$FRONTEND_DIR/../comfy-chair-api-2026" 2>/dev/null && pwd || true)"
MOBILE_DIR="$SCRIPT_DIR/mobile"

if [ -z "$API_DIR" ] || [ ! -d "$API_DIR" ]; then
    echo -e "${RED}❌ No se encontró el backend en ../comfy-chair-api-2026${NC}"
    echo -e "   Se espera la estructura: COMFYCHAIR/comfy-chair-api-2026 junto a COMFYCHAIR/comfy-chair-2026"
    exit 1
fi

cd "$SCRIPT_DIR"

# Detectar IP local
HOST_IP=$(hostname -I | awk '{print $1}')

echo -e "${BLUE}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║           ComfyChair - Demo en Celular                  ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${GREEN}📱 IP de esta máquina:${NC} ${HOST_IP}"
echo -e "${GREEN}🌐 Puerto Frontend:${NC} 5173"
echo -e "${GREEN}🔌 Puerto Backend:${NC} 8000"
echo ""

# Selector de modo demo
echo -e "${YELLOW}Selecciona el modo de demostración:${NC}"
echo "  1. ${GREEN}Bidding Activo${NC}      - Selección de intereses (más interactivo)"
echo "  2. ${GREEN}Revisión Activa${NC}     - Artículos asignados y reviews"
echo "  3. ${GREEN}Pre-Bidding${NC}         - Conferencia aún no comenzó"
echo "  4. ${GREEN}Post-Revisión${NC}       - Todo finalizado"
echo "  5. ${GREEN}Entre Fases${NC}         - Bidding cerrado, revisión no abre"
echo ""
read -p "Modo [1-5, por defecto 1]: " MODE_CHOICE

# Configurar modo demo
MODE_CHOICE=${MODE_CHOICE:-1}
case "$MODE_CHOICE" in
    1) DEMO_MODE="bidding" ;;
    2) DEMO_MODE="review" ;;
    3) DEMO_MODE="pre-bidding" ;;
    4) DEMO_MODE="post-review" ;;
    5) DEMO_MODE="entre-fases" ;;
    *) DEMO_MODE="bidding" ;;
esac

echo ""
echo -e "${GREEN}✅ Modo seleccionado:${NC} ${DEMO_MODE}"
echo ""

# Aplicar configuración de modo demo
echo -e "${BLUE}📝 Configurando modo demo...${NC}"
"$SCRIPT_DIR/demo-mode.sh" "$DEMO_MODE" > /dev/null 2>&1

# Cargar datos demo
echo -e "${BLUE}🌱 Cargando datos de demostración...${NC}"
cd "$API_DIR"
if [ -d ".venv" ]; then
    source .venv/bin/activate
fi

# Ejecutar migraciones
echo -e "${BLUE}📦 Ejecutando migraciones...${NC}"
python manage.py migrate --run-syncdb > /dev/null 2>&1
echo -e "${GREEN}✓${NC} Migraciones completadas"

python seed_demo.py > /dev/null 2>&1
echo -e "${GREEN}✓${NC} Datos demo cargados (usuarios, conferencias, artículos)"

# Iniciar Backend Django con DEMO_MODE
echo -e "${BLUE}🚀 Iniciando backend Django (con DEMO_MODE=1)...${NC}"
export DEMO_MODE=1
python manage.py runserver 0.0.0.0:8000 > /tmp/django-demo.log 2>&1 &
BACKEND_PID=$!
sleep 3
echo -e "${GREEN}✓${NC} Backend iniciado (PID: ${BACKEND_PID})"

# Iniciar Frontend Vite
echo -e "${BLUE}🎨 Iniciando frontend Vite...${NC}"
cd "$FRONTEND_DIR"
npm run dev > /tmp/vite-demo.log 2>&1 &
FRONTEND_PID=$!
sleep 3
echo -e "${GREEN}✓${NC} Frontend iniciado (PID: ${FRONTEND_PID})"

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║                    DEMO LISTA! 🎉                       ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${GREEN}📱 Acceso desde el celular:${NC}"
echo -e "   ${YELLOW}http://${HOST_IP}:5173${NC}"
echo ""
echo -e "${GREEN}🔐 Credenciales de prueba:${NC}"
echo -e "   Email:    ${YELLOW}revisor@demo.com${NC}"
echo -e "   Password: ${YELLOW}Demo1234${NC}"
echo ""
echo -e "${GREEN}📧 Otros usuarios disponibles:${NC}"
echo -e "   ${YELLOW}chair@demo.com${NC} / Demo1234 (Chair)"
echo -e "   ${YELLOW}autor@demo.com${NC} / Demo1234 (Autor)"
echo ""
echo -e "${GREEN}🎯 Modo demo activo:${NC} ${DEMO_MODE}"
echo ""
echo -e "${YELLOW}Para cambiar de modo durante la demo:${NC}"
echo -e "   ${BLUE}./demo/demo-mode.sh <modo>${NC}"
echo -e "   Luego reinicia el frontend: ${BLUE}npm run dev${NC}"
echo ""
echo -e "${BLUE}📱 Iniciando Expo (escanea el QR con Expo Go)...${NC}"
echo ""

# Iniciar Expo en foreground para mostrar el QR
cd "$MOBILE_DIR"
npx expo start

# Función de limpieza
cleanup() {
    echo ""
    echo -e "${YELLOW}🛑 Deteniendo servicios...${NC}"
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    # Matar todos los procesos de expo
    pkill -f "expo start" 2>/dev/null
    echo -e "${GREEN}✅ Todos los servicios detenidos${NC}"
    exit 0
}

trap cleanup SIGINT SIGTERM

# El script se mantiene corriendo porque Expo está en foreground
