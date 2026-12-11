import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, ActivityIndicator, Text, Button, Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import { useState, useEffect } from 'react';
import Constants from 'expo-constants';

// Detectar la IP del host automáticamente
function getHostIP() {
  try {
    const hostUri = Constants.expoConfig?.extra?.expoClient?.hostUri
      || Constants.expoConfig?.hostUri
      || Constants.manifest2?.extra?.expoClient?.hostUri;
    if (hostUri) {
      const match = String(hostUri).match(/^([^:]+):\d+/);
      if (match) return match[1];
    }
  } catch (e) {}
  return '192.168.0.58';
}

const HOST_IP = getHostIP();
const VITE_PORT = 5173;
const API_PORT = 8000;
const API_URL = `http://${HOST_IP}:${API_PORT}`;
const WEB_URL = `http://${HOST_IP}:${VITE_PORT}`;

export default function App() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  const handleRetry = () => {
    setRetryCount(prev => prev + 1);
    setError(null);
    setLoading(true);
  };

  return (
    <View style={styles.container}>
      <WebView
        key={retryCount}
        source={{ uri: WEB_URL }}
        style={styles.webview}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.error('WebView Error:', nativeEvent);
          setError({
            code: nativeEvent.code,
            description: nativeEvent.description,
            url: nativeEvent.url,
          });
          setLoading(false);
        }}
        onHttpError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.warn('HTTP Error:', nativeEvent.statusCode);
        }}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={true}
        allowsInlineMediaPlayback={true}
        originWhitelist={['*']}
        mixedContentMode="always"
        // Android specific
        {...(Platform.OS === 'android' && {
          allowFileAccess: true,
          allowUniversalAccessFromFileURLs: true,
          allowFileAccessFromFileURLs: true,
        })}
        // iOS specific
        {...(Platform.OS === 'ios' && {
          allowsBackForwardNavigationGestures: true,
        })}
        // Inyectar URL del API
        injectedJavaScriptBeforeContentLoaded={`
          window.__API_BASE__ = '${API_URL}';
          true;
        `}
        // Configuración de red
        cacheEnabled={true}
        thirdPartyCookiesEnabled={true}
        sharedCookiesEnabled={true}
      />
      {loading && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#15293f" />
          <Text style={styles.loadingText}>Conectando a ComfyChair...</Text>
          <Text style={styles.loadingSubtext}>{WEB_URL}</Text>
        </View>
      )}
      {error && (
        <View style={styles.errorOverlay}>
          <Text style={styles.errorTitle}>⚠️ Error de conexión</Text>
          <Text style={styles.errorText}>
            Código: {error.code}{'\n'}
            Descripción: {error.description || 'Error desconocido'}
          </Text>
          <Text style={styles.errorHint}>
            URL: {WEB_URL}{'\n'}
            API: {API_URL}{'\n\n'}
            Posibles causas:{'\n'}
            • Servidor no está corriendo{'\n'}
            • Firewall bloqueando puertos 5173/8000{'\n'}
            • Dispositivo no está en la misma red WiFi{'\n'}
            • IP del servidor cambió
          </Text>
          <Button title="Reintentar" onPress={handleRetry} />
        </View>
      )}
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 18,
    fontWeight: '600',
    color: '#15293f',
  },
  loadingSubtext: {
    marginTop: 8,
    fontSize: 12,
    color: '#666',
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    padding: 24,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#dc2626',
    marginBottom: 12,
  },
  errorText: {
    fontSize: 14,
    color: '#333',
    textAlign: 'center',
    marginBottom: 8,
  },
  errorHint: {
    fontSize: 12,
    color: '#666',
    textAlign: 'left',
    marginTop: 8,
    marginBottom: 16,
    lineHeight: 18,
  },
});
