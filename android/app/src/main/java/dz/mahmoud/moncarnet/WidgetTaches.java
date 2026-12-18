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
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StrikethroughSpan;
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
 * Widget « Mon Carnet » style agenda (inspiré d'Any.do / TickTick) :
 *  - à gauche : la date en grand + un bouton ＋ qui ouvre l'appli sur « Ajouter » ;
 *  - à droite : « En retard » (rouge), « Aujourd'hui » (vert), « Demain » (gris).
 *
 * Données : l'appli écrit la liste dans le stockage du téléphone (clé « widget_donnees »).
 * Toucher le rond ○ coche la tâche (elle reste visible, barrée) ; toucher à nouveau la décoche.
 * Les coches vont dans « widget_faits » et sont enregistrées pour de vrai à l'ouverture de l'appli.
 */
public class WidgetTaches extends AppWidgetProvider {

    static final String ACTION_COCHER = "dz.mahmoud.moncarnet.WIDGET_COCHER";
    static final String ACTION_MINUIT = "dz.mahmoud.moncarnet.WIDGET_MINUIT";

    // Même endroit que @capacitor/preferences (SharedPreferences « CapacitorStorage »)
    static final String PREFS = "CapacitorStorage";
    static final String CLE_DONNEES = "widget_donnees";
    static final String CLE_FAITS = "widget_faits";

    static final int[] SLOTS = { R.id.slot1, R.id.slot2, R.id.slot3, R.id.slot4, R.id.slot5, R.id.slot6, R.id.slot7, R.id.slot8 };
    static final int[] T_RETARD = { R.id.tr1, R.id.tr2, R.id.tr3, R.id.tr4, R.id.tr5, R.id.tr6, R.id.tr7, R.id.tr8 };
    static final int[] T_JOUR = { R.id.tj1, R.id.tj2, R.id.tj3, R.id.tj4, R.id.tj5, R.id.tj6, R.id.tj7, R.id.tj8 };
    static final int[] T_DEMAIN = { R.id.td1, R.id.td2, R.id.td3, R.id.td4, R.id.td5, R.id.td6, R.id.td7, R.id.td8 };
    static final int[] CASES = { R.id.case1, R.id.case2, R.id.case3, R.id.case4, R.id.case5, R.id.case6, R.id.case7, R.id.case8 };
    static final int[] TEXTES = { R.id.texte1, R.id.texte2, R.id.texte3, R.id.texte4, R.id.texte5, R.id.texte6, R.id.texte7, R.id.texte8 };
    static final int[] HEURES = { R.id.heure1, R.id.heure2, R.id.heure3, R.id.heure4, R.id.heure5, R.id.heure6, R.id.heure7, R.id.heure8 };

    // Sections
    static final int RETARD = 0, JOUR = 1, DEMAIN = 2;
    // États d'une ligne
    static final int A_FAIRE = 0, COCHEE = 1, FAITE = 2, LIBRE = 3;

    /** Une ligne à afficher. */
    static class Ligne {
        int section, etat;
        String id, titre, info;
        Ligne(int section, int etat, String id, String titre, String info) {
            this.section = section; this.etat = etat; this.id = id; this.titre = titre; this.info = info;
        }
    }

    // ---------- Événements Android ----------

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) dessiner(c, m, id);
        programmerMinuit(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        dessiner(c, m, id); // agrandi / rétréci
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String action = intent.getAction();
        if (ACTION_COCHER.equals(action)) {
            basculer(c, intent.getStringExtra("id"));
            toutRafraichir(c);
        } else if (ACTION_MINUIT.equals(action)) {
            toutRafraichir(c); // nouveau jour
        }
    }

    /** Redessine tous les widgets posés sur l'écran d'accueil. */
    public static void toutRafraichir(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, WidgetTaches.class));
        for (int id : ids) dessiner(c, m, id);
        if (ids.length > 0) programmerMinuit(c);
    }

    // ---------- Cocher / décocher ----------

    static void basculer(Context c, String id) {
        if (id == null) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray faits = lireTableau(p, CLE_FAITS);
        JSONArray resultat = new JSONArray();
        boolean dejaCochee = false;
        for (int i = 0; i < faits.length(); i++) {
            JSONObject f = faits.optJSONObject(i);
            if (f == null) continue;
            if (id.equals(f.optString("id"))) dejaCochee = true; // on la retire = décocher
            else resultat.put(f);
        }
        if (!dejaCochee) {
            try {
                JSONObject f = new JSONObject();
                f.put("id", id);
                f.put("quand", maintenantIso());
                resultat.put(f);
            } catch (JSONException ignore) { }
        }
        p.edit().putString(CLE_FAITS, resultat.toString()).apply();
    }

    // ---------- Calcul des lignes ----------

    static List<Ligne> calculerLignes(SharedPreferences p, String auj, String demain, String hier) {
        Set<String> cochees = idsFaits(p);
        List<JSONObject> retard = new ArrayList<>(), jour = new ArrayList<>(), dem = new ArrayList<>(), faitesAuj = new ArrayList<>();
        try {
            String brut = p.getString(CLE_DONNEES, null);
            if (brut == null) return null; // l'appli n'a encore rien envoyé
            JSONArray taches = new JSONObject(brut).optJSONArray("taches");
            if (taches != null) {
                for (int i = 0; i < taches.length(); i++) {
                    JSONObject t = taches.optJSONObject(i);
                    if (t == null) continue;
                    String date = t.optString("date", "");
                    if (t.optBoolean("fait", false)) { faitesAuj.add(t); continue; }
                    if (date.isEmpty()) continue;
                    int cmp = date.compareTo(auj);
                    if (cmp < 0) retard.add(t);
                    else if (cmp == 0) jour.add(t);
                    else if (date.equals(demain)) dem.add(t);
                }
            }
        } catch (JSONException e) {
            return null;
        }
        Comparator<JSONObject> parHeure = new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) {
                String ka = a.optString("date", "") + cleHeure(a), kb = b.optString("date", "") + cleHeure(b);
                return ka.compareTo(kb);
            }
        };
        Collections.sort(retard, parHeure);
        Collections.sort(jour, parHeure);
        Collections.sort(dem, parHeure);

        List<Ligne> lignes = new ArrayList<>();
        for (JSONObject t : retard) {
            String d = t.optString("date");
            String info = d.equals(hier) ? "hier" : (d.length() >= 10 ? d.substring(8, 10) + "/" + d.substring(5, 7) : "");
            lignes.add(new Ligne(RETARD, cochees.contains(t.optString("id")) ? COCHEE : A_FAIRE, t.optString("id"), t.optString("titre"), info));
        }
        // Aujourd'hui : à faire d'abord, puis cochées sur le widget, puis faites dans l'appli
        List<Ligne> cocheesAuj = new ArrayList<>();
        for (JSONObject t : jour) {
            Ligne l = new Ligne(JOUR, A_FAIRE, t.optString("id"), t.optString("titre"), heureLisible(t.optString("heure", "")));
            if (cochees.contains(l.id)) { l.etat = COCHEE; cocheesAuj.add(l); } else lignes.add(l);
        }
        lignes.addAll(cocheesAuj);
        for (JSONObject t : faitesAuj) lignes.add(new Ligne(JOUR, FAITE, t.optString("id"), t.optString("titre"), ""));
        if (jour.isEmpty() && faitesAuj.isEmpty()) lignes.add(new Ligne(JOUR, LIBRE, null, "Journée libre 🎉", ""));
        for (JSONObject t : dem) {
            lignes.add(new Ligne(DEMAIN, cochees.contains(t.optString("id")) ? COCHEE : A_FAIRE, t.optString("id"), t.optString("titre"), heureLisible(t.optString("heure", ""))));
        }
        return lignes;
    }

    // ---------- Dessin ----------

    static void dessiner(Context c, AppWidgetManager m, int widgetId) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_taches);

        Calendar cal = Calendar.getInstance();
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String auj = iso.format(cal.getTime());
        cal.add(Calendar.DAY_OF_YEAR, 1);
        String demain = iso.format(cal.getTime());
        cal.add(Calendar.DAY_OF_YEAR, -2);
        String hier = iso.format(cal.getTime());

        // Colonne date
        Date maintenant = new Date();
        v.setTextViewText(R.id.widget_jour, new SimpleDateFormat("EEE", Locale.FRENCH).format(maintenant));
        v.setTextViewText(R.id.widget_numero, new SimpleDateFormat("d", Locale.FRENCH).format(maintenant));
        v.setTextViewText(R.id.widget_mois, new SimpleDateFormat("MMM", Locale.FRENCH).format(maintenant));

        List<Ligne> lignes = calculerLignes(p, auj, demain, hier);
        v.setViewVisibility(R.id.widget_message, lignes == null ? View.VISIBLE : View.GONE);
        if (lignes == null) lignes = new ArrayList<>();

        // Nombre de tâches par section (pour les titres)
        int nbRetard = 0, nbJour = 0;
        for (Ligne l : lignes) {
            if (l.section == RETARD && l.etat == A_FAIRE) nbRetard++;
            if (l.section == JOUR && l.etat == A_FAIRE) nbJour++;
        }

        // Place disponible (en dp) : ligne = 32, titre de section = 20
        Bundle options = m.getAppWidgetOptions(widgetId);
        int hauteur = options == null ? 0 : options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        int place = (hauteur > 0 ? hauteur : 130) - 16;

        int affichees = 0;
        int sectionPrecedente = -1;
        int utilise = 0;
        for (int i = 0; i < SLOTS.length; i++) {
            v.setViewVisibility(T_RETARD[i], View.GONE);
            v.setViewVisibility(T_JOUR[i], View.GONE);
            v.setViewVisibility(T_DEMAIN[i], View.GONE);
            if (i >= lignes.size()) { v.setViewVisibility(SLOTS[i], View.GONE); continue; }
            Ligne l = lignes.get(i);
            boolean titre = l.section != sectionPrecedente;
            int besoin = 32 + (titre ? 20 : 0);
            boolean resteDesLignes = i < lignes.size() - 1;
            if (utilise + besoin + (resteDesLignes ? 16 : 0) > place && affichees > 0) {
                v.setViewVisibility(SLOTS[i], View.GONE);
                // les slots suivants seront masqués aussi
                for (int k = i + 1; k < SLOTS.length; k++) v.setViewVisibility(SLOTS[k], View.GONE);
                break;
            }
            utilise += besoin;
            affichees++;
            sectionPrecedente = l.section;

            v.setViewVisibility(SLOTS[i], View.VISIBLE);
            if (titre) {
                if (l.section == RETARD) { v.setTextViewText(T_RETARD[i], "En retard · " + nbRetard); v.setViewVisibility(T_RETARD[i], View.VISIBLE); }
                else if (l.section == JOUR) { v.setTextViewText(T_JOUR[i], nbJour > 0 ? "Aujourd'hui · " + nbJour : "Aujourd'hui"); v.setViewVisibility(T_JOUR[i], View.VISIBLE); }
                else { v.setTextViewText(T_DEMAIN[i], "Demain"); v.setViewVisibility(T_DEMAIN[i], View.VISIBLE); }
            }

            // Texte (barré si cochée/faite, grisé si faite, demain ou journée libre)
            CharSequence texte = l.titre;
            if (l.etat == COCHEE || l.etat == FAITE) {
                SpannableString s = new SpannableString(l.titre);
                s.setSpan(new StrikethroughSpan(), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                texte = s;
            }
            v.setTextViewText(TEXTES[i], texte);
            boolean normal = l.etat == A_FAIRE && l.section != DEMAIN;
            v.setBoolean(TEXTES[i], "setEnabled", normal);
            v.setTextViewText(HEURES[i], l.info == null ? "" : l.info);

            // Rond
            if (l.etat == LIBRE) {
                v.setViewVisibility(CASES[i], View.INVISIBLE);
            } else {
                v.setViewVisibility(CASES[i], View.VISIBLE);
                int icone = (l.etat == COCHEE || l.etat == FAITE) ? R.drawable.widget_case_coche
                        : l.section == RETARD ? R.drawable.widget_case_retard
                        : l.section == DEMAIN ? R.drawable.widget_case_demain
                        : R.drawable.widget_case;
                v.setImageViewResource(CASES[i], icone);
                if (l.etat != FAITE && l.id != null) {
                    Intent cocher = new Intent(c, WidgetTaches.class)
                            .setAction(ACTION_COCHER)
                            .setData(Uri.parse("moncarnet://cocher/" + l.id)) // rend chaque rond unique
                            .putExtra("id", l.id);
                    v.setOnClickPendingIntent(CASES[i],
                            PendingIntent.getBroadcast(c, l.id.hashCode(), cocher, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
                }
            }
        }

        // « + N » : tâches de retard / aujourd'hui pas affichées faute de place
        int cachees = 0;
        for (int i = affichees; i < lignes.size(); i++) {
            Ligne l = lignes.get(i);
            if (l.section != DEMAIN && l.etat == A_FAIRE) cachees++;
        }
        if (cachees > 0) {
            v.setTextViewText(R.id.widget_plus, "+ " + cachees + (cachees > 1 ? " autres" : " autre"));
            v.setViewVisibility(R.id.widget_plus, View.VISIBLE);
        } else {
            v.setViewVisibility(R.id.widget_plus, View.GONE);
        }

        // Toucher le widget = ouvrir l'appli ; bouton ＋ = ouvrir l'appli sur « Ajouter »
        Intent ouvrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (ouvrir != null) {
            ouvrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(android.R.id.background,
                    PendingIntent.getActivity(c, 1, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        Intent ajouter = new Intent(Intent.ACTION_VIEW, Uri.parse("dz.mahmoud.moncarnet://ajouter"));
        ajouter.setPackage(c.getPackageName());
        ajouter.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.widget_ajouter,
                PendingIntent.getActivity(c, 4, ajouter, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));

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

    static String heureLisible(String h) {
        return h != null && h.length() >= 5 ? h.substring(0, 2) + " h " + h.substring(3, 5) : "";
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
