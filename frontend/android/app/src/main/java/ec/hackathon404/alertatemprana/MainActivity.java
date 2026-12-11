package ec.hackathon404.alertatemprana;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {

    // Desde Android 17 la red local (el servidor de pruebas en el Wi-Fi) es un permiso aparte
    private static final String RED_LOCAL = "android.permission.ACCESS_LOCAL_NETWORK";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ImprimirPlugin.class); // antes de super.onCreate, como pide Capacitor
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        pedirPermisos();
    }

    // Se piden al abrir: ubicación (SOS, punto seguro, zona de riesgo) y red local
    private void pedirPermisos() {
        List<String> faltan = new ArrayList<>();
        agregarSiFalta(faltan, Manifest.permission.ACCESS_FINE_LOCATION);
        agregarSiFalta(faltan, Manifest.permission.ACCESS_COARSE_LOCATION);
        if (Build.VERSION.SDK_INT >= 37) agregarSiFalta(faltan, RED_LOCAL);
        if (!faltan.isEmpty()) ActivityCompat.requestPermissions(this, faltan.toArray(new String[0]), 1);
    }

    private void agregarSiFalta(List<String> lista, String permiso) {
        if (ContextCompat.checkSelfPermission(this, permiso) != PackageManager.PERMISSION_GRANTED) lista.add(permiso);
    }
}
