package ec.hackathon404.alertatemprana;

import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.AdvertisingOptions;
import com.google.android.gms.nearby.connection.ConnectionInfo;
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback;
import com.google.android.gms.nearby.connection.ConnectionResolution;
import com.google.android.gms.nearby.connection.ConnectionsClient;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Red mesh sin internet con Google Nearby Connections (Bluetooth, BLE y Wi-Fi Direct).
 * Cada celular anuncia y busca a la vez (estrategia P2P_CLUSTER, varios con varios) y acepta a
 * cualquier celular con la app. Solo transporta textos cortos (el SOS en JSON); qué reenviar y a
 * quién lo decide la app (malla.js), que también descarta los repetidos.
 */
@CapacitorPlugin(name = "Malla")
public class MallaPlugin extends Plugin {

    private static final String SERVICIO = "ec.hackathon404.alertatemprana.malla";
    private static final int LIMITE_BYTES = 16 * 1024;
    private static final long ESPERA_MS = 4000;
    private static final int MAX_INTENTOS = 5;

    private ConnectionsClient cliente;
    private final Set<String> conectados = ConcurrentHashMap.newKeySet();
    /** Nombre de cada celular conectado o conectándose (para mostrarlo en pantalla). */
    private final Map<String, String> nombres = new ConcurrentHashMap<>();
    private final Set<String> conectando = ConcurrentHashMap.newKeySet();
    /** Celulares vistos y no conectados todavía: id -> nombre (para reintentar). */
    private final Map<String, String> encontrados = new ConcurrentHashMap<>();
    private final Map<String, Integer> intentos = new ConcurrentHashMap<>();
    private final Handler hilo = new Handler(Looper.getMainLooper());
    private String nombre;
    private volatile boolean activa = false;

    @Override
    public void load() {
        cliente = Nearby.getConnectionsClient(getContext());
    }

    @PluginMethod
    public void iniciar(PluginCall call) {
        if (activa) {
            call.resolve(estadoActual());
            return;
        }
        // Modelo del celular + 4 letras al azar: se muestra en el otro celular y sirve para desempatar
        String modelo = (Build.MANUFACTURER + " " + Build.MODEL).trim();
        nombre = call.getString("nombre", modelo) + "~" + UUID.randomUUID().toString().substring(0, 4);
        AdvertisingOptions anuncio = new AdvertisingOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build();
        DiscoveryOptions busqueda = new DiscoveryOptions.Builder().setStrategy(Strategy.P2P_CLUSTER).build();
        cliente.startAdvertising(nombre, SERVICIO, conexiones, anuncio)
            .addOnSuccessListener(a -> cliente.startDiscovery(SERVICIO, descubrimiento, busqueda)
                .addOnSuccessListener(b -> {
                    activa = true;
                    call.resolve(estadoActual());
                })
                .addOnFailureListener(e -> {
                    cliente.stopAdvertising();
                    call.reject("No se pudo buscar celulares cercanos (" + e.getMessage() + ")");
                }))
            .addOnFailureListener(e -> call.reject("No se pudo activar la red mesh (" + e.getMessage() + ")"));
    }

    @PluginMethod
    public void detener(PluginCall call) {
        apagar();
        call.resolve(estadoActual());
    }

    @PluginMethod
    public void estado(PluginCall call) {
        call.resolve(estadoActual());
    }

