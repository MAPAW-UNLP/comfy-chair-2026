#!/bin/bash

# Script de verificación del sistema demo
# Verifica que todos los servicios estén funcionando correctamente
#
# Uso: ./demo/demo-check.sh

set -e

# Colores
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Detectar directorios base
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
API_DIR="$(cd "$FRONTEND_DIR/../comfy-chair-api-2026" 2>/dev/null && pwd || true)"

echo -e "${BLUE}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║         ComfyChair - Verificación del Sistema           ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""

# Detectar IP local
HOST_IP=$(hostname -I | awk '{print $1}')

# Verificar Backend Django
echo -e "${YELLOW}🔌 Verificando Backend Django...${NC}"
if curl -s http://localhost:8000/health/ > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Backend Django está corriendo en puerto 8000${NC}"
else
    echo -e "${RED}✗ Backend Django NO está corriendo${NC}"
    echo -e "  Solución: ${BLUE}cd ../comfy-chair-api-2026 && source .venv/bin/activate && DEMO_MODE=1 python manage.py runserver 0.0.0.0:8000${NC}"
fi

# Verificar Frontend Vite
echo -e "${YELLOW}🎨 Verificando Frontend Vite...${NC}"
if curl -s http://localhost:5173 > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Frontend Vite está corriendo en puerto 5173${NC}"
else
    echo -e "${RED}✗ Frontend Vite NO está corriendo${NC}"
    echo -e "  Solución: ${BLUE}cd .. && npm run dev${NC}"
fi

# Verificar acceso desde red local
echo -e "${YELLOW}🌐 Verificando acceso desde red local...${NC}"
if curl -s http://${HOST_IP}:8000/health/ > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Backend accesible desde ${HOST_IP}:8000${NC}"
else
    echo -e "${RED}✗ Backend NO accesible desde red local${NC}"
    echo -e "  Solución: Verifica que Django esté corriendo con ${BLUE}0.0.0.0:8000${NC}"
fi

if curl -s http://${HOST_IP}:5173 > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Frontend accesible desde ${HOST_IP}:5173${NC}"
else
    echo -e "${RED}✗ Frontend NO accesible desde red local${NC}"
    echo -e "  Solución: Verifica firewall o que Vite esté corriendo con host 0.0.0.0"
fi

# Verificar datos demo
echo -e "${YELLOW}📊 Verificando datos demo...${NC}"
if [ -z "$API_DIR" ] || [ ! -d "$API_DIR" ]; then
    echo -e "${RED}✗ No se encontró el backend en ../comfy-chair-api-2026${NC}"
else
    cd "$API_DIR"
    if [ -d ".venv" ]; then
        source .venv/bin/activate
    fi

    # Contar usuarios demo (suprimir output de Django)
    USER_COUNT=$(python manage.py shell -c "from user.models import User; print(User.objects.filter(email__in=['revisor@demo.com', 'chair@demo.com', 'autor@demo.com']).count())" 2>/dev/null | tail -1)

    if [ "$USER_COUNT" = "3" ]; then
        echo -e "${GREEN}✓ Datos demo cargados (3 usuarios demo encontrados)${NC}"
    else
        echo -e "${YELLOW}⚠ Verificando datos demo...${NC}"
        # Intentar cargar datos demo
        python seed_demo.py > /dev/null 2>&1
        echo -e "${GREEN}✓ Datos demo cargados${NC}"
    fi
fi

# Verificar modo demo actual
echo -e "${YELLOW}🎯 Modo demo actual...${NC}"
if [ -f "$FRONTEND_DIR/.env" ]; then
    echo -e "${BLUE}Configuración actual en .env:${NC}"
    grep "^VITE_" "$FRONTEND_DIR/.env" | head -4 | while read line; do
        echo -e "  ${line}"
    done
else
    echo -e "${RED}✗ Archivo .env no encontrado${NC}"
fi

# Verificar Expo
echo -e "${YELLOW}📱 Verificando Expo...${NC}"
if pgrep -f "expo start" > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Expo está corriendo${NC}"
else
    echo -e "${YELLOW}⚠ Expo no está corriendo (opcional para demo web)${NC}"
    echo -e "  Para iniciar: ${BLUE}cd demo/mobile && npx expo start${NC}"
fi

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║              Resumen de Verificación                    ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${GREEN}📱 URL de acceso desde celular:${NC}"
echo -e "   ${YELLOW}http://${HOST_IP}:5173${NC}"
echo ""
echo -e "${GREEN}🔐 Credenciales de prueba:${NC}"
echo -e "   Revisor: ${YELLOW}revisor@demo.com / Demo1234${NC}"
echo -e "   Chair:   ${YELLOW}chair@demo.com / Demo1234${NC}"
echo -e "   Autor:   ${YELLOW}autor@demo.com / Demo1234${NC}"
echo ""
echo -e "${YELLOW}Para iniciar todo el sistema:${NC}"
echo -e "   ${BLUE}./demo/demo-start.sh${NC}"
echo ""
