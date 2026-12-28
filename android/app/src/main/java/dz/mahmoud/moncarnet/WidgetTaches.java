package dz.mahmoud.moncarnet;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextDirectionHeuristics;
import android.text.TextPaint;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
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
    static final String ACTION_AFFICHER = "dz.mahmoud.moncarnet.WIDGET_AFFICHER";
    static final String ACTION_CACHER = "dz.mahmoud.moncarnet.WIDGET_CACHER";
    static final String CLE_AFFICHE = "widget_affiche_jusqua"; // instant (ms) jusqu'auquel les tâches sont visibles
    static final long DUREE_AFFICHAGE = 10_000; // 10 s puis retour au mode caché
    // Compteurs de dhikr (mode caché) : remis à zéro chaque jour
    static final String ACTION_DHIKR = "dz.mahmoud.moncarnet.WIDGET_DHIKR";
    static final String CLE_DHIKR_JOUR = "dhikr_jour", CLE_AKBAR = "dhikr_akbar", CLE_ISTIGHFAR = "dhikr_istighfar", CLE_SUBHAN = "dhikr_subhan";
    static final String CLE_DHIKR_HISTO = "dhikr_historique"; // un total par jour, envoyé à la base par l'appli

    // Même endroit que @capacitor/preferences (SharedPreferences « CapacitorStorage »)
    static final String PREFS = "CapacitorStorage";
    static final String CLE_DONNEES = "widget_donnees";
    static final String CLE_FAITS = "widget_faits";
    static final String CLE_DEFAITS = "widget_defaits";
    static final String CLE_STYLE = "widget_style";

    static final int ROUGE = 0xFFD6322E;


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
        String police = "inter";  // police du texte : inter (défaut), roboto, nunito, poppins
        String arabe = "ruqaa";   // police arabe du dhikr : ruqaa (défaut), amiri, scheherazade, naskh, kufi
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
            vibrer(c);
            RappelsNatifs.effacer(c, intent.getStringExtra("id")); // plus besoin d'insister
            basculer(c, intent.getStringExtra("id"), "1".equals(intent.getStringExtra("faite")));
            prolongerAffichage(c); // on vient d'agir : encore 10 s visibles
            toutRafraichir(c);
        } else if (ACTION_DHIKR.equals(action)) {
            compterDhikr(c, intent.getStringExtra("quoi"));
            vibrer(c);
            toutRafraichir(c);
        } else if (ACTION_AFFICHER.equals(action)) {
            prolongerAffichage(c);
            toutRafraichir(c);
        } else if (ACTION_CACHER.equals(action)) {
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(CLE_AFFICHE, 0).apply();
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
            if (ids.length > 0) {
                m.notifyAppWidgetViewDataChanged(ids, R.id.widget_liste);
                m.notifyAppWidgetViewDataChanged(ids, R.id.widget_liste_dhikr);
            }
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
                    if (t == null || RappelsNatifs.annulee(p, t.optString("id"))) continue;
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
        boolean carre = largeur > 0 && largeur < 200;
        RemoteViews v = carre ? dessinerCarre(c, lignes, k, maintenant) : dessinerGrand(c, widgetId, lignes, k, maintenant, donnees);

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

    static RemoteViews dessinerGrand(Context c, int widgetId, List<Ligne> lignes, Couleurs k, Date maintenant, boolean donnees) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layoutGrand(k));
        v.setTextViewText(R.id.widget_jour, new SimpleDateFormat("EEEE", Locale.FRENCH).format(maintenant));
        v.setTextColor(R.id.widget_jour, k.gris);
        v.setTextViewText(R.id.widget_numero, numero(maintenant, k));
        v.setTextColor(R.id.widget_numero, k.texte);
        v.setTextViewText(R.id.widget_mois, new SimpleDateFormat("MMM", Locale.FRENCH).format(maintenant));
        v.setTextColor(R.id.widget_mois, k.gris);
        v.setTextColor(R.id.widget_message, k.gris);
        v.setTextColor(R.id.widget_afficher, k.rouge);
        v.setTextColor(R.id.widget_cacher, k.rouge);

        boolean visible = estAffiche(c);
        if (!visible) {
            // Mode caché : rien des tâches ; à la place, deux compteurs de dhikr (toucher = +1)
            v.setViewVisibility(R.id.widget_cache, View.VISIBLE);
            // La liste des dhikr (qui défile) est fournie par WidgetService (extra « liste » = « dhikr »)
            Intent serviceDhikr = new Intent(c, WidgetService.class);
            serviceDhikr.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            serviceDhikr.putExtra("liste", "dhikr");
            serviceDhikr.setData(Uri.parse(serviceDhikr.toUri(Intent.URI_INTENT_SCHEME)));
            v.setRemoteAdapter(R.id.widget_liste_dhikr, serviceDhikr);
            Intent dhikr = new Intent(c, WidgetTaches.class).setAction(ACTION_DHIKR);
            int mutableD = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
            v.setPendingIntentTemplate(R.id.widget_liste_dhikr,
                    PendingIntent.getBroadcast(c, 9, dhikr, PendingIntent.FLAG_UPDATE_CURRENT | mutableD));
            v.setViewVisibility(R.id.widget_bloc_liste, View.GONE);
            v.setViewVisibility(R.id.widget_cacher, View.GONE);
            Intent afficher = new Intent(c, WidgetTaches.class).setAction(ACTION_AFFICHER);
            v.setOnClickPendingIntent(R.id.widget_afficher,
                    PendingIntent.getBroadcast(c, 5, afficher, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        } else {
            v.setViewVisibility(R.id.widget_cache, View.GONE);
            v.setViewVisibility(R.id.widget_bloc_liste, View.VISIBLE);
            v.setViewVisibility(R.id.widget_cacher, View.VISIBLE);
            // La liste (qui défile) est fournie par WidgetService
            Intent service = new Intent(c, WidgetService.class);
            service.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            service.setData(Uri.parse(service.toUri(Intent.URI_INTENT_SCHEME)));
            v.setRemoteAdapter(R.id.widget_liste, service);
            v.setEmptyView(R.id.widget_liste, R.id.widget_message);
            // Modèle du clic sur un rond : chaque ligne y ajoute l'id de sa tâche
            Intent cocher = new Intent(c, WidgetTaches.class).setAction(ACTION_COCHER);
            int mutable = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
            v.setPendingIntentTemplate(R.id.widget_liste,
                    PendingIntent.getBroadcast(c, 6, cocher, PendingIntent.FLAG_UPDATE_CURRENT | mutable));
            Intent cacher = new Intent(c, WidgetTaches.class).setAction(ACTION_CACHER);
            v.setOnClickPendingIntent(R.id.widget_cacher,
                    PendingIntent.getBroadcast(c, 7, cacher, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }

        // Bouton ＋ = ouvrir l'appli sur « Ajouter »
        Intent ajouter = new Intent(Intent.ACTION_VIEW, Uri.parse("dz.mahmoud.moncarnet://ajouter"));
        ajouter.setPackage(c.getPackageName());
        ajouter.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.widget_ajouter,
                PendingIntent.getActivity(c, 4, ajouter, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    // ---------- Polices ----------

    static int layoutGrand(Couleurs k) {
        switch (k.police) {
            case "roboto": return R.layout.widget_taches;
            case "nunito": return R.layout.widget_taches_nunito;
            case "poppins": return R.layout.widget_taches_poppins;
            default: return R.layout.widget_taches_inter;
        }
    }
    static int layoutCarre(Couleurs k) {
        switch (k.police) {
            case "roboto": return R.layout.widget_carre;
            case "nunito": return R.layout.widget_carre_nunito;
            case "poppins": return R.layout.widget_carre_poppins;
            default: return R.layout.widget_carre_inter;
        }
    }
    static int layoutTache(Couleurs k) {
        switch (k.police) {
            case "roboto": return R.layout.widget_item_tache;
            case "nunito": return R.layout.widget_item_tache_nunito;
            case "poppins": return R.layout.widget_item_tache_poppins;
            default: return R.layout.widget_item_tache_inter;
        }
    }
    static int layoutTitre(Couleurs k) {
        switch (k.police) {
            case "roboto": return R.layout.widget_item_titre;
            case "nunito": return R.layout.widget_item_titre_nunito;
            case "poppins": return R.layout.widget_item_titre_poppins;
            default: return R.layout.widget_item_titre_inter;
        }
    }
    static int layoutDhikr(Couleurs k) {
        switch (k.police) {
            case "roboto": return R.layout.widget_item_dhikr;
            case "nunito": return R.layout.widget_item_dhikr_nunito;
            case "poppins": return R.layout.widget_item_dhikr_poppins;
            default: return R.layout.widget_item_dhikr_inter;
        }
    }

    /** Les lignes de dhikr (pour la liste qui défile en mode caché). */
    static List<RemoteViews> vuesDhikr(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Couleurs k = lireCouleurs(p);
        String[][] dhikrs = {
                { "akbar", CLE_AKBAR, c.getString(R.string.dhikr_akbar) },
                { "istighfar", CLE_ISTIGHFAR, c.getString(R.string.dhikr_istighfar) },
                { "subhan", CLE_SUBHAN, c.getString(R.string.dhikr_subhan) },
        };
        List<RemoteViews> vues = new ArrayList<>();
        for (String[] d : dhikrs) {
            RemoteViews v = new RemoteViews(c.getPackageName(), layoutDhikr(k));
            v.setTextViewText(R.id.item_dhikr_n, String.valueOf(lireDhikr(p, d[1])));
            v.setTextColor(R.id.item_dhikr_n, k.rouge);
            v.setImageViewBitmap(R.id.item_dhikr_img, imageArabe(c, d[2], policeArabe(k), k.texte));
            Intent remplissage = new Intent();
            remplissage.putExtra("quoi", d[0]);
            v.setOnClickFillInIntent(R.id.item_dhikr, remplissage);
            vues.add(v);
        }
        return vues;
    }

    static int policeArabe(Couleurs k) {
        switch (k.arabe) {
            case "amiri": return R.font.ar_amiri;
            case "scheherazade": return R.font.ar_scheherazade;
            case "naskh": return R.font.ar_naskh;
            case "kufi": return R.font.ar_kufi;
            default: return R.font.ar_ruqaa;
        }
    }

    /**
     * Dessine un texte arabe (avec tachkil) en image, avec la police choisie.
     * Une image s'affiche pareil sur tous les téléphones, contrairement à une police dans un widget.
     */
    static Bitmap imageArabe(Context c, String texte, int police, int couleur) {
        Typeface tf = Typeface.DEFAULT;
        if (Build.VERSION.SDK_INT >= 26) {
            try { tf = c.getResources().getFont(police); } catch (Exception ignore) { }
        }
        float densite = c.getResources().getDisplayMetrics().density;
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(tf);
        p.setTextSize(26 * densite);
        p.setColor(couleur);
        int largeur = (int) Math.ceil(Layout.getDesiredWidth(texte, p)) + (int) (6 * densite);
        StaticLayout l = StaticLayout.Builder.obtain(texte, 0, texte.length(), p, largeur)
                .setTextDirection(TextDirectionHeuristics.RTL)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setIncludePad(true)
                .build();
        Bitmap b = Bitmap.createBitmap(largeur, Math.max(1, l.getHeight()), Bitmap.Config.ARGB_8888);
        l.draw(new Canvas(b));
        return b;
    }

    // ---------- Dhikr ----------

    static String aujourdhui() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    /** Compteur du jour (0 si on a changé de jour). */
    static int lireDhikr(SharedPreferences p, String cle) {
        if (!aujourdhui().equals(p.getString(CLE_DHIKR_JOUR, ""))) return 0;
        return p.getInt(cle, 0);
    }

    static void compterDhikr(Context c, String quoi) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String cle = "istighfar".equals(quoi) ? CLE_ISTIGHFAR : "subhan".equals(quoi) ? CLE_SUBHAN : CLE_AKBAR;
        SharedPreferences.Editor e = p.edit();
        if (!aujourdhui().equals(p.getString(CLE_DHIKR_JOUR, ""))) {
            // Nouveau jour : on repart de zéro
            e.putString(CLE_DHIKR_JOUR, aujourdhui()).putInt(CLE_AKBAR, 0).putInt(CLE_ISTIGHFAR, 0).putInt(CLE_SUBHAN, 0);
            e.putInt(cle, 1);
        } else {
            e.putInt(cle, p.getInt(cle, 0) + 1);
        }
        // Le jour précédent est rangé dans l'historique avant la remise à zéro
        e.putString(CLE_DHIKR_HISTO, historiqueDhikr(p).toString());
        e.apply();
    }

    /** Totaux par jour : {"2026-12-22": {"akbar": 3, "istighfar": 0, "subhan": 5}}, compteurs actuels compris. */
    static JSONObject historiqueDhikr(SharedPreferences p) {
        JSONObject histo;
        try { histo = new JSONObject(p.getString(CLE_DHIKR_HISTO, "{}")); }
        catch (JSONException ex) { histo = new JSONObject(); }
        String jour = p.getString(CLE_DHIKR_JOUR, "");
        if (jour != null && !jour.isEmpty()) {
            try {
                JSONObject n = new JSONObject();
                n.put("akbar", p.getInt(CLE_AKBAR, 0));
                n.put("istighfar", p.getInt(CLE_ISTIGHFAR, 0));
                n.put("subhan", p.getInt(CLE_SUBHAN, 0));
                histo.put(jour, n);
            } catch (JSONException ignore) { }
        }
        return histo;
    }

    /** Petite vibration à chaque +1. */
    static void vibrer(Context c) {
        try {
            Vibrator vib = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (vib == null) return;
            if (Build.VERSION.SDK_INT >= 26) vib.vibrate(VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE));
            else vib.vibrate(18);
        } catch (Exception ignore) { }
    }

    // ---------- Afficher / cacher ----------

    static boolean estAffiche(Context c) {
        long jusqua = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(CLE_AFFICHE, 0);
        return System.currentTimeMillis() < jusqua;
    }

    /** Affiche les tâches pour 10 s, puis un réveil remet le widget en mode caché. */
    static void prolongerAffichage(Context c) {
        long fin = System.currentTimeMillis() + DUREE_AFFICHAGE;
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(CLE_AFFICHE, fin).apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent i = new Intent(c, WidgetTaches.class).setAction(ACTION_CACHER);
        PendingIntent pi = PendingIntent.getBroadcast(c, 8, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.set(AlarmManager.RTC, fin, pi);
        else am.setExact(AlarmManager.RTC, fin, pi);
    }

    static RemoteViews dessinerCarre(Context c, List<Ligne> lignes, Couleurs k, Date maintenant) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layoutCarre(k));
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

    /** Une ligne de la liste : rond, texte complet (barré si cochée/faite), heure, et ce que fait le rond. */
    static RemoteViews vueLigne(Context c, Ligne l, Couleurs k) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layoutTache(k));
        boolean barree = l.etat == COCHEE || l.etat == FAITE;
        CharSequence texte = l.titre;
        if (barree) {
            SpannableString s = new SpannableString(l.titre);
            s.setSpan(new StrikethroughSpan(), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            texte = s;
        }
        v.setTextViewText(R.id.item_texte, texte);
        boolean normal = l.etat == A_FAIRE && l.section != DEMAIN;
        v.setTextColor(R.id.item_texte, normal ? k.texte : k.gris);
        v.setTextViewText(R.id.item_heure, l.info == null ? "" : l.info);
        v.setTextColor(R.id.item_heure, l.section == RETARD ? k.rouge : k.gris);
        if (l.etat == LIBRE || l.id == null) {
            v.setViewVisibility(R.id.item_case, View.INVISIBLE);
            return v;
        }
        v.setViewVisibility(R.id.item_case, View.VISIBLE);
        int icone = barree ? R.drawable.widget_case_coche
                : l.section == RETARD ? R.drawable.widget_case_retard
                : l.section == DEMAIN ? R.drawable.widget_case_demain
                : R.drawable.widget_case;
        v.setImageViewResource(R.id.item_case, icone);
        Intent remplissage = new Intent();
        remplissage.putExtra("id", l.id);
        remplissage.putExtra("faite", l.faiteDansAppli ? "1" : "0");
        v.setOnClickFillInIntent(R.id.item_case, remplissage);
        return v;
    }

    static RemoteViews vueTitre(Context c, String titre, int couleur, Couleurs k) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layoutTitre(k));
        v.setTextViewText(R.id.item_titre, titre);
        v.setTextColor(R.id.item_titre, couleur);
        return v;
    }

    /** Toutes les lignes de la liste (titres de section + tâches), prêtes à afficher. */
    static List<RemoteViews> vuesListe(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Couleurs k = lireCouleurs(p);
        Calendar cal = Calendar.getInstance();
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String auj = iso.format(cal.getTime());
        cal.add(Calendar.DAY_OF_YEAR, 1);
        String demain = iso.format(cal.getTime());
        cal.add(Calendar.DAY_OF_YEAR, -2);
        String hier = iso.format(cal.getTime());
        List<Ligne> lignes = calculerLignes(p, auj, demain, hier);
        List<RemoteViews> vues = new ArrayList<>();
        if (lignes == null) return vues;
        int nbRetard = 0, nbJour = 0;
        for (Ligne l : lignes) {
            if (l.section == RETARD && l.etat == A_FAIRE) nbRetard++;
            if (l.section == JOUR && l.etat == A_FAIRE) nbJour++;
        }
        int section = -1;
        for (Ligne l : lignes) {
            if (l.section != section) {
                section = l.section;
                if (section == RETARD) vues.add(vueTitre(c, "En retard · " + nbRetard, k.rouge, k));
                else if (section == JOUR) vues.add(vueTitre(c, nbJour > 0 ? "Aujourd'hui · " + nbJour : "Aujourd'hui", k.jour, k));
                else vues.add(vueTitre(c, "Demain", k.gris, k));
            }
            vues.add(vueLigne(c, l, k));
        }
        return vues;
    }

    // ---------- Couleurs ----------

    static Couleurs lireCouleurs(SharedPreferences p) {
        Couleurs k = new Couleurs();
        try {
            String brut = p.getString(CLE_STYLE, null);
            if (brut == null) return k;
            JSONObject s = new JSONObject(brut);
            k.police = s.optString("texte", "inter");
            k.arabe = s.optString("arabe", "ruqaa");
            String fond = s.optString("fond", "#FFFFFF");
            int opacite = s.optInt("opacite", 100); // 0 = invisible, 100 = plein
            if ("transparent".equals(fond)) { fond = "#000000"; opacite = 27; }
            k.fond = Color.parseColor(fond);
            k.alpha = Math.max(0, Math.min(255, Math.round(opacite * 2.55f)));
            // La transparence ne touche QUE le cadre : l'écriture reste pleine, et sa couleur dépend
            // seulement de la couleur du fond choisie (fond foncé → texte clair), pas du pourcentage.
            boolean fonce = luminance(k.fond) < 0.5;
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
