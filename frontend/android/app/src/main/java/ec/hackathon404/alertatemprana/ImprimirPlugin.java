package ec.hackathon404.alertatemprana;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// El WebView de Android ignora window.print(): este plugin abre la impresión del sistema
// (imprimir o guardar como PDF) con la página actual, usando sus estilos @media print
@CapacitorPlugin(name = "Imprimir")
public class ImprimirPlugin extends Plugin {

    @PluginMethod
    public void imprimir(PluginCall call) {
        String titulo = call.getString("titulo", "Alerta Temprana");
        getActivity().runOnUiThread(() -> {
            PrintManager impresion = (PrintManager) getContext().getSystemService(Context.PRINT_SERVICE);
            WebView pagina = getBridge().getWebView();
            impresion.print(titulo, pagina.createPrintDocumentAdapter(titulo), new PrintAttributes.Builder().build());
            call.resolve();
        });
    }
}
