package dz.mahmoud.moncarnet;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Notre petit pont maison (widget + réglage batterie) doit être déclaré avant le démarrage
        registerPlugin(CarnetNatifPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