    /** Envía el texto a todos los celulares conectados ahora. */
    @PluginMethod
    public void enviar(PluginCall call) {
        String datos = call.getString("datos");
        if (datos == null) {
            call.reject("Falta el mensaje");
            return;
        }
        byte[] bytes = datos.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > LIMITE_BYTES) {
            call.reject("Mensaje demasiado grande para la red mesh");
            return;
        }
        ArrayList<String> destinos = new ArrayList<>(conectados);
        if (!destinos.isEmpty()) cliente.sendPayload(destinos, Payload.fromBytes(bytes));
        JSObject r = new JSObject();
        r.put("enviados", destinos.size());
        call.resolve(r);
    }

    private final EndpointDiscoveryCallback descubrimiento = new EndpointDiscoveryCallback() {
        @Override
        public void onEndpointFound(@NonNull String id, @NonNull DiscoveredEndpointInfo info) {
            if (!SERVICIO.equals(info.getServiceId())) return;
            encontrados.put(id, info.getEndpointName());
            nombres.put(id, info.getEndpointName());
            intentos.put(id, 0);
            // Los dos celulares se descubren a la vez: si ambos piden la conexión al mismo tiempo, Nearby
            // rechaza las dos. Pide primero el de nombre menor; el otro espera y solo pide si nadie lo hizo.
            boolean primero = nombre.compareTo(info.getEndpointName()) < 0;
            programar(id, primero ? 0 : ESPERA_MS);
        }

        @Override
        public void onEndpointLost(@NonNull String id) {
            encontrados.remove(id);
            intentos.remove(id);
        }
    };

    private final ConnectionLifecycleCallback conexiones = new ConnectionLifecycleCallback() {
        @Override
        public void onConnectionInitiated(@NonNull String id, @NonNull ConnectionInfo info) {
            conectando.add(id);
            nombres.put(id, info.getEndpointName());
            avisarVecinos(null);
            cliente.acceptConnection(id, datosRecibidos);
        }

        @Override
        public void onConnectionResult(@NonNull String id, @NonNull ConnectionResolution resultado) {
            conectando.remove(id);
            if (resultado.getStatus().isSuccess()) {
                conectados.add(id);
                intentos.remove(id);
                avisarVecinos(id);
            } else {
                avisarVecinos(null);
                reintentar(id);
            }
        }

        @Override
        public void onDisconnected(@NonNull String id) {
            conectados.remove(id);
            avisarVecinos(null);
            // Si sigue cerca (se alejó un momento), se vuelve a conectar
            if (encontrados.containsKey(id)) {
                intentos.put(id, 0);
                reintentar(id);
            }
        }
    };

    private final PayloadCallback datosRecibidos = new PayloadCallback() {
        @Override
        public void onPayloadReceived(@NonNull String id, @NonNull Payload payload) {
            if (payload.getType() != Payload.Type.BYTES) return;
            byte[] bytes = payload.asBytes();
            if (bytes == null || bytes.length > LIMITE_BYTES) return;
            JSObject mensaje = new JSObject();
            mensaje.put("datos", new String(bytes, StandardCharsets.UTF_8));
            mensaje.put("de", id);
            notifyListeners("mensaje", mensaje);
        }

        @Override
        public void onPayloadTransferUpdate(@NonNull String id, @NonNull PayloadTransferUpdate update) {
        }
    };

    private void programar(String id, long esperaMs) {
        hilo.postDelayed(() -> pedirConexion(id), esperaMs);
    }

    private void pedirConexion(String id) {
        if (!activa || !encontrados.containsKey(id) || conectados.contains(id) || !conectando.add(id)) return;
        cliente.requestConnection(nombre, id, conexiones).addOnFailureListener(e -> {
            conectando.remove(id);
            reintentar(id);
        });
    }

    /** Otro intento en unos segundos, con una espera al azar para no volver a chocar. */
    private void reintentar(String id) {
        if (!encontrados.containsKey(id) || conectados.contains(id)) return;
        int n = intentos.getOrDefault(id, 0) + 1;
        if (n > MAX_INTENTOS) return;
        intentos.put(id, n);
        programar(id, ESPERA_MS / 2 + (long) (Math.random() * ESPERA_MS * n));
    }

    /** nuevo: el celular que se acaba de conectar (la app le reenvía lo pendiente). */
    private void avisarVecinos(String nuevo) {
        JSObject r = estadoActual();
        if (nuevo != null) r.put("nuevo", nuevo);
        notifyListeners("vecinos", r);
    }

    private JSObject estadoActual() {
        JSObject r = new JSObject();
        r.put("activa", activa);
        r.put("vecinos", conectados.size());
        r.put("conectando", conectando.size());
        if (nombre != null) r.put("nombre", nombre);
        JSArray lista = new JSArray();
        for (String id : conectados) lista.put(nombres.getOrDefault(id, "celular"));
        r.put("dispositivos", lista);
        return r;
    }

    private void apagar() {
        if (cliente == null) return;
        cliente.stopAllEndpoints();
        cliente.stopAdvertising();
        cliente.stopDiscovery();
        hilo.removeCallbacksAndMessages(null);
        conectados.clear();
        conectando.clear();
        encontrados.clear();
        intentos.clear();
        nombres.clear();
        activa = false;
    }

    @Override
    protected void handleOnDestroy() {
        apagar();
    }
}
