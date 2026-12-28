package it.racnative.launcher;

import android.content.*;
import android.net.Uri;
import org.json.*;

final class Updates {
    static void startup(Library a) {}
    static void state(Context c,JSONObject data) throws JSONException { data.put("playStore",true); }
    static void action(Library a,String key) {
        if (!key.equals("check")) return;
        a.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://play.google.com/store/apps/details?id="+a.getPackageName())));
    }
}
