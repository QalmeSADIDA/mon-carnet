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
import java.util.Calendar;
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
    static final String ACTION_REPONSE = "dz.mahmoud.moncarnet.REPONSE"; // bouton touché sur un rappel « insister »
    static final String CLE_REPONSES = "rappels_reponses"; // [{id, quoi: "reporter"|"annuler", at}], enregistrées par l'appli à l'ouverture
    static final long MINUTE = 60000L;
    static final String PREFS = "CapacitorStorage";
    static final String CLE_LISTE = "rappels_natifs";
    static final String CLE_SON = "rappels_son"; // {"son": "carillon", "alarme": true, "niveau": 1, "vibration": true}
    static final long[] VIBRATION_APPEL = {0, 900, 700, 900, 700, 900, 700, 900, 700, 900, 700, 900, 700, 900, 700, 900, 700, 900, 700, 900};
    static final long[] VIBRATION = {0, 350, 200, 350}; // attente, vibre, pause, vibre (ms)
    static final List<String> SONS = Arrays.asList("carillon", "cristal", "marimba", "bulle", "goutte", "harpe");
    static final int ID_RELANCE = 49999; // une relance remplace la précédente (pas de pile de notifications)
    static final int DECALAGE = 50000; // pour ne pas mélanger nos codes avec ceux du widget

    // ---------- Réception ----------

    @Override
    public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (ACTION_REPONSE.equals(action)) {
            repondre(c, intent.getStringExtra("tache"), intent.getStringExtra("quoi"), 10);
        } else if (ACTION_RAPPEL.equals(action)) {
            // Garder l'appli éveillée un instant : Android arrête la vibration si l'appli s'éteint
            PendingResult attente = goAsync();
            new Handler(Looper.getMainLooper()).postDelayed(attente::finish, 1500);
            String taches = intent.getStringExtra("taches");
            String insiste = intent.getStringExtra("insiste");
            if (insiste != null && !insiste.isEmpty()) {
                insister(c, insiste);
            } else if (taches != null && !taches.isEmpty()) {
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
    public static synchronized void programmer(Context c, JSONArray rappels) {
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
        // 4. Effacer la notification insistante d'une tâche faite, reportée ou supprimée dans l'appli
        for (int i = 0; i < anciens.length(); i++) {
            JSONObject r = anciens.optJSONObject(i);
            String tache = r == null ? "" : r.optString("insiste");
            if (tache.isEmpty()) continue;
            JSONObject n = trouver(rappels, tache);
            if (n == null || n.optLong("debut") > maintenant) effacer(c, tache);
        }
    }

    // ---------- « Insister » : sonner à répétition jusqu'à une réponse ----------

    static JSONObject trouver(JSONArray liste, String tache) {
        for (int i = 0; i < liste.length(); i++) {
            JSONObject r = liste.optJSONObject(i);
            if (r != null && tache.equals(r.optString("insiste"))) return r;
        }
        return null;
    }

    static int idInsiste(String tache) { return 100000 + (tache.hashCode() & 0xFFFF); }

    static void effacer(Context c, String tache) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (tache == null) return;
        if (nm != null) nm.cancel(idInsiste(tache)); // arrête aussi la sonnerie
        AlarmeActivity.fermer(tache);
        Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null) v.cancel();
    }

    static JSONObject reponse(SharedPreferences p, String tache) {
        JSONArray l = WidgetTaches.lireTableau(p, CLE_REPONSES);
        for (int i = 0; i < l.length(); i++) {
            JSONObject r = l.optJSONObject(i);
            if (r != null && tache.equals(r.optString("id"))) return r;
        }
        return null;
    }

    static boolean annulee(SharedPreferences p, String tache) {
        JSONObject r = reponse(p, tache);
        return r != null && "annuler".equals(r.optString("quoi"));
    }

    /**
     * L'heure est arrivée : sonner, puis se reprogrammer, jusqu'à une réponse (ou minuit) :
     *  - 0 à 10 min  : le rappel normal, chaque minute ;
     *  - 10 à 30 min : la sonnerie du téléphone, sans arrêt, avec l'écran d'alarme ;
     *  - ensuite     : le rappel normal toutes les 5 min (pour ne pas sonner des heures si le téléphone est resté seul).
     */
    static synchronized void insister(Context c, String tache) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray liste = lire(p);
        JSONObject r = trouver(liste, tache);
        if (r == null || annulee(p, tache) || WidgetTaches.ids(p, WidgetTaches.CLE_FAITS).contains(tache)) { effacer(c, tache); return; }
        long maintenant = System.currentTimeMillis();
        // Reportée depuis la notification, mais l'appli a reprogrammé l'ancienne heure : on suit la réponse
        JSONObject rep = reponse(p, tache);
        if (rep != null && rep.optLong("at") > maintenant) { decaler(c, p, liste, r, rep.optLong("at"), true); return; }
        long debut = r.optLong("debut", maintenant);
        afficher(c, idInsiste(tache), r.optString("titre"), r.optString("texte"), "tache-" + tache, tache, maintenant - debut >= 10 * MINUTE - 5000 && maintenant - debut < 30 * MINUTE);
        long pas = maintenant - debut < 30 * MINUTE ? MINUTE : 5 * MINUTE;
        long suivant = (maintenant / pas + 1) * pas;
        Calendar a = Calendar.getInstance(), b = Calendar.getInstance();
        a.setTimeInMillis(debut);
        b.setTimeInMillis(suivant);
        if (a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)) decaler(c, p, liste, r, suivant, false);
    }

    /** Change l'heure d'un rappel insistant et garde la liste à jour (pour l'annuler ou le remettre après un redémarrage). */
    static void decaler(Context c, SharedPreferences p, JSONArray liste, JSONObject r, long at, boolean nouveauDebut) {
        try {
            r.put("at", at);
            if (nouveauDebut) r.put("debut", at);
        } catch (JSONException ignore) { }
        p.edit().putString(CLE_LISTE, liste.toString()).apply();
        armer(c, r);
    }

    /** Boutons de la notification et de l'écran d'alarme : fait, reporter, annuler. Marche même si l'appli est fermée. */
    static synchronized void repondre(Context c, String tache, String quoi, int minutes) {
        if (tache == null || quoi == null) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray liste = lire(p);
        JSONObject r = trouver(liste, tache);
        effacer(c, tache);
        if (r != null) annuler(c, r.optInt("id"));
        if ("fait".equals(quoi)) {
            // Même chemin que la coche du widget
            if (!WidgetTaches.ids(p, WidgetTaches.CLE_FAITS).contains(tache)) WidgetTaches.basculerDans(p, WidgetTaches.CLE_FAITS, tache);
        } else {
            long at = (System.currentTimeMillis() / MINUTE + minutes) * MINUTE;
            JSONArray anciennes = WidgetTaches.lireTableau(p, CLE_REPONSES), reponses = new JSONArray();
            for (int i = 0; i < anciennes.length(); i++) {
                JSONObject x = anciennes.optJSONObject(i);
                if (x != null && !tache.equals(x.optString("id"))) reponses.put(x);
            }
            try {
                JSONObject n = new JSONObject();
                n.put("id", tache);
                n.put("quoi", quoi);
                n.put("at", at);
                reponses.put(n);
            } catch (JSONException ignore) { }
            p.edit().putString(CLE_REPONSES, reponses.toString()).apply();
            if ("reporter".equals(quoi) && r != null) decaler(c, p, liste, r, at, true);
        }
        vibrer(c, new long[]{0, 30, 60, 45}, usage(true));
        WidgetTaches.toutRafraichir(c);
    }

    /** Bouton « Essayer la sonnerie » des Réglages : une fausse tâche qui attend une réponse depuis 10 minutes. */
    static synchronized void essayerSonnerie(Context c, int secondes) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray liste = lire(p);
        long at = System.currentTimeMillis() + secondes * 1000L;
        JSONObject r = trouver(liste, "essai");
        if (r == null) { r = new JSONObject(); liste.put(r); }
        try {
            r.put("id", 9998).put("at", at).put("debut", at - 10 * MINUTE).put("insiste", "essai")
                    .put("titre", "🔔 Essai de la sonnerie").put("texte", "Touche « Fait » pour arrêter").put("ecran", "aujourdhui");
        } catch (JSONException ignore) { }
        p.edit().putString(CLE_LISTE, liste.toString()).apply();
        armer(c, r);
    }

    static Notification.Action bouton(Context c, String tache, String quoi, String texte) {
        Intent i = new Intent(c, RappelsNatifs.class).setAction(ACTION_REPONSE)
                .setData(Uri.parse("moncarnet://reponse/" + quoi + "/" + tache));
        i.putExtra("tache", tache).putExtra("quoi", quoi);
        return new Notification.Action.Builder(R.drawable.ic_stat_carnet, texte,
                PendingIntent.getBroadcast(c, idInsiste(tache), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build();
    }

    static void reprogrammer(Context c) {
        JSONArray liste = lire(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE));
        long maintenant = System.currentTimeMillis();
        for (int i = 0; i < liste.length(); i++) {
            JSONObject r = liste.optJSONObject(i);
            if (r == null) continue;
            if (r.optLong("at") > maintenant) armer(c, r);
            else if (!r.optString("insiste").isEmpty()) insister(c, r.optString("insiste")); // téléphone éteint à l'heure dite
        }
    }

    /** Programme un seul rappel en mode réveil. */
    public static void armer(Context c, JSONObject r) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        int id = r.optInt("id");
        long at = r.optLong("at");
        PendingIntent pi = intentionRappel(c, id, r.optString("titre"), r.optString("texte"), r.optString("ecran", "aujourdhui"), r.optString("taches"), r.optString("insiste"), PendingIntent.FLAG_UPDATE_CURRENT);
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
        PendingIntent pi = intentionRappel(c, id, null, null, null, null, null, PendingIntent.FLAG_NO_CREATE);
        if (am != null && pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    static PendingIntent intentionRappel(Context c, int id, String titre, String texte, String ecran, String taches, String insiste, int flags) {
        Intent i = new Intent(c, RappelsNatifs.class)
                .setAction(ACTION_RAPPEL)
                .setData(Uri.parse("moncarnet://rappel/" + id)); // rend chaque rappel unique
        if (titre != null) {
            i.putExtra("id", id).putExtra("titre", titre).putExtra("texte", texte).putExtra("ecran", ecran).putExtra("taches", taches).putExtra("insiste", insiste);
        }
        return PendingIntent.getBroadcast(c, DECALAGE + id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    // ---------- Affichage ----------

    /** Relance de la journée : seulement les tâches pas encore cochées (sur le widget non plus). */
    static void relancer(Context c, String brut) {
        try {
            JSONArray taches = new JSONArray(brut);
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            Set<String> cochees = WidgetTaches.ids(p, WidgetTaches.CLE_FAITS);
            StringBuilder texte = new StringBuilder();
            int n = 0;
            for (int i = 0; i < taches.length(); i++) {
                JSONObject t = taches.optJSONObject(i);
                if (t == null || cochees.contains(t.optString("id")) || annulee(p, t.optString("id"))) continue;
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
        afficher(c, idNotif, titre, texte, ecran, null, false);
    }

    static final List<String> SONNERIES = Arrays.asList("aube", "soleil", "medina", "neon", "retro", "alerte");

    static Uri uriSonnerie(Context c, String sonnerie) {
        return Uri.parse("android.resource://" + c.getPackageName() + "/raw/sonnerie_" + (SONNERIES.contains(sonnerie) ? sonnerie : "aube"));
    }

    /** Canal à part, avec la sonnerie choisie dans Réglages → Rappels, au volume des alarmes. Un canal par sonnerie (Android ne laisse pas changer le son d'un canal). */
    static String canalSonnerie(Context c, NotificationManager nm, String sonnerie) {
        String id = "sonnerie_" + sonnerie;
        for (NotificationChannel autre : nm.getNotificationChannels()) {
            if (autre.getId().startsWith("sonnerie_") && !autre.getId().equals(id)) nm.deleteNotificationChannel(autre.getId());
        }
        if (nm.getNotificationChannel(id) == null) {
            NotificationChannel canal = new NotificationChannel(id, "Tâches qui insistent", NotificationManager.IMPORTANCE_HIGH);
            canal.setDescription("Sonne comme un appel après 10 minutes sans réponse");
            canal.enableVibration(false);
            canal.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            canal.setSound(uriSonnerie(c, sonnerie), usage(true));
            nm.createNotificationChannel(canal);
        }
        return id;
    }

    /** sonnerie : sonne comme un appel, sans arrêt, avec l'écran d'alarme. insiste : id de la tâche si le rappel attend une réponse (il a alors trois boutons). */
    static void afficher(Context c, int idNotif, String titre, String texte, String ecran, String insiste, boolean sonnerie) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        String son = "carillon";
        boolean alarme = true;
        boolean vibration = true;
        int niveau = 1;
        String melodie = "aube";
        try {
            JSONObject choix = new JSONObject(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(CLE_SON, "{}"));
            if (SONS.contains(choix.optString("son"))) son = choix.optString("son");
            alarme = choix.optBoolean("alarme", true);
            vibration = choix.optBoolean("vibration", true);
            niveau = Math.max(1, Math.min(3, choix.optInt("niveau", 1)));
            if (SONNERIES.contains(choix.optString("sonnerie"))) melodie = choix.optString("sonnerie");
        } catch (JSONException ignore) { }
        PendingIntent ouvrirAppli = PendingIntent.getActivity(c, 20000 + idNotif, ouvrir(c, ecran),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, sonnerie ? canalSonnerie(c, nm, melodie) : canal(c, nm, son, alarme, niveau)) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat_carnet)
                .setContentTitle(titre)
                .setContentText(texte)
                .setStyle(new Notification.BigTextStyle().bigText(texte))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC) // jamais de montant dans le texte
                .setPriority(Notification.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(ouvrirAppli);
        if (insiste != null) {
            b.setAutoCancel(false)
                    .addAction(bouton(c, insiste, "fait", "Fait"))
                    .addAction(bouton(c, insiste, "reporter", "Dans 10 min"))
                    .addAction(bouton(c, insiste, "annuler", "Annuler"));
        }
        if (sonnerie) {
            Intent ecranAlarme = new Intent(c, AlarmeActivity.class);
            ecranAlarme.setData(Uri.parse("moncarnet://alarme/" + insiste));
            ecranAlarme.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ecranAlarme.putExtra("tache", insiste).putExtra("titre", titre).putExtra("texte", texte);
            PendingIntent plein = PendingIntent.getActivity(c, idNotif, ecranAlarme, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.setCategory(Notification.CATEGORY_ALARM).setFullScreenIntent(plein, true).setContentIntent(plein);
        }
        if (Build.VERSION.SDK_INT < 26) {
            b.setSound(sonnerie ? uriSonnerie(c, melodie) : uriSon(c, son, niveau), alarme || sonnerie ? AudioManager.STREAM_ALARM : AudioManager.STREAM_NOTIFICATION);
        }
        try {
            Notification n = b.build();
            if (sonnerie) n.flags |= Notification.FLAG_INSISTENT; // le son recommence jusqu'à la réponse
            nm.notify(idNotif, n);
            if (vibration && (Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled())) vibrer(c, sonnerie ? VIBRATION_APPEL : VIBRATION, usage(alarme || sonnerie));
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
