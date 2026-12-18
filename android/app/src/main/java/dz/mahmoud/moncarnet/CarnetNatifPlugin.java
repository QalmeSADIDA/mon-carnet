package dz.mahmoud.moncarnet;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Petit pont entre l'appli (JavaScript) et Android :
 *  - redessiner le widget quand les tâches changent ;
 *  - savoir si Android a le droit d'endormir l'appli (optimisation de batterie),
 *    ce qui peut bloquer les rappels quand le téléphone est verrouillé.
 */
@CapacitorPlugin(name = "CarnetNatif")
public class CarnetNatifPlugin extends Plugin {

    @PluginMethod
    public void rafraichirWidget(PluginCall call) {
        WidgetTaches.toutRafraichir(getContext());
        call.resolve();
    }

    @PluginMethod
    public void etatBatterie(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        boolean libre = pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        JSObject r = new JSObject();
        r.put("libre", libre);
        call.resolve(r);
    }

    @PluginMethod
    public void demanderBatterie(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            ouvrirReglagesAppli();
        }
        call.resolve();
    }

    @PluginMethod
    public void reglagesAppli(PluginCall call) {
        ouvrirReglagesAppli();
        call.resolve();
    }

    private void ouvrirReglagesAppli() {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignore) { }
    }
}
