#!/bin/bash

# Script para cambiar entre diferentes modos de demostración
# Uso: ./demo/demo-mode.sh [modo]
# Modos disponibles: bidding, review, pre-bidding, post-review, entre-fases

MODE=$1

# Detectar directorios base
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$FRONTEND_DIR/.env"

# Colores para output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

if [ -z "$MODE" ]; then
    echo -e "${BLUE}╔══════════════════════════════════════════════╗${NC}"
    echo -e "${BLUE}║     ComfyChair - Selector de Modo Demo       ║${NC}"
    echo -e "${BLUE}╚══════════════════════════════════════════════╝${NC}"
    echo ""
    echo "Modos disponibles:"
    echo "  1. ${GREEN}bidding${NC}       - Bidding activo (selección de intereses)"
    echo "  2. ${GREEN}review${NC}        - Revisión activa (artículos asignados)"
    echo "  3. ${GREEN}pre-bidding${NC}   - Pre-bidding (conferencia no comenzó)"
    echo "  4. ${GREEN}post-review${NC}   - Post-revisión (todo finalizado)"
    echo "  5. ${GREEN}entre-fases${NC}   - Entre fases (bidding cerrado, revisión no abre)"
    echo ""
    echo "Uso: $0 <modo>"
    echo "Ejemplo: $0 bidding"
    exit 0
fi

# Backup del archivo actual (si existe)
if [ -f "$ENV_FILE" ]; then
    cp "$ENV_FILE" "${ENV_FILE}.backup"
else
    touch "$ENV_FILE"
fi

case "$MODE" in
    1|bidding)
        echo -e "${YELLOW}🎯 Cambiando a modo: BIDDING ACTIVO${NC}"
        cat > "$ENV_FILE" << 'EOF'
# Modo: BIDDING ACTIVO
VITE_BIDDING_START=2026-01-01T00:00:00
VITE_BIDDING_END=2027-12-31T23:59:59
VITE_REVIEW_START=2027-01-01T00:00:00
VITE_REVIEW_END=2027-12-31T23:59:59
EOF
        ;;
    2|review)
        echo -e "${YELLOW}📝 Cambiando a modo: REVISIÓN ACTIVA${NC}"
        cat > "$ENV_FILE" << 'EOF'
# Modo: REVISIÓN ACTIVA
VITE_BIDDING_START=2026-01-01T00:00:00
VITE_BIDDING_END=2026-12-31T23:59:59
VITE_REVIEW_START=2026-01-01T00:00:00
VITE_REVIEW_END=2027-12-31T23:59:59
EOF
        ;;
    3|pre-bidding)
        echo -e "${YELLOW}⏳ Cambiando a modo: PRE-BIDDING${NC}"
        cat > "$ENV_FILE" << 'EOF'
# Modo: PRE-BIDDING
VITE_BIDDING_START=2027-01-01T00:00:00
VITE_BIDDING_END=2027-12-31T23:59:59
VITE_REVIEW_START=2027-01-01T00:00:00
VITE_REVIEW_END=2027-12-31T23:59:59
EOF
        ;;
    4|post-review)
        echo -e "${YELLOW}✅ Cambiando a modo: POST-REVISIÓN${NC}"
        cat > "$ENV_FILE" << 'EOF'
# Modo: POST-REVISIÓN
VITE_BIDDING_START=2025-01-01T00:00:00
VITE_BIDDING_END=2025-12-31T23:59:59
VITE_REVIEW_START=2025-01-01T00:00:00
VITE_REVIEW_END=2025-12-31T23:59:59
EOF
        ;;
    5|entre-fases)
        echo -e "${YELLOW}⚙️  Cambiando a modo: ENTRE FASES${NC}"
        cat > "$ENV_FILE" << 'EOF'
# Modo: ENTRE FASES
VITE_BIDDING_START=2026-01-01T00:00:00
VITE_BIDDING_END=2026-12-31T23:59:59
VITE_REVIEW_START=2027-01-01T00:00:00
VITE_REVIEW_END=2027-12-31T23:59:59
EOF
        ;;
    *)
        echo -e "${YELLOW}❌ Modo no reconocido: $MODE${NC}"
        echo "Modos válidos: bidding, review, pre-bidding, post-review, entre-fases"
        exit 1
        ;;
esac

echo -e "${GREEN}✅ Archivo .env actualizado correctamente${NC}"
echo ""
echo -e "${BLUE}⚠️  IMPORTANTE:${NC} Reinicia el servidor de desarrollo para aplicar los cambios:"
echo -e "   ${YELLOW}cd .. && npm run dev${NC}"
echo ""
echo "O usa el script completo:"
echo -e "   ${YELLOW}./demo/demo-start.sh${NC}"
echo ""
