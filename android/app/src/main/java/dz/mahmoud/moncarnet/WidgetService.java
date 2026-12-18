package dz.mahmoud.moncarnet;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import java.util.ArrayList;
import java.util.List;

/**
 * Fournit les lignes de la liste du widget (titres + tâches). Grâce à elle, la liste défile
 * quand il y a plus de tâches que de place, et chaque tâche s'affiche en entier (sur plusieurs lignes si besoin).
 */
public class WidgetService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Fabrique(getApplicationContext());
    }

    static class Fabrique implements RemoteViewsFactory {
        private final Context c;
        private List<RemoteViews> vues = new ArrayList<>();

        Fabrique(Context c) { this.c = c; }

        @Override public void onCreate() { }
        @Override public void onDataSetChanged() { vues = WidgetTaches.vuesListe(c); }
        @Override public void onDestroy() { vues.clear(); }
        @Override public int getCount() { return vues.size(); }
        @Override public RemoteViews getViewAt(int position) { return position < vues.size() ? vues.get(position) : null; }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 2; }
        @Override public long getItemId(int position) { return position; }
        @Override public boolean hasStableIds() { return false; }
    }
}
