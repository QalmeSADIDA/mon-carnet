package dz.mahmoud.moncarnet;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.List;
import java.util.Set;

/**
 * Rappels en « mode réveil » : chaque rappel est programmé avec AlarmManager.setAlarmClock(),
 * comme l'application Horloge. C'est la méthode la plus fiable sur Android : elle n'est pas retardée
 * par la mise en veille, et les téléphones (OnePlus compris) laissent passer ces alarmes.
 *
 *  - programmer() : remplace tous les rappels prévus (liste gardée dans le stockage du téléphone) ;
 *  - onReceive()  : à l'heure dite, affiche la notification ; après un redémarrage ou une mise à jour,
 *                   reprogramme les rappels encore à venir.
 */
public class RappelsNatifs extends BroadcastReceiver {

    static final String ACTION_RAPPEL = "dz.mahmoud.moncarnet.RAPPEL";
    static final String PREFS = "CapacitorStorage";
    static final String CLE_LISTE = "rappels_natifs";
    static final String CLE_SON = "rappels_son"; // {"son": "carillon", "alarme": true, "niveau": 1, "vibration": true}
    static final long[] VIBRATION = {0, 350, 200, 350}; // attente, vibre, pause, vibre (ms)
    static final List<String> SONS = Arrays.asList("carillon", "cristal", "marimba", "bulle", "goutte", "harpe");
    static final int ID_RELANCE = 49999; // une relance remplace la précédente (pas de pile de notifications)
    static final int DECALAGE = 50000; // pour ne pas mélanger nos codes avec ceux du widget

    // ---------- Réception ----------

