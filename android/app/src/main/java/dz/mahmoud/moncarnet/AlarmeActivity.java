package dz.mahmoud.moncarnet;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;

/**
 * Écran d'alarme d'une tâche « insister » : il s'affiche par-dessus l'écran verrouillé quand la sonnerie commence
 * (10 min sans réponse) et se ferme dès qu'on répond, ici, sur la notification ou sur le widget.
 */
public class AlarmeActivity extends Activity {

    private static AlarmeActivity ouverte;
    private String tache;

    /** Ferme l'écran si la tâche a reçu une réponse ailleurs. */
    static void fermer(String tache) {
        final AlarmeActivity a = ouverte;
        if (a != null && tache != null && tache.equals(a.tache)) a.runOnUiThread(a::finish);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        ouverte = this;
        dessiner(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        dessiner(i);
    }

    @Override
    protected void onDestroy() {
        if (ouverte == this) ouverte = null;
        super.onDestroy();
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private void dessiner(Intent i) {
        String demandee = i.getStringExtra("tache");
        if (demandee == null) { finish(); return; }
        if (demandee.equals(tache)) return; // rappel suivant de la même tâche : l'écran est déjà là, on ne le redessine pas
        tache = demandee;
        String titre = i.getStringExtra("titre"), texte = i.getStringExtra("texte");
        titre = titre == null ? "" : titre.replace("🔔", "").trim(); // la cloche est déjà dessinée

        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(28), dp(56), dp(28), dp(40));
        page.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.parseColor("#0B2F24"), Color.parseColor("#1F7A5C")}));

        TextClock heure = new TextClock(this);
        heure.setFormat24Hour("HH:mm");
        heure.setFormat12Hour("HH:mm");
        heure.setTextSize(60);
        heure.setTextColor(Color.WHITE);
        heure.setTypeface(Typeface.create("sans-serif-light", Typeface.NORMAL));
        heure.setGravity(Gravity.CENTER);
        page.addView(heure);

        // L'animation prend toute la place libre au milieu
        page.addView(new OndesView(this), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        TextView nom = ligne(titre, 28, true, "#FFFFFF");
        nom.setMaxLines(4);
        nom.setEllipsize(TextUtils.TruncateAt.END);
        page.addView(nom);
        TextView detail = ligne(texte == null ? "" : texte, 16, false, "#C4E6D8");
        detail.setPadding(0, dp(8), 0, dp(16));
        page.addView(detail);

        View fait = bouton("Fait", 18, "#FFFFFF", "#1F7A5C", "fait", 0);
        page.addView(fait, rang());
        LinearLayout rangee = new LinearLayout(this);
        rangee.addView(bouton("+10 min", 16, "#2EFFFFFF", "#FFFFFF", "reporter", 10), colonne(0));
        rangee.addView(bouton("+30 min", 16, "#2EFFFFFF", "#FFFFFF", "reporter", 30), colonne(10));
        rangee.addView(bouton("+1 h", 16, "#2EFFFFFF", "#FFFFFF", "reporter", 60), colonne(10));
        page.addView(rangee);
        View annuler = bouton("Annuler la tâche", 16, "#00FFFFFF", "#FFC2BB", "annuler", 0);
        page.addView(annuler, rang());
        setContentView(page);

        // Les textes et les boutons montent doucement, l'un après l'autre (toujours visibles, même sans animation)
        View[] arrivent = {nom, detail, fait, rangee, annuler};
        for (int n = 0; n < arrivent.length; n++) {
            arrivent[n].setTranslationY(dp(28));
            arrivent[n].animate().translationY(0f).setStartDelay(n * 45L).setDuration(320L).setInterpolator(new DecelerateInterpolator(2f)).start();
        }
    }

    private TextView ligne(String s, int taille, boolean gras, String couleur) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(taille);
        t.setTextColor(Color.parseColor(couleur));
        t.setGravity(Gravity.CENTER);
        if (gras) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    /** Toute la largeur, 58 dp de haut, espacé de ce qui précède. */
    private LinearLayout.LayoutParams rang() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(58));
        p.setMargins(0, dp(10), 0, 0);
        return p;
    }

    /** Un tiers de la rangée « +10 min · +30 min · +1 h ». */
    private LinearLayout.LayoutParams colonne(int margeGauche) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f);
        p.setMargins(dp(margeGauche), 0, 0, 0);
        return p;
    }

    private View bouton(String s, int taille, String fond, String couleur, final String quoi, final int minutes) {
        TextView t = ligne(s, taille, true, couleur);
        GradientDrawable forme = new GradientDrawable();
        forme.setColor(Color.parseColor(fond));
        forme.setCornerRadius(dp(20));
        t.setBackground(forme);
        t.setClickable(true);
        t.setOnClickListener(v -> {
            RappelsNatifs.repondre(this, tache, quoi, minutes);
            finish();
        });
        return t;
    }
}
