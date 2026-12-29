package dz.mahmoud.moncarnet;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.SoundPool;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Petit pont entre l'appli (JavaScript) et Android :
 *  - redessiner le widget quand les tâches changent ;
 *  - savoir si Android a le droit d'endormir l'appli (optimisation de batterie),
 *    ce qui peut bloquer les rappels quand le téléphone est verrouillé ;
 *  - lire quand l'écran a été allumé (pour deviner les heures de sommeil).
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

    // ---------- Sommeil ----------

    /** L'utilisateur a-t-il donné « l'accès aux données d'utilisation » ? */
    private boolean aAccesUsage() {
        AppOpsManager ops = (AppOpsManager) getContext().getSystemService(Context.APP_OPS_SERVICE);
        if (ops == null) return false;
        String pkg = getContext().getPackageName();
        int mode = Build.VERSION.SDK_INT >= 29
                ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), pkg)
                : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), pkg);
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    @PluginMethod
    public void accesSommeil(PluginCall call) {
        JSObject r = new JSObject();
        r.put("ok", Build.VERSION.SDK_INT >= 28 && aAccesUsage());
        call.resolve(r);
    }

    @PluginMethod
    public void demanderAccesSommeil(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            ouvrirReglagesAppli();
        }
        call.resolve();
    }

    /**
     * Renvoie les périodes où l'écran était allumé pendant les N derniers jours :
     * { allume: [[debut, fin], ...] } en millisecondes. Le calcul des nuits se fait en JavaScript (src/sommeil.js).
     */
    @PluginMethod
    public void periodesEcran(PluginCall call) {
        if (Build.VERSION.SDK_INT < 28 || !aAccesUsage()) {
            call.reject("acces_refuse");
            return;
        }
        int jours = call.getInt("jours", 8);
        long fin = System.currentTimeMillis();
        long debut = fin - jours * 86400000L;
        UsageStatsManager usm = (UsageStatsManager) getContext().getSystemService(Context.USAGE_STATS_SERVICE);
        JSArray allume = new JSArray();
        if (usm != null) {
            UsageEvents evenements = usm.queryEvents(debut, fin);
            UsageEvents.Event e = new UsageEvents.Event();
            long depuis = -1;
            boolean premier = true;
            while (evenements.hasNextEvent()) {
                evenements.getNextEvent(e);
                int type = e.getEventType();
                if (type == UsageEvents.Event.SCREEN_INTERACTIVE) {
                    if (depuis < 0) depuis = e.getTimeStamp();
                    premier = false;
                } else if (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE) {
                    long debutPeriode = depuis >= 0 ? depuis : (premier ? debut : -1);
                    if (debutPeriode >= 0) {
                        JSArray p = new JSArray();
                        p.put(debutPeriode);
                        p.put(e.getTimeStamp());
                        allume.put(p);
                    }
                    depuis = -1;
                    premier = false;
                }
            }
            if (depuis >= 0) {
                JSArray p = new JSArray();
                p.put(depuis);
                p.put(fin);
                allume.put(p);
            }
        }
        JSObject r = new JSObject();
        r.put("allume", allume);
        r.put("debut", debut);
        r.put("fin", fin);
        call.resolve(r);
    }

    // ---------- Rappels en « mode réveil » (voir RappelsNatifs) ----------

    @PluginMethod
    public void programmerRappels(PluginCall call) {
        org.json.JSONArray rappels = call.getArray("rappels");
        RappelsNatifs.programmer(getContext(), rappels == null ? new org.json.JSONArray() : rappels);
        call.resolve();
    }

    @PluginMethod
    public void testRappel(PluginCall call) {
        int secondes = call.getInt("secondes", 60);
        try {
            org.json.JSONObject r = new org.json.JSONObject();
            r.put("id", 9999);
            r.put("at", System.currentTimeMillis() + secondes * 1000L);
            r.put("titre", "✅ Test Mon Carnet");
            r.put("texte", secondes > 30 ? "Les rappels arrivent aussi téléphone verrouillé." : "Les notifications fonctionnent.");
            r.put("ecran", "aujourdhui");
            RappelsNatifs.armer(getContext(), r);
        } catch (org.json.JSONException ignore) { }
        call.resolve();
    }

    /** Essai de la sonnerie : comme une tâche « insister » restée 10 minutes sans réponse. */
    @PluginMethod
    public void testSonnerie(PluginCall call) {
        RappelsNatifs.essayerSonnerie(getContext(), call.getInt("secondes", 5));
        call.resolve();
    }

    /** Android 14+ : l'écran d'alarme a-t-il le droit de s'afficher par-dessus l'écran verrouillé ? */
    @PluginMethod
    public void etatPleinEcran(PluginCall call) {
        android.app.NotificationManager nm = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        JSObject r = new JSObject();
        r.put("ok", Build.VERSION.SDK_INT < 34 || nm == null || nm.canUseFullScreenIntent());
        call.resolve(r);
    }

    @PluginMethod
    public void demanderPleinEcran(PluginCall call) {
        try {
            Intent i = new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            ouvrirReglagesAppli();
        }
        call.resolve();
    }

    // ---------- Dhikr : totaux par jour comptés sur le widget ----------

    @PluginMethod
    public void historiqueDhikr(PluginCall call) {
        JSObject r = new JSObject();
        r.put("jours", WidgetTaches.historiqueDhikr(
                getContext().getSharedPreferences(WidgetTaches.PREFS, Context.MODE_PRIVATE)).toString());
        call.resolve(r);
    }

    // ---------- Confirmations dans l'appli : petit son + petite vibration ----------

    private SoundPool petits; // sons courts gardés en mémoire, pour qu'ils partent sans attendre
    private int sonOk, sonRetour, sonOnglet;

    @Override
    public void load() {
        petits = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
        sonOk = petits.load(getContext(), R.raw.son_ok, 1);
        sonRetour = petits.load(getContext(), R.raw.son_retour, 1);
        sonOnglet = petits.load(getContext(), R.raw.son_onglet, 1);
    }

    @PluginMethod
    public void confirmer(PluginCall call) {
        String genre = call.getString("genre", "ok");
        boolean retour = "retour".equals(genre), onglet = "onglet".equals(genre);
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        boolean silencieux = am != null && am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL;
        if (petits != null && !silencieux && Boolean.TRUE.equals(call.getBoolean("son", true))) {
            petits.play(onglet ? sonOnglet : retour ? sonRetour : sonOk, 1f, 1f, 1, 0, 1f);
        }
        if (Boolean.TRUE.equals(call.getBoolean("vibration", true))) {
            RappelsNatifs.vibrer(getContext(), onglet ? new long[]{0, 12} : retour ? new long[]{0, 40} : new long[]{0, 30, 60, 45}, RappelsNatifs.usage(true)); // « alarme » : on la sent aussi en silencieux
        }
        call.resolve();
    }

    // ---------- Son des rappels : écouter, et régler le volume des alarmes ----------

    private MediaPlayer lecteur;

    /** Joue le son choisi avec le vrai volume (alarmes ou notifications), comme le fera le rappel. */
    @PluginMethod
    public void ecouterSon(PluginCall call) {
        arreterSon();
        MediaPlayer mp = new MediaPlayer();
        try {
            mp.setAudioAttributes(RappelsNatifs.usage(Boolean.TRUE.equals(call.getBoolean("alarme", true))));
            mp.setDataSource(getContext(), RappelsNatifs.uriSon(getContext(), call.getString("son", "carillon"), call.getInt("niveau", 1)));
            mp.setOnCompletionListener(fini -> { if (fini == lecteur) arreterSon(); });
            mp.prepare();
            lecteur = mp;
            mp.start();
            if (Boolean.TRUE.equals(call.getBoolean("vibration", true))) {
                RappelsNatifs.vibrer(getContext(), RappelsNatifs.VIBRATION, RappelsNatifs.usage(Boolean.TRUE.equals(call.getBoolean("alarme", true))));
            }
            call.resolve();
        } catch (Exception e) {
            mp.release();
            lecteur = null;
            call.reject("Lecture impossible");
        }
    }

    /** Joue une fois en entier une sonnerie des tâches qui insistent, au volume des alarmes. */
    @PluginMethod
    public void ecouterSonnerie(PluginCall call) {
        arreterSon();
        MediaPlayer mp = new MediaPlayer();
        try {
            mp.setAudioAttributes(RappelsNatifs.usage(true));
            mp.setDataSource(getContext(), RappelsNatifs.uriSonnerie(getContext(), call.getString("sonnerie", "aube")));
            mp.setOnCompletionListener(fini -> { if (fini == lecteur) arreterSon(); });
            mp.prepare();
            lecteur = mp;
            mp.start();
            call.resolve();
        } catch (Exception e) {
            mp.release();
            lecteur = null;
            call.reject("Lecture impossible");
        }
    }

    @PluginMethod
    public void arreterEcoute(PluginCall call) {
        arreterSon();
        call.resolve();
    }

    private void arreterSon() {
        if (lecteur != null) {
            lecteur.release();
            lecteur = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        arreterSon();
        if (petits != null) petits.release();
        petits = null;
    }

    @PluginMethod
    public void volumeAlarme(PluginCall call) {
        call.resolve(lireVolumeAlarme());
    }

    /** Change le volume des alarmes du téléphone (le même que celui du réveil), à la demande de l'utilisateur. */
    @PluginMethod
    public void changerVolumeAlarme(PluginCall call) {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        try {
            if (am != null) am.setStreamVolume(AudioManager.STREAM_ALARM, call.getInt("niveau", 1), 0);
        } catch (SecurityException ignore) { } // « Ne pas déranger » peut l'interdire : on renvoie le volume réel
        call.resolve(lireVolumeAlarme());
    }

    private JSObject lireVolumeAlarme() {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        JSObject r = new JSObject();
        r.put("niveau", am == null ? 0 : am.getStreamVolume(AudioManager.STREAM_ALARM));
        r.put("max", am == null ? 1 : am.getStreamMaxVolume(AudioManager.STREAM_ALARM));
        r.put("min", am != null && Build.VERSION.SDK_INT >= 28 ? am.getStreamMinVolume(AudioManager.STREAM_ALARM) : 0);
        return r;
    }
}