    @Override
    public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (ACTION_RAPPEL.equals(action)) {
            // Garder l'appli éveillée un instant : Android arrête la vibration si l'appli s'éteint
            PendingResult attente = goAsync();
            new Handler(Looper.getMainLooper()).postDelayed(attente::finish, 1500);
            String taches = intent.getStringExtra("taches");
            if (taches != null && !taches.isEmpty()) {
                relancer(c, taches);
            } else {
                afficher(c, DECALAGE + intent.getIntExtra("id", 0), intent.getStringExtra("titre"), intent.getStringExtra("texte"), intent.getStringExtra("ecran"));
            }
        } else {
            // Redémarrage du téléphone ou mise à jour de l'appli : Android a effacé les alarmes, on les remet
            reprogrammer(c);
        }
    }

    // ---------- Programmation ----------

    /** Remplace tous les rappels prévus par cette nouvelle liste : [{id, at (ms), titre, texte, ecran}]. */
    public static void programmer(Context c, JSONArray rappels) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        // 1. Annuler les anciens
        JSONArray anciens = lire(p);
        for (int i = 0; i < anciens.length(); i++) {
            JSONObject r = anciens.optJSONObject(i);
            if (r != null) annuler(c, r.optInt("id"));
        }
        // 2. Garder la nouvelle liste (pour pouvoir la remettre après un redémarrage)
        p.edit().putString(CLE_LISTE, rappels.toString()).apply();
        // 3. Programmer ceux qui sont à venir
        long maintenant = System.currentTimeMillis();
        for (int i = 0; i < rappels.length(); i++) {
            JSONObject r = rappels.optJSONObject(i);
            if (r != null && r.optLong("at") > maintenant) armer(c, r);
        }
    }

    static void reprogrammer(Context c) {
        JSONArray liste = lire(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE));
        long maintenant = System.currentTimeMillis();
        for (int i = 0; i < liste.length(); i++) {
            JSONObject r = liste.optJSONObject(i);
            if (r != null && r.optLong("at") > maintenant) armer(c, r);
        }
    }

    /** Programme un seul rappel en mode réveil. */
    public static void armer(Context c, JSONObject r) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        int id = r.optInt("id");
        long at = r.optLong("at");
        PendingIntent pi = intentionRappel(c, id, r.optString("titre"), r.optString("texte"), r.optString("ecran", "aujourdhui"), r.optString("taches"), PendingIntent.FLAG_UPDATE_CURRENT);
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                // Toucher l'icône de réveil (dans les réglages rapides) ouvre l'appli
                PendingIntent montrer = PendingIntent.getActivity(c, DECALAGE - 1, ouvrir(c, "aujourdhui"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, montrer), pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    static void annuler(Context c, int id) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = intentionRappel(c, id, null, null, null, null, PendingIntent.FLAG_NO_CREATE);
        if (am != null && pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    static PendingIntent intentionRappel(Context c, int id, String titre, String texte, String ecran, String taches, int flags) {
        Intent i = new Intent(c, RappelsNatifs.class)
                .setAction(ACTION_RAPPEL)
                .setData(Uri.parse("moncarnet://rappel/" + id)); // rend chaque rappel unique
        if (titre != null) {
            i.putExtra("id", id).putExtra("titre", titre).putExtra("texte", texte).putExtra("ecran", ecran).putExtra("taches", taches);
        }
        return PendingIntent.getBroadcast(c, DECALAGE + id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    // ---------- Affichage ----------

    /** Relance de la journée : seulement les tâches pas encore cochées (sur le widget non plus). */
    static void relancer(Context c, String brut) {
        try {
            JSONArray taches = new JSONArray(brut);
            Set<String> cochees = WidgetTaches.ids(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE), WidgetTaches.CLE_FAITS);
            StringBuilder texte = new StringBuilder();
            int n = 0;
            for (int i = 0; i < taches.length(); i++) {
                JSONObject t = taches.optJSONObject(i);
                if (t == null || cochees.contains(t.optString("id"))) continue;
                if (n > 0) texte.append("\n");
                texte.append("• ").append(t.optString("titre"));
                n++;
            }
            if (n == 0) return; // tout est fait
            afficher(c, ID_RELANCE, n == 1 ? "⏳ Pas encore fait" : "⏳ " + n + " tâches pas encore faites", texte.toString(), "aujourdhui");
        } catch (JSONException ignore) { }
    }

    /**
     * Canal de notification selon le son choisi. Android fige le son d'un canal à sa création :
     * il y a donc un canal par choix, et on efface les autres.
     * Avec « alarme », le son passe par le volume des alarmes : il sonne même en mode silencieux.
     */
    static String canal(Context c, NotificationManager nm, String son, boolean alarme, int niveau) {
        String id = "rappels_" + son + (alarme ? "_alarme" : "_normal") + (niveau > 1 ? "_" + niveau : "") + "_v2";
        if (nm.getNotificationChannel(id) == null) {
            NotificationChannel canal = new NotificationChannel(id, "Rappels du Carnet", NotificationManager.IMPORTANCE_HIGH);
            canal.setDescription("Bilan du soir, rappels du matin, rendez-vous, relances");
            canal.enableVibration(false); // on vibre nous-mêmes (vibrer), sinon rien en mode silencieux
            canal.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            canal.setSound(uriSon(c, son, niveau), usage(alarme));
            nm.createNotificationChannel(canal);
        }
        for (NotificationChannel autre : nm.getNotificationChannels()) {
            if (autre.getId().startsWith("rappels") && !autre.getId().equals(id)) nm.deleteNotificationChannel(autre.getId());
        }
        return id;
    }

    /** Le fichier du son choisi, en version normale (1), forte (2) ou très forte (3). */
    static Uri uriSon(Context c, String son, int niveau) {
        // Par nom (et pas par numéro) : le numéro peut changer à chaque mise à jour de l'appli
        String nom = (SONS.contains(son) ? son : "carillon") + (niveau == 2 ? "_fort" : niveau >= 3 ? "_tresfort" : "");
        return Uri.parse("android.resource://" + c.getPackageName() + "/raw/son_" + nom);
    }

    static AudioAttributes usage(boolean alarme) {
        return new AudioAttributes.Builder()
                .setUsage(alarme ? AudioAttributes.USAGE_ALARM : AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
    }

    static void afficher(Context c, int idNotif, String titre, String texte, String ecran) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        String son = "carillon";
        boolean alarme = true;
        boolean vibration = true;
        int niveau = 1;
        try {
            JSONObject choix = new JSONObject(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(CLE_SON, "{}"));
            if (SONS.contains(choix.optString("son"))) son = choix.optString("son");
            alarme = choix.optBoolean("alarme", true);
            vibration = choix.optBoolean("vibration", true);
            niveau = Math.max(1, Math.min(3, choix.optInt("niveau", 1)));
        } catch (JSONException ignore) { }
        PendingIntent ouvrirAppli = PendingIntent.getActivity(c, 20000 + idNotif, ouvrir(c, ecran),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, canal(c, nm, son, alarme, niveau)) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat_carnet)
                .setContentTitle(titre)
                .setContentText(texte)
                .setStyle(new Notification.BigTextStyle().bigText(texte))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC) // jamais de montant dans le texte
                .setPriority(Notification.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(ouvrirAppli);
        if (Build.VERSION.SDK_INT < 26) {
            b.setSound(uriSon(c, son, niveau), alarme ? AudioManager.STREAM_ALARM : AudioManager.STREAM_NOTIFICATION);
        }
        try {
            nm.notify(idNotif, b.build());
            if (vibration && (Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled())) vibrer(c, VIBRATION, usage(alarme));
        } catch (SecurityException ignore) { } // notifications refusées par l'utilisateur
    }

    /** Vibre selon un rythme. Avec l'usage « alarme », ça vibre même en mode silencieux. */
    static void vibrer(Context c, long[] rythme, AudioAttributes usage) {
        try {
            Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(rythme, -1), usage);
            else v.vibrate(rythme, -1, usage);
        } catch (Exception ignore) { }
    }

    /** Ouvre l'appli sur un écran (lien dz.mahmoud.moncarnet://ecran/…). */
    static Intent ouvrir(Context c, String ecran) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("dz.mahmoud.moncarnet://ecran/" + (ecran == null ? "aujourdhui" : ecran)));
        i.setPackage(c.getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return i;
    }

    static JSONArray lire(SharedPreferences p) {
        try {
            String brut = p.getString(CLE_LISTE, null);
            return brut == null ? new JSONArray() : new JSONArray(brut);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }
}
