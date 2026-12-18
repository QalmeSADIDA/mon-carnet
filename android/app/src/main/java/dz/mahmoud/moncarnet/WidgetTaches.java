package dz.mahmoud.moncarnet;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

/**
 * Widget « Mon Carnet » (4×2) : les tâches du jour + le nombre en retard.
 *
 * Comment ça marche :
 *  - l'appli écrit la liste des tâches dans le stockage du téléphone (clé « widget_donnees ») ;
 *  - le widget lit cette liste, même quand l'appli est fermée ;
 *  - cocher une tâche l'ajoute à « widget_faits » et la retire tout de suite du widget ;
 *    à la prochaine ouverture de l'appli, elle est marquée « fait » pour de vrai
 *    (Supabase, historique, prochaine occurrence si elle se répète).
 */
public class WidgetTaches extends AppWidgetProvider {

    static final String ACTION_COCHER = "dz.mahmoud.moncarnet.WIDGET_COCHER";
    static final String ACTION_ANNULER = "dz.mahmoud.moncarnet.WIDGET_ANNULER";
    static final String ACTION_MINUIT = "dz.mahmoud.moncarnet.WIDGET_MINUIT";

    // Même endroit que @capacitor/preferences (SharedPreferences « CapacitorStorage »)
    static final String PREFS = "CapacitorStorage";
    static final String CLE_DONNEES = "widget_donnees";
    static final String CLE_FAITS = "widget_faits";
    static final String CLE_DERNIER = "widget_dernier";

    static final int[] LIGNES = { R.id.ligne1, R.id.ligne2, R.id.ligne3, R.id.ligne4, R.id.ligne5, R.id.ligne6 };
    static final int[] CASES = { R.id.case1, R.id.case2, R.id.case3, R.id.case4, R.id.case5, R.id.case6 };
    static final int[] TEXTES = { R.id.texte1, R.id.texte2, R.id.texte3, R.id.texte4, R.id.texte5, R.id.texte6 };
    static final int[] HEURES = { R.id.heure1, R.id.heure2, R.id.heure3, R.id.heure4, R.id.heure5, R.id.heure6 };

