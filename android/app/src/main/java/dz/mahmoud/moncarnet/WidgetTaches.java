package dz.mahmoud.moncarnet;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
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
 * Widget « Mon Carnet » (style horloge OnePlus) : date en gras avec les « 1 » en rouge, trait rouge,
 * « Aujourd'hui » en rouge, « Demain » en gris. Fond blanc par défaut, couleur choisie dans l'appli (clé « widget_style »).
 *
 * Trois présentations selon la taille (le widget se redimensionne) :
 *  - grand (4×2 et plus) : la liste En retard / Aujourd'hui / Demain ;
 *  - une ligne (hauteur d'une case) : la prochaine tâche + « +N » ;
 *  - carré (2×2) : la date + le nombre de tâches.
 *
 * Cocher : le rond ○ coche ; re-toucher décoche. Une tâche déjà enregistrée « faite » (barrée) peut aussi être
 * remise en cours : elle va dans « widget_defaits ». L'appli applique tout ça à sa prochaine ouverture.
 */
public class WidgetTaches extends AppWidgetProvider {

    static final String ACTION_COCHER = "dz.mahmoud.moncarnet.WIDGET_COCHER";
    static final String ACTION_MINUIT = "dz.mahmoud.moncarnet.WIDGET_MINUIT";

    // Même endroit que @capacitor/preferences (SharedPreferences « CapacitorStorage »)
    static final String PREFS = "CapacitorStorage";
    static final String CLE_DONNEES = "widget_donnees";
    static final String CLE_FAITS = "widget_faits";
    static final String CLE_DEFAITS = "widget_defaits";
    static final String CLE_STYLE = "widget_style";

    static final int ROUGE = 0xFFD6322E;

    static final int[] SLOTS = { R.id.slot1, R.id.slot2, R.id.slot3, R.id.slot4, R.id.slot5, R.id.slot6, R.id.slot7, R.id.slot8 };
    static final int[] TITRES = { R.id.t1, R.id.t2, R.id.t3, R.id.t4, R.id.t5, R.id.t6, R.id.t7, R.id.t8 };
    static final int[] CASES = { R.id.case1, R.id.case2, R.id.case3, R.id.case4, R.id.case5, R.id.case6, R.id.case7, R.id.case8 };
    static final int[] TEXTES = { R.id.texte1, R.id.texte2, R.id.texte3, R.id.texte4, R.id.texte5, R.id.texte6, R.id.texte7, R.id.texte8 };
    static final int[] HEURES = { R.id.heure1, R.id.heure2, R.id.heure3, R.id.heure4, R.id.heure5, R.id.heure6, R.id.heure7, R.id.heure8 };

    static final int RETARD = 0, JOUR = 1, DEMAIN = 2;
    static final int A_FAIRE = 0, COCHEE = 1, FAITE = 2, LIBRE = 3;

    static class Ligne {
        int section, etat;
        boolean faiteDansAppli;
        String id, titre, info;
        Ligne(int section, int etat, String id, String titre, String info) {
            this.section = section; this.etat = etat; this.id = id; this.titre = titre; this.info = info;
        }
    }

    /** Couleurs calculées d'après le fond choisi (texte clair sur fond foncé, et inversement). */
    static class Couleurs {
        int fond = 0xFFFFFFFF, alpha = 255, texte = 0xFF1D2321, gris = 0xFF7A837F, rouge = ROUGE;
        int jour = 0xFFE8603C; // « Aujourd'hui » : rouge-orangé, un peu différent du rouge « En retard »
    }

    // ---------- Événements Android ----------

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) dessiner(c, m, id);
        programmerMinuit(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        dessiner(c, m, id); // agrandi / rétréci : on choisit la présentation qui va
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String action = intent.getAction();
        if (ACTION_COCHER.equals(action)) {
            basculer(c, intent.getStringExtra("id"), "1".equals(intent.getStringExtra("faite")));
            toutRafraichir(c);
        } else if (ACTION_MINUIT.equals(action)) {
            toutRafraichir(c);
        }
    }

    /** Redessine tous les widgets Mon Carnet posés (les trois tailles). */
    public static void toutRafraichir(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int total = 0;
        Class<?>[] classes = { WidgetTaches.class, WidgetLigne.class, WidgetCarre.class };
        for (Class<?> k : classes) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, k));
            for (int id : ids) dessiner(c, m, id);
            total += ids.length;
        }
        if (total > 0) programmerMinuit(c);
    }

    // ---------- Cocher / décocher ----------

    /** Retire l'id de la liste s'il y est ; sinon l'ajoute. Renvoie true si on l'a ajouté. */
    static boolean basculerDans(SharedPreferences p, String cle, String id) {
        JSONArray liste = lireTableau(p, cle);
        JSONArray resultat = new JSONArray();
        boolean present = false;
        for (int i = 0; i < liste.length(); i++) {
            JSONObject f = liste.optJSONObject(i);
            if (f == null) continue;
            if (id.equals(f.optString("id"))) present = true;
            else resultat.put(f);
        }
        if (!present) {
            try {
                JSONObject f = new JSONObject();
                f.put("id", id);
                f.put("quand", maintenantIso());
                resultat.put(f);
            } catch (JSONException ignore) { }
        }
        p.edit().putString(cle, resultat.toString()).apply();
        return !present;
    }

    static void basculer(Context c, String id, boolean faiteDansAppli) {
        if (id == null) return;
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        // Tâche déjà enregistrée « faite » → on la remet en cours (ou on annule cette remise)
        if (faiteDansAppli) basculerDans(p, CLE_DEFAITS, id);
        else basculerDans(p, CLE_FAITS, id);
    }

    // ---------- Calcul des lignes ----------

    static List<Ligne> calculerLignes(SharedPreferences p, String auj, String demain, String hier) {
        Set<String> cochees = ids(p, CLE_FAITS);
        Set<String> defaites = ids(p, CLE_DEFAITS);
        List<JSONObject> retard = new ArrayList<>(), jour = new ArrayList<>(), dem = new ArrayList<>(), faitesAuj = new ArrayList<>();
        try {
            String brut = p.getString(CLE_DONNEES, null);
            if (brut == null) return null;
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
                return (a.optString("date", "") + cleHeure(a)).compareTo(b.optString("date", "") + cleHeure(b));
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
        List<Ligne> barrees = new ArrayList<>();
        for (JSONObject t : jour) {
            Ligne l = new Ligne(JOUR, A_FAIRE, t.optString("id"), t.optString("titre"), heureLisible(t.optString("heure", "")));
            if (cochees.contains(l.id)) { l.etat = COCHEE; barrees.add(l); } else lignes.add(l);
        }
        // Faites dans l'appli : barrées, sauf si on vient de les remettre en cours sur le widget
        for (JSONObject t : faitesAuj) {
            Ligne l = new Ligne(JOUR, FAITE, t.optString("id"), t.optString("titre"), heureLisible(t.optString("heure", "")));
            l.faiteDansAppli = true;
            if (defaites.contains(l.id)) { l.etat = A_FAIRE; lignes.add(l); } else barrees.add(l);
        }
        lignes.addAll(barrees);
        boolean rienAujourdhui = true;
        for (Ligne l : lignes) if (l.section == JOUR) { rienAujourdhui = false; break; }
        if (rienAujourdhui) lignes.add(new Ligne(JOUR, LIBRE, null, "Journée libre 🎉", ""));
        for (JSONObject t : dem) {
            lignes.add(new Ligne(DEMAIN, cochees.contains(t.optString("id")) ? COCHEE : A_FAIRE, t.optString("id"), t.optString("titre"), heureLisible(t.optString("heure", ""))));
        }
        return lignes;
    }

    // ---------- Dessin ----------

    static void dessiner(Context c, AppWidgetManager m, int widgetId) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Couleurs k = lireCouleurs(p);

        Calendar cal = Calendar.getInstance();
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String auj = iso.format(cal.getTime());
        cal.add(Calendar.DAY_OF_YEAR, 1);
        String demain = iso.format(cal.getTime());
        cal.add(Calendar.DAY_OF_YEAR, -2);
        String hier = iso.format(cal.getTime());
        Date maintenant = new Date();

        List<Ligne> lignes = calculerLignes(p, auj, demain, hier);
        boolean donnees = lignes != null;
        if (lignes == null) lignes = new ArrayList<>();

        // Quelle présentation ? (largeur en mode portrait = MIN_WIDTH, hauteur = MAX_HEIGHT)
        Bundle o = m.getAppWidgetOptions(widgetId);
        int largeur = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int hauteur = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        String forme = "grand";
        if (hauteur > 0 && hauteur < 100) forme = "ligne";
        else if (largeur > 0 && largeur < 200) forme = "carre";

        RemoteViews v;
        if (forme.equals("ligne")) v = dessinerLigne(c, lignes, k, maintenant);
        else if (forme.equals("carre")) v = dessinerCarre(c, lignes, k, maintenant);
        else v = dessinerGrand(c, lignes, k, maintenant, donnees, hauteur);

        // Fond : forme blanche arrondie recolorée
        v.setInt(R.id.widget_fond_img, "setColorFilter", k.fond);
        v.setInt(R.id.widget_fond_img, "setImageAlpha", k.alpha);

        // Toucher le widget = ouvrir l'appli
        Intent ouvrir = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (ouvrir != null) {
            ouvrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(android.R.id.background,
                    PendingIntent.getActivity(c, 1, ouvrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        m.updateAppWidget(widgetId, v);
    }

    /** Le numéro du jour en gras avec les « 1 » en rouge (comme l'horloge OnePlus). */
    static CharSequence numero(Date d, Couleurs k) {
        String n = new SimpleDateFormat("d", Locale.FRENCH).format(d);
        SpannableString s = new SpannableString(n);
        for (int i = 0; i < n.length(); i++) {
            if (n.charAt(i) == '1') s.setSpan(new ForegroundColorSpan(k.rouge), i, i + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        }
        return s;
    }

    static RemoteViews dessinerGrand(Context c, List<Ligne> lignes, Couleurs k, Date maintenant, boolean donnees, int hauteur) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_taches);
        v.setTextViewText(R.id.widget_jour, new SimpleDateFormat("EEEE", Locale.FRENCH).format(maintenant));
        v.setTextColor(R.id.widget_jour, k.gris);
        v.setTextViewText(R.id.widget_numero, numero(maintenant, k));
        v.setTextColor(R.id.widget_numero, k.texte);
        v.setTextViewText(R.id.widget_mois, new SimpleDateFormat("MMM", Locale.FRENCH).format(maintenant));
        v.setTextColor(R.id.widget_mois, k.gris);
        v.setViewVisibility(R.id.widget_message, donnees ? View.GONE : View.VISIBLE);
        v.setTextColor(R.id.widget_message, k.gris);

        int nbRetard = 0, nbJour = 0;
        for (Ligne l : lignes) {
            if (l.section == RETARD && l.etat == A_FAIRE) nbRetard++;
            if (l.section == JOUR && l.etat == A_FAIRE) nbJour++;
        }

        int place = (hauteur > 0 ? hauteur : 130) - 16;
        int affichees = 0, sectionPrecedente = -1, utilise = 0;
        for (int i = 0; i < SLOTS.length; i++) {
            v.setViewVisibility(TITRES[i], View.GONE);
            if (i >= lignes.size()) { v.setViewVisibility(SLOTS[i], View.GONE); continue; }
            Ligne l = lignes.get(i);
            boolean titre = l.section != sectionPrecedente;
            int besoin = 32 + (titre ? 20 : 0);
            boolean reste = i < lignes.size() - 1;
            if (utilise + besoin + (reste ? 16 : 0) > place && affichees > 0) {
                for (int j = i; j < SLOTS.length; j++) v.setViewVisibility(SLOTS[j], View.GONE);
                break;
            }
            utilise += besoin;
            affichees++;
            sectionPrecedente = l.section;
            v.setViewVisibility(SLOTS[i], View.VISIBLE);

            if (titre) {
                String t = l.section == RETARD ? "En retard · " + nbRetard
                        : l.section == JOUR ? (nbJour > 0 ? "Aujourd'hui · " + nbJour : "Aujourd'hui")
                        : "Demain";
                v.setTextViewText(TITRES[i], t);
                v.setTextColor(TITRES[i], l.section == DEMAIN ? k.gris : l.section == JOUR ? k.jour : k.rouge);
                v.setViewVisibility(TITRES[i], View.VISIBLE);
            }
            remplirLigne(c, v, CASES[i], TEXTES[i], HEURES[i], l, k);
        }

        int cachees = 0;
        for (int i = affichees; i < lignes.size(); i++) {
            Ligne l = lignes.get(i);
            if (l.section != DEMAIN && l.etat == A_FAIRE) cachees++;
        }
        if (cachees > 0) {
            v.setTextViewText(R.id.widget_plus, "+ " + cachees + (cachees > 1 ? " autres" : " autre"));
            v.setTextColor(R.id.widget_plus, k.gris);
            v.setViewVisibility(R.id.widget_plus, View.VISIBLE);
        } else {
            v.setViewVisibility(R.id.widget_plus, View.GONE);
        }

        // Bouton ＋ = ouvrir l'appli sur « Ajouter »
        Intent ajouter = new Intent(Intent.ACTION_VIEW, Uri.parse("dz.mahmoud.moncarnet://ajouter"));
        ajouter.setPackage(c.getPackageName());
        ajouter.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.widget_ajouter,
                PendingIntent.getActivity(c, 4, ajouter, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    static RemoteViews dessinerLigne(Context c, List<Ligne> lignes, Couleurs k, Date maintenant) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_ligne);
        v.setTextViewText(R.id.widget_numero, numero(maintenant, k));
        v.setTextColor(R.id.widget_numero, k.texte);
        // La prochaine tâche à faire (retard d'abord, puis aujourd'hui), sinon « Journée libre »
        Ligne prochaine = null;
        int restantes = 0;
        for (Ligne l : lignes) {
            if (l.section == DEMAIN || l.etat != A_FAIRE) continue;
            if (prochaine == null) prochaine = l; else restantes++;
        }
        if (prochaine == null) prochaine = new Ligne(JOUR, LIBRE, null, "Journée libre 🎉", "");
        remplirLigne(c, v, R.id.case1, R.id.texte1, R.id.heure1, prochaine, k);
        v.setTextViewText(R.id.widget_plus, restantes > 0 ? "+" + restantes : "");
        return v;
    }

    static RemoteViews dessinerCarre(Context c, List<Ligne> lignes, Couleurs k, Date maintenant) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_carre);
        v.setTextViewText(R.id.widget_jour, new SimpleDateFormat("EEEE", Locale.FRENCH).format(maintenant));
        v.setTextColor(R.id.widget_jour, k.gris);
        v.setTextViewText(R.id.widget_numero, numero(maintenant, k));
        v.setTextColor(R.id.widget_numero, k.texte);
        int jour = 0, retard = 0;
        for (Ligne l : lignes) {
            if (l.etat != A_FAIRE) continue;
            if (l.section == JOUR) jour++;
            if (l.section == RETARD) retard++;
        }
        v.setTextViewText(R.id.widget_afaire, jour == 0 ? "Journée libre" : jour + " à faire");
        v.setTextColor(R.id.widget_afaire, k.texte);
        v.setTextViewText(R.id.widget_retard, retard > 0 ? retard + " en retard" : "");
        return v;
    }

    /** Remplit une ligne : rond, texte (barré si cochée/faite), heure, et l'action du rond. */
    static void remplirLigne(Context c, RemoteViews v, int idCase, int idTexte, int idHeure, Ligne l, Couleurs k) {
        boolean barree = l.etat == COCHEE || l.etat == FAITE;
        CharSequence texte = l.titre;
        if (barree) {
            SpannableString s = new SpannableString(l.titre);
            s.setSpan(new StrikethroughSpan(), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            texte = s;
        }
        v.setTextViewText(idTexte, texte);
        boolean normal = l.etat == A_FAIRE && l.section != DEMAIN;
        v.setTextColor(idTexte, normal ? k.texte : k.gris);
        v.setTextViewText(idHeure, l.info == null ? "" : l.info);
        v.setTextColor(idHeure, l.section == RETARD ? k.rouge : k.gris);

        if (l.etat == LIBRE || l.id == null) {
            v.setViewVisibility(idCase, View.INVISIBLE);
            return;
        }
        v.setViewVisibility(idCase, View.VISIBLE);
        int icone = barree ? R.drawable.widget_case_coche
                : l.section == RETARD ? R.drawable.widget_case_retard
                : l.section == DEMAIN ? R.drawable.widget_case_demain
                : R.drawable.widget_case;
        v.setImageViewResource(idCase, icone);
        // Toucher le rond = cocher / décocher (aussi pour une tâche déjà faite dans l'appli)
        Intent cocher = new Intent(c, WidgetTaches.class)
                .setAction(ACTION_COCHER)
                .setData(Uri.parse("moncarnet://cocher/" + l.id)) // rend chaque rond unique
                .putExtra("id", l.id)
                .putExtra("faite", l.faiteDansAppli ? "1" : "0");
        v.setOnClickPendingIntent(idCase,
                PendingIntent.getBroadcast(c, l.id.hashCode(), cocher, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    // ---------- Couleurs ----------

    static Couleurs lireCouleurs(SharedPreferences p) {
        Couleurs k = new Couleurs();
        try {
            String brut = p.getString(CLE_STYLE, null);
            if (brut == null) return k;
            JSONObject s = new JSONObject(brut);
            String fond = s.optString("fond", "#FFFFFF");
            if ("transparent".equals(fond)) {
                k.fond = 0xFF000000;
                k.alpha = 70; // voile sombre léger, comme l'horloge
            } else {
                k.fond = Color.parseColor(fond);
            }
            // Fond foncé (ou transparent) → texte clair
            boolean fonce = k.alpha < 255 || luminance(k.fond) < 0.5;
            if (fonce) {
                k.texte = 0xFFFFFFFF;
                k.gris = 0xFFD5DAD8;
                k.rouge = 0xFFFF6B63;
                k.jour = 0xFFFF9A6E;
            }
        } catch (Exception ignore) { }
        return k;
    }

    static double luminance(int couleur) {
        int r = (couleur >> 16) & 0xFF, g = (couleur >> 8) & 0xFF, b = couleur & 0xFF;
        return (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
    }

    // ---------- Outils ----------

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
        return h != null && h.length() >= 5 ? h.substring(0, 5) : "";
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

    static Set<String> ids(SharedPreferences p, String cle) {
        Set<String> ids = new HashSet<>();
        JSONArray liste = lireTableau(p, cle);
        for (int i = 0; i < liste.length(); i++) {
            JSONObject f = liste.optJSONObject(i);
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
