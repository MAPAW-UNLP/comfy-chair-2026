# ComfyChair - Demo Móvil

Sistema completo para presentar ComfyChair desde un celular usando Expo + WebView.

Este directorio vive dentro del repo `comfy-chair-2026` y asume que el backend
`comfy-chair-api-2026` está como carpeta hermana:

```
COMFYCHAIR/
├── comfy-chair-api-2026/     # Backend Django
└── comfy-chair-2026/         # Frontend React + Vite
    └── demo/
        ├── demo-start.sh
        ├── demo-check.sh
        ├── demo-mode.sh
        ├── diagnostic.sh
        ├── mobile/           # App Expo (WebView)
        └── README.md         # Este archivo
```

## 🚀 Inicio Rápido

```bash
# Desde la raíz del frontend
./demo/demo-start.sh
```

El script:

1. Te pide elegir un modo demo.
2. Aplica el `.env` correspondiente.
3. Corre migraciones y carga `seed_demo.py`.
4. Inicia Django en `0.0.0.0:8000` con `DEMO_MODE=1`.
5. Inicia Vite en `0.0.0.0:5173`.
6. Inicia Expo y muestra el QR para Expo Go.

## 📱 Configuración del Celular

1. Asegurate de que el celular esté en la misma red WiFi que la computadora.
2. Instalá **Expo Go**:
   - [Android Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent)
   - [iOS App Store](https://apps.apple.com/app/expo-go/id982107779)
3. Escaneá el QR que aparece en la terminal.
4. La app abre un WebView apuntando a `http://<IP-LOCAL>:5173`.

> La IP se detecta automáticamente desde Expo. Si falla, el fallback está en
> `demo/mobile/App.js` (`getHostIP`).

## 🎯 Modos de Demostración

| Modo | Comando | Qué muestra |
|------|---------|-------------|
| Bidding Activo | `./demo/demo-mode.sh bidding` | Lista de artículos y selector de intereses |
| Revisión Activa | `./demo/demo-mode.sh review` | Artículos asignados y formularios de review |
| Pre-Bidding | `./demo/demo-mode.sh pre-bidding` | Conferencia aún no comenzó |
| Post-Revisión | `./demo/demo-mode.sh post-review` | Todo finalizado, historial completo |
| Entre Fases | `./demo/demo-mode.sh entre-fases` | Bidding cerrado, revisión no abierta |

Después de cambiar de modo, reiniciá Vite (`Ctrl+C` y `npm run dev`) para que
tome el nuevo `.env`.

## 👥 Usuarios de Demo

| Rol | Email | Password |
|-----|-------|----------|
| Revisor | `revisor@demo.com` | `Demo1234` |
| Chair | `chair@demo.com` | `Demo1234` |
| Autor | `autor@demo.com` | `Demo1234` |

## 🔧 Estructura de la App Móvil

- `mobile/App.js`: WebView con `mixedContentMode="always"`, inyección de
  `window.__API_BASE__` y pantalla de error con botón de reintento.
- `mobile/app.json`: Expo SDK 58 + `usesCleartextTraffic` en Android.
- `mobile/package.json`: Expo 58, React 19.3, React Native 0.88,
  `react-native-webview` 14.

Para correr la app móvil suelta:

```bash
cd demo/mobile
npm install
npx expo start
```

## 🌐 Arquitectura de Red

```
┌─────────────────┐
│   Celular       │
│   (Expo Go)     │
└────────┬────────┘
         │ WebView
         ▼
┌─────────────────┐
│  Frontend Vite  │  http://<IP>:5173
└────────┬────────┘
         │ fetch (window.__API_BASE__)
         ▼
┌─────────────────┐
│  Backend Django │  http://<IP>:8000
└─────────────────┘
```

## ✅ Verificación

```bash
./demo/demo-check.sh     # estado de servicios y datos demo
./demo/diagnostic.sh     # diagnóstico detallado (red, CORS, login, firewall)
```

Chequeos manuales útiles:

```bash
curl http://localhost:8000/health/          # {"status": "ok"}
curl http://<IP-LOCAL>:5173                 # HTML de Vite
curl -X POST http://localhost:8000/user/login/ \
  -H "Content-Type: application/json" \
  -d '{"email":"revisor@demo.com","password":"Demo1234"}'
```

## 🐛 Solución de Problemas

### La app no carga en el celular

1. Verificá que celular y PC estén en la misma WiFi.
2. Que el firewall no bloquee los puertos `5173` y `8000`.
3. Reiniciá Expo: `cd demo/mobile && npx expo start`.
4. Revisá que `vite.config.ts` tenga `host: '0.0.0.0'` y `allowedHosts: true`.

### Error de conexión al API

1. `curl http://localhost:8000/health/`
2. Verificá que Django corra con `DEMO_MODE=1`.
3. Logs: `tail -f /tmp/django-demo.log`.

### La app queda en "Conectando a ComfyChair..."

- Confirmá desde el navegador del celular que `http://<IP>:5173` abre.
- Revisá que la IP inyectada sea la correcta (se muestra en la pantalla de error).

### Login no funciona

1. Usá las credenciales de la tabla de arriba.
2. Recargá datos demo: `cd ../comfy-chair-api-2026 && python seed_demo.py`.

## 📝 Notas

- Los datos demo se regeneran con `seed_demo.py`.
- Todo corre en red local, no requiere internet.
- Configuración **solo para demo**: `DEBUG=True`, CORS abierto, usuarios con
  contraseñas conocidas. No usar en producción.
