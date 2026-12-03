# ComfyChair Mobile - Expo SDK 58

App móvil para demostrar ComfyChair en un celular durante exposiciones.

**Stack**: Expo SDK 58 + React Native 0.88 + React 19 + WebView 14

## Requisitos

- Node.js 18+
- Expo Go app instalada en el celular
- Celular y computadora en la misma red WiFi

## Configuración

### 1. Verificar IP local

La IP se detecta automáticamente, pero si falla, edita `App.js`:

```javascript
return '192.168.0.58'; // <-- Tu IP aquí
```

Para encontrar tu IP:
- **Linux**: `hostname -I`
- **macOS**: `ifconfig | grep "inet "`
- **Windows**: `ipconfig`

### 2. Iniciar los 3 servicios

**Backend Django (Terminal 1):**
```bash
cd ../../comfy-chair-api-2026
source .venv/bin/activate
DEMO_MODE=1 python manage.py runserver 0.0.0.0:8000
```

**Frontend Vite (Terminal 2):**
```bash
cd ../..
npm run dev
```

**Expo (Terminal 3):**
```bash
npm install
npm start
```

Escanea el código QR con **Expo Go** en tu celular.

### O con un solo script

```bash
cd ..
./demo-start.sh
```

## Arquitectura de red

```
[Celular con Expo Go]
    ↓ WebView (React Native WebView 14)
http://<IP-PC>:5173  →  Vite dev server (host: 0.0.0.0)
    ↓ API calls (detecta window.__API_BASE__)
http://<IP-PC>:8000  →  Django API (0.0.0.0:8000)
```

## Troubleshooting

| Problema | Solución |
|----------|----------|
| La app no carga | Verifica que celular y PC estén en la misma WiFi |
| Error de conexión al API | Verifica que Django corra con `0.0.0.0:8000` |
| Puerto 8081 ocupado | Expo usa automáticamente el siguiente puerto libre |
| Firewall bloquea | Abre puertos 5173 y 8000 en tu firewall |
