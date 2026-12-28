package dz.mahmoud.moncarnet;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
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
        tache = i.getStringExtra("tache");
        if (tache == null) { finish(); return; }
        String titre = i.getStringExtra("titre"), texte = i.getStringExtra("texte");

        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(dp(28), dp(48), dp(28), dp(48));
        page.setBackgroundColor(Color.parseColor("#F4F3EF"));

        page.addView(ligne(titre == null ? "" : titre, 28, true, "#1B211F"));
        TextView detail = ligne(texte == null ? "" : texte, 16, false, "#66706C");
        detail.setPadding(0, dp(10), 0, dp(40));
        page.addView(detail);
        page.addView(bouton("Fait", "#1F7A5C", "#FFFFFF", "fait", 0));
        page.addView(bouton("Dans 10 min", "#E1EFE9", "#1F7A5C", "reporter", 10));
        page.addView(bouton("Dans 30 min", "#E1EFE9", "#1F7A5C", "reporter", 30));
        page.addView(bouton("Dans 1 heure", "#E1EFE9", "#1F7A5C", "reporter", 60));
        page.addView(bouton("Annuler la tâche", "#F4F3EF", "#C23B34", "annuler", 0));
        setContentView(page);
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

    private View bouton(String s, String fond, String couleur, final String quoi, final int minutes) {
        TextView t = ligne(s, 18, true, couleur);
        GradientDrawable forme = new GradientDrawable();
        forme.setColor(Color.parseColor(fond));
        forme.setCornerRadius(dp(18));
        t.setBackground(forme);
        t.setClickable(true);
        t.setOnClickListener(v -> {
            RappelsNatifs.repondre(this, tache, quoi, minutes);
            finish();
        });
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(58));
        p.setMargins(0, dp(10), 0, 0);
        t.setLayoutParams(p);
        return t;
    }
}