    // ---------- Événements Android ----------

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) dessiner(c, m, id);
        programmerMinuit(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        dessiner(c, m, id); // le widget a été agrandi / rétréci
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String action = intent.getAction();
        if (ACTION_COCHER.equals(action)) {
            cocher(c, intent.getStringExtra("id"), intent.getStringExtra("titre"));
            toutRafraichir(c);
        } else if (ACTION_ANNULER.equals(action)) {
            annuler(c);
            toutRafraichir(c);
        } else if (ACTION_MINUIT.equals(action)) {
            toutRafraichir(c); // nouveau jour : nouvelles tâches du jour
        }
    }

    /** Redessine tous les widgets posés sur l'écran d'accueil. */
    public static void toutRafraichir(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetTaches.class));
        for (int id : ids) dessiner(c, m, id);
        if (ids.length > 0) programmerMinuit(c);
    }

    // ---------- Cocher / annuler ----------

    static void cocher(Context c, String id, String titre) {
        if (id == null) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray faits = lireTableau(p, CLE_FAITS);
            JSONObject f = new JSONObject();
            f.put("id", id);
            f.put("quand", maintenantIso());
            faits.put(f);
            JSONObject dernier = new JSONObject();
            dernier.put("id", id);
            dernier.put("titre", titre == null ? "" : titre);
            p.edit().putString(CLE_FAITS, faits.toString()).putString(CLE_DERNIER, dernier.toString()).apply();
        } catch (JSONException ignore) { }
    }

    static void annuler(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            String brut = p.getString(CLE_DERNIER, null);
            if (brut == null) return;
            String id = new JSONObject(brut).optString("id");
            JSONArray faits = lireTableau(p, CLE_FAITS);
            JSONArray reste = new JSONArray();
            for (int i = 0; i < faits.length(); i++) {
                JSONObject f = faits.optJSONObject(i);
                if (f != null && !id.equals(f.optString("id"))) reste.put(f);
            }
            p.edit().putString(CLE_FAITS, reste.toString()).remove(CLE_DERNIER).apply();
        } catch (JSONException ignore) { }
    }

    // ---------- Dessin ----------

    static void dessiner(Context c, AppWidgetManager m, int widgetId) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_taches);

        String aujourdhui = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        Set<String> faits = idsFaits(p);
        List<JSONObject> duJour = new ArrayList<>();
        int enRetard = 0;
        boolean donneesPresentes = false;

        try {
            String brut = p.getString(CLE_DONNEES, null);
            if (brut != null) {
                donneesPresentes = true;
                JSONArray taches = new JSONObject(brut).optJSONArray("taches");
                if (taches != null) {
                    for (int i = 0; i < taches.length(); i++) {
                        JSONObject t = taches.optJSONObject(i);
                        if (t == null || faits.contains(t.optString("id"))) continue;
                        String date = t.optString("date", "");
                        if (date.isEmpty()) continue;
                        int cmp = date.compareTo(aujourdhui);
                        if (cmp == 0) duJour.add(t);
                        else if (cmp < 0) enRetard++;
                    }
                }
            }
        } catch (JSONException ignore) { }

        // Les tâches avec une heure d'abord, dans l'ordre ; les autres ensuite
        Collections.sort(duJour, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                return cleHeure(a).compareTo(cleHeure(b));
            }
        });

        // En-tête : date du jour + nombre en retard
        String date = new SimpleDateFormat("EEE d MMM", Locale.FRENCH).format(new Date());
        v.setTextViewText(R.id.widget_date, date);
        if (enRetard > 0) {
            v.setTextViewText(R.id.widget_retard, "⚠ " + enRetard + " en retard");
            v.setViewVisibility(R.id.widget_retard, View.VISIBLE);
        } else {
            v.setViewVisibility(R.id.widget_retard, View.GONE);
        }

        // Bandeau « ✓ Fait : … · Annuler » après une coche
        boolean bandeau = false;
        try {
            String brut = p.getString(CLE_DERNIER, null);
            if (brut != null) {
                JSONObject d = new JSONObject(brut);
                if (faits.contains(d.optString("id"))) {
                    bandeau = true;
                    v.setTextViewText(R.id.widget_fait, "✓ Fait : " + d.optString("titre"));
                }
            }
        } catch (JSONException ignore) { }
        v.setViewVisibility(R.id.widget_bandeau, bandeau ? View.VISIBLE : View.GONE);
        if (bandeau) {
            Intent annuler = new Intent(c, WidgetTaches.class).setAction(ACTION_ANNULER);
            v.setOnClickPendingIntent(R.id.widget_annuler,
                    PendingIntent.getBroadcast(c, 3, annuler, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }

        // Combien de lignes tiennent dans la hauteur du widget ?
        Bundle options = m.getAppWidgetOptions(widgetId);
        int hauteur = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        int max = hauteur > 0 ? (hauteur - 48) / 30 : 3;
        if (bandeau) max -= 1;
        max = Math.max(1, Math.min(LIGNES.length, max));
        if (duJour.size() > max && max > 1) max -= 1; // garder la place pour « + N autres »

        for (int i = 0; i < LIGNES.length; i++) {
            if (i < max && i < duJour.size()) {
                JSONObject t = duJour.get(i);
                String id = t.optString("id");
                String titre = t.optString("titre");
                String heure = t.optString("heure", "");
                v.setViewVisibility(LIGNES[i], View.VISIBLE);
                v.setTextViewText(TEXTES[i], titre);
                v.setTextViewText(HEURES[i], heure.length() >= 5 ? heure.substring(0, 2) + " h " + heure.substring(3, 5) : "");
                Intent cocher = new Intent(c, WidgetTaches.class)
                        .setAction(ACTION_COCHER)
                        .setData(Uri.parse("moncarnet://cocher/" + id)) // rend chaque bouton unique
                        .putExtra("id", id)
                        .putExtra("titre", titre);
                v.setOnClickPendingIntent(CASES[i],
                        PendingIntent.getBroadcast(c, id.hashCode(), cocher, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            } else {
                v.setViewVisibility(LIGNES[i], View.GONE);
            }
        }

        int restantes = duJour.size() - Math.min(max, duJour.size());
        if (restantes > 0) {
            v.setTextViewText(R.id.widget_plus, "+ " + restantes + (restantes > 1 ? " autres" : " autre"));
            v.setViewVisibility(R.id.widget_plus, View.VISIBLE);
        } else {
            v.setViewVisibility(R.id.widget_plus, View.GONE);
        }

        if (duJour.isEmpty()) {
            v.setTextViewText(R.id.widget_vide, donneesPresentes
                    ? "Rien de prévu aujourd'hui 🎉"
                    : "Ouvre Mon Carnet une fois pour remplir le widget");
            v.setViewVisibility(R.id.widget_vide, View.VISIBLE);
        } else {
            v.setViewVisibility(R.id.widget_vide, View.GONE);
        }

        // Toucher le widget (ailleurs que sur une case) = ouvrir l'appli
        Intent ouvrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (ouvrir != null) {
            ouvrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(R.id.widget_racine,
                    PendingIntent.getActivity(c, 1, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }

        m.updateAppWidget(widgetId, v);
    }

    // ---------- Outils ----------

    /** Réveil discret juste après minuit pour passer au jour suivant. */
    static void programmerMinuit(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_YEAR, 1);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 30);
        cal.set(Calendar.MILLISECOND, 0);
        Intent i = new Intent(c, WidgetTaches.class).setAction(ACTION_MINUIT);
        PendingIntent pi = PendingIntent.getBroadcast(c, 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.set(AlarmManager.RTC, cal.getTimeInMillis(), pi);
    }

    static String cleHeure(JSONObject t) {
        String h = t.optString("heure", "");
        return h.isEmpty() ? "99:99" : h;
    }

    static JSONArray lireTableau(SharedPreferences p, String cle) {
        try {
            String brut = p.getString(cle, null);
            return brut == null ? new JSONArray() : new JSONArray(brut);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static Set<String> idsFaits(SharedPreferences p) {
        Set<String> ids = new HashSet<>();
        JSONArray faits = lireTableau(p, CLE_FAITS);
        for (int i = 0; i < faits.length(); i++) {
            JSONObject f = faits.optJSONObject(i);
            if (f != null) ids.add(f.optString("id"));
        }
        return ids;
    }

    static String maintenantIso() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }
}
