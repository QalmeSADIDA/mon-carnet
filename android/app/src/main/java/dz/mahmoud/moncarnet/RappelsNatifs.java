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
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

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
    static final String CANAL = "rappels";
    static final int DECALAGE = 50000; // pour ne pas mélanger nos codes avec ceux du widget

    // ---------- Réception ----------

    @Override
    public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (ACTION_RAPPEL.equals(action)) {
            afficher(c, intent.getIntExtra("id", 0), intent.getStringExtra("titre"), intent.getStringExtra("texte"), intent.getStringExtra("ecran"));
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
        PendingIntent pi = intentionRappel(c, id, r.optString("titre"), r.optString("texte"), r.optString("ecran", "aujourdhui"), PendingIntent.FLAG_UPDATE_CURRENT);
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
        PendingIntent pi = intentionRappel(c, id, null, null, null, PendingIntent.FLAG_NO_CREATE);
        if (am != null && pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    static PendingIntent intentionRappel(Context c, int id, String titre, String texte, String ecran, int flags) {
        Intent i = new Intent(c, RappelsNatifs.class)
                .setAction(ACTION_RAPPEL)
                .setData(Uri.parse("moncarnet://rappel/" + id)); // rend chaque rappel unique
        if (titre != null) {
            i.putExtra("id", id).putExtra("titre", titre).putExtra("texte", texte).putExtra("ecran", ecran);
        }
        return PendingIntent.getBroadcast(c, DECALAGE + id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    // ---------- Affichage ----------

    static void afficher(Context c, int id, String titre, String texte, String ecran) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) {
            NotificationChannel canal = new NotificationChannel(CANAL, "Rappels du Carnet", NotificationManager.IMPORTANCE_HIGH);
            canal.setDescription("Bilan du soir, rappels du matin, rendez-vous");
            canal.enableVibration(true);
            canal.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(canal);
        }
        PendingIntent ouvrirAppli = PendingIntent.getActivity(c, DECALAGE + 20000 + id, ouvrir(c, ecran),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat_carnet)
                .setContentTitle(titre)
                .setContentText(texte)
                .setStyle(new Notification.BigTextStyle().bigText(texte))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC) // jamais de montant dans le texte
                .setPriority(Notification.PRIORITY_HIGH)
                .setDefaults(Notification.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(ouvrirAppli);
        try {
            nm.notify(DECALAGE + id, b.build());
        } catch (SecurityException ignore) { } // notifications refusées par l'utilisateur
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
