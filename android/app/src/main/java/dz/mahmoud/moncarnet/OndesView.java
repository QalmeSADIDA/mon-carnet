package dz.mahmoud.moncarnet;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;

/**
 * Animation de l'écran d'alarme : trois ondes qui s'élargissent autour d'une cloche qui sonne (0,9 s) puis se repose (0,7 s),
 * au même rythme que la vibration. Même dessin que « dessinerOndes » dans src/alarme.jsx (aperçu).
 */
public class OndesView extends View {

    private final Paint plein = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint trait = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path cloche = new Path();
    private final Path battant = new Path();
    private final long debut = SystemClock.uptimeMillis();
    private final boolean anime;

    public OndesView(Context c) {
        super(c);
        anime = Build.VERSION.SDK_INT < 26 || ValueAnimator.areAnimatorsEnabled(); // « supprimer les animations » du téléphone
        plein.setStyle(Paint.Style.FILL);
        trait.setStyle(Paint.Style.STROKE);
        trait.setStrokeCap(Paint.Cap.ROUND);
        trait.setStrokeWidth(2f);
        trait.setColor(0xFF1F7A5C);
        cloche.moveTo(6f, 8.2f);
        cloche.cubicTo(6f, 4.8f, 8.7f, 2.2f, 12f, 2.2f);
        cloche.cubicTo(15.3f, 2.2f, 18f, 4.8f, 18f, 8.2f);
        cloche.cubicTo(18f, 12.6f, 19.4f, 14f, 20.7f, 15.3f);
        cloche.cubicTo(21.4f, 16f, 20.9f, 17.1f, 20f, 17.1f);
        cloche.lineTo(4f, 17.1f);
        cloche.cubicTo(3.1f, 17.1f, 2.6f, 16f, 3.3f, 15.3f);
        cloche.cubicTo(4.6f, 14f, 6f, 12.6f, 6f, 8.2f);
        cloche.close();
        battant.moveTo(10.1f, 20f);
        battant.cubicTo(10.8f, 21.7f, 13.2f, 21.7f, 13.9f, 20f);
    }

    @Override
    protected void onDraw(Canvas c) {
        super.onDraw(c);
        float t = anime ? (SystemClock.uptimeMillis() - debut) / 1000f : 1.3f;
        float cx = getWidth() / 2f, cy = getHeight() / 2f, grand = Math.min(getWidth(), getHeight()) / 2f, r = grand * .36f;
        for (int i = 0; i < 3; i++) {
            float q = (t / 2.4f + i / 3f) % 1f;
            plein.setColor(Color.argb(Math.round(69 * (1 - q)), 255, 255, 255));
            c.drawCircle(cx, cy, r + (grand - r) * (1 - (1 - q) * (1 - q)), plein);
        }
        float q = (t % 1.6f) / 1.6f;
        float force = q < .5625f ? (float) Math.sin(Math.PI * q / .5625f) : 0f;
        float angle = 17f * force * (float) Math.sin(2 * Math.PI * 5.5 * t);
        plein.setColor(Color.WHITE);
        c.drawCircle(cx, cy, r * (1 + .05f * force), plein);
        float k = r * 1.12f / 24f;
        c.save();
        c.translate(cx, cy);
        c.scale(k, k);
        c.translate(0f, -9.8f);
        c.rotate(angle);
        c.translate(-12f, -2.2f);
        plein.setColor(0xFF1F7A5C);
        c.drawPath(cloche, plein);
        c.translate(-angle * .12f, 0f);
        c.drawPath(battant, trait);
        c.restore();
        if (anime) postInvalidateOnAnimation();
    }
}
