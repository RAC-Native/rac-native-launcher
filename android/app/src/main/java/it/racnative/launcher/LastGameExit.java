package it.racnative.launcher;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

/** Android can reclaim a background game. Offer recovery only on a reported crash or ANR. */
final class LastGameExit {
    private static SharedPreferences history(Context c) {
        return c.getSharedPreferences("gameRuns",Context.MODE_PRIVATE);
    }
    static void starting(Context c,int game) {
        // RAC2 and RAC3 share :sdl. Starting any SDL game invalidates that
        // process's previous owner, even if a different game is selected later.
        String kind=game==1?":game":":sdl";
        history(c).edit().putInt(kind,game).putLong(kind+"Start",System.currentTimeMillis())
            .remove("failure"+game).apply();
    }
    static void dismiss(Context c,int game) {
        SharedPreferences p=history(c);
        String kind=game==1?":game":":sdl";
        SharedPreferences.Editor change=p.edit().remove("failure"+game);
        if(p.getInt(kind,0)==game) change.remove(kind);
        change.apply();
    }
    static String failure(Context c,int game) {
        if (game>3 || Build.VERSION.SDK_INT<30) return "";
        SharedPreferences p=history(c);
        String kind=game==1?":game":":sdl";
        if (p.getInt(kind,0)==game) {
            long since=p.getLong(kind+"Start",Long.MAX_VALUE);
            try {
                for (ApplicationExitInfo exit:c.getSystemService(ActivityManager.class)
                        .getHistoricalProcessExitReasons(c.getPackageName(),0,16)) {
                    if (exit.getTimestamp()<since || !(c.getPackageName()+kind).equals(exit.getProcessName())) continue;
                    int reason=exit.getReason();
                    String error=switch(reason) {
                        case ApplicationExitInfo.REASON_ANR -> "anr";
                        case ApplicationExitInfo.REASON_CRASH,ApplicationExitInfo.REASON_CRASH_NATIVE -> "crash";
                        default -> "";
                    };
                    p.edit().remove(kind).putString("failure"+game,error).apply();
                    return error;
                }
            } catch (RuntimeException ignored) { /* Optional OS diagnostics. */ }
        }
        return p.getString("failure"+game,"");
    }
}
