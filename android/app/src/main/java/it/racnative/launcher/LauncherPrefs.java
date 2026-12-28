package it.racnative.launcher;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.view.*;
import org.json.*;

final class LauncherPrefs {
    private final SharedPreferences p;
    private static volatile String language="auto";

    LauncherPrefs(Context context) {
        p=context.getSharedPreferences("launcher",Context.MODE_PRIVATE);
        language=p.getString("lang","auto");
    }
    static boolean italian() {
        return "it".equals(language.equals("auto")?java.util.Locale.getDefault().getLanguage():language);
    }
    boolean swap() { return p.getBoolean("swap",false); }
    boolean fullscreen() { return p.getBoolean("fullscreen",true); }
    int keep() { return p.getInt("keep",5); }
    void cycle(String key) {
        SharedPreferences.Editor e=p.edit();
        switch(key) {
            case "lang" -> {
                language=switch(language) { case "auto" -> "it"; case "it" -> "en"; default -> "auto"; };
                e.putString(key,language);
            }
            case "keep" -> e.putInt(key,switch(keep()) {case 3 -> 5; case 5 -> 10; case 10 -> 20; default -> 3;});
            case "scale" -> e.putInt(key,switch(p.getInt(key,100)) {case 90 -> 100; case 100 -> 110; case 110 -> 125; default -> 90;});
            case "sfx","ambience" -> e.putInt(key,(p.getInt(key,key.equals("sfx")?50:0)+25)%125);
            case "swap","fullscreen" -> e.putBoolean(key,!p.getBoolean(key,key.equals("fullscreen")));
            default -> { return; }
        }
        e.apply();
    }
    JSONObject state() throws JSONException {
        return new JSONObject().put("lang",language).put("it",italian()).put("swap",swap())
            .put("fullscreen",fullscreen()).put("keep",keep()).put("scale",p.getInt("scale",100))
            .put("sfx",p.getInt("sfx",50)).put("ambience",p.getInt("ambience",0));
    }
    static void immersive(Window window,boolean enabled) {
        if (Build.VERSION.SDK_INT>=30) {
            WindowInsetsController c=window.getInsetsController();
            if (c==null) return;
            if (enabled) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            } else {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
                c.show(WindowInsets.Type.navigationBars());
            }
        } else {
            window.getDecorView().setSystemUiVisibility(enabled?
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_FULLSCREEN:0);
        }
    }
}
