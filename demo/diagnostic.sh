#!/bin/bash

# Diagnóstico completo de la demo ComfyChair
# Uso: ./demo/diagnostic.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
MOBILE_DIR="$SCRIPT_DIR/mobile"
API_DIR="$(cd "$FRONTEND_DIR/../comfy-chair-api-2026" 2>/dev/null && pwd || true)"

echo "╔══════════════════════════════════════════════════════════╗"
echo "║         DIAGNÓSTICO COMPLETO - ComfyChair              ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo ""

# 1. Verificar IP actual
echo "📡 1. Configuración de red:"
IP=$(hostname -I | awk '{print $1}')
echo "   IP actual: $IP"
echo "   Interfaces:"
ip addr show | grep "inet " | grep -v "127.0.0.1" | awk '{print "     - " $2}'
echo ""

# 2. Verificar servicios
echo "🔌 2. Servicios activos:"
if ps aux | grep -v grep | grep "manage.py runserver" > /dev/null; then
    echo "   ✅ Backend Django: $(ps aux | grep -v grep | grep 'manage.py runserver' | wc -l) proceso(s)"
    if curl -s http://$IP:8000/health/ | grep -q "ok"; then
        echo "   ✅ Backend accesible en http://$IP:8000"
    else
        echo "   ❌ Backend NO accesible en http://$IP:8000"
    fi
else
    echo "   ❌ Backend Django NO está corriendo"
fi

if ps aux | grep -v grep | grep "node.*vite" > /dev/null; then
    echo "   ✅ Frontend Vite: $(ps aux | grep -v grep | grep 'node.*vite' | wc -l) proceso(s)"
    if curl -s http://$IP:5173 | grep -q "html"; then
        echo "   ✅ Frontend accesible en http://$IP:5173"
    else
        echo "   ❌ Frontend NO accesible en http://$IP:5173"
    fi
else
    echo "   ❌ Frontend Vite NO está corriendo"
fi

if ps aux | grep -v grep | grep "expo start" > /dev/null; then
    echo "   ✅ Expo: $(ps aux | grep -v grep | grep 'expo start' | wc -l) proceso(s)"
else
    echo "   ❌ Expo NO está corriendo"
fi
echo ""

# 3. Verificar configuración de la app móvil
echo "📱 3. Configuración de la app móvil:"
if grep -q "$IP" "$MOBILE_DIR/App.js" 2>/dev/null; then
    echo "   ✅ IP $IP configurada en App.js"
else
    echo "   ❌ IP $IP NO está configurada en App.js"
    CURRENT_IP=$(grep "return '" "$MOBILE_DIR/App.js" 2>/dev/null | grep -o "[0-9.]*" | head -1)
    echo "   ⚠️  IP de fallback en App.js: $CURRENT_IP (la real se detecta por Expo)"
fi

if grep -q "usesCleartextTraffic.*true" "$MOBILE_DIR/app.json" 2>/dev/null; then
    echo "   ✅ usesCleartextTraffic habilitado"
else
    echo "   ❌ usesCleartextTraffic NO habilitado"
fi

if grep -q "mixedContentMode.*always" "$MOBILE_DIR/App.js" 2>/dev/null; then
    echo "   ✅ mixedContentMode=always configurado"
else
    echo "   ❌ mixedContentMode NO configurado correctamente"
fi
echo ""

# 4. Verificar CORS / ALLOWED_HOSTS
echo "🔒 4. Configuración backend (CORS / ALLOWED_HOSTS):"
if [ -z "$API_DIR" ] || [ ! -f "$API_DIR/comfy_chair/settings.py" ]; then
    echo "   ❌ No se encontró $API_DIR/comfy_chair/settings.py"
else
    if grep -q "$IP" "$API_DIR/comfy_chair/settings.py" 2>/dev/null; then
        echo "   ✅ IP $IP aparece en settings.py"
    else
        echo "   ⚠️  IP $IP no aparece explícitamente en settings.py"
    fi
    if grep -A5 "ALLOWED_HOSTS" "$API_DIR/comfy_chair/settings.py" 2>/dev/null | grep -q "$IP"; then
        echo "   ✅ IP $IP en ALLOWED_HOSTS"
    else
        echo "   ⚠️  IP $IP no está explícita en ALLOWED_HOSTS"
    fi
fi
echo ""

# 5. Test de login y endpoint demo
echo "🔐 5. Test de autenticación:"
LOGIN_RESPONSE=$(curl -s -X POST http://$IP:8000/user/login/ \
  -H "Content-Type: application/json" \
  -d '{"email":"revisor@demo.com","password":"Demo1234"}')
if echo "$LOGIN_RESPONSE" | grep -q '"status": *"ok"'; then
    echo "   ✅ Login exitoso"
    TOKEN=$(echo "$LOGIN_RESPONSE" | grep -o '"token": *"[^"]*' | cut -d'"' -f4)

    DEMO_RESPONSE=$(curl -s -H "Authorization: Bearer $TOKEN" http://$IP:8000/api/reviewer/demo/periods/)
    if echo "$DEMO_RESPONSE" | grep -q "bidding"; then
        echo "   ✅ Endpoint demo funcional"
        echo "   📊 Datos: $DEMO_RESPONSE"
    else
        echo "   ❌ Endpoint demo NO responde correctamente"
        echo "   💡 ¿Django corre con DEMO_MODE=1?"
        echo "   📊 Respuesta: $DEMO_RESPONSE"
    fi
else
    echo "   ❌ Login fallido: $LOGIN_RESPONSE"
fi
echo ""

# 6. Verificar firewall
echo "🔥 6. Estado del firewall:"
if command -v ufw &> /dev/null; then
    UFW_STATUS=$(sudo -n ufw status 2>/dev/null | head -1)
    if echo "$UFW_STATUS" | grep -q "inactive"; then
        echo "   ✅ UFW inactivo (sin restricciones)"
    elif [ -n "$UFW_STATUS" ]; then
        echo "   ⚠️  UFW activo: $UFW_STATUS"
    else
        echo "   ℹ️  No se pudo consultar UFW sin contraseña"
    fi
elif command -v firewall-cmd &> /dev/null; then
    FIREWALL_STATE=$(firewall-cmd --state 2>&1)
    if echo "$FIREWALL_STATE" | grep -q "running"; then
        echo "   ⚠️  FirewallD activo"
        echo "   Puertos abiertos:"
        firewall-cmd --list-ports 2>/dev/null
    else
        echo "   ✅ FirewallD inactivo"
    fi
else
    echo "   ℹ️  No se detectó firewall"
fi
echo ""

echo "╔══════════════════════════════════════════════════════════╗"
echo "║              FIN DEL DIAGNÓSTICO                        ║"
echo "╚══════════════════════════════════════════════════════════╝"
