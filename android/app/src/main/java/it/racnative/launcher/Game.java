package it.racnative.launcher;

import android.app.NativeActivity;
import android.os.Bundle;
import android.system.Os;
import java.io.File;

public final class Game extends NativeActivity {
    static { System.loadLibrary("racboot"); }
    public static byte[] request(byte[] method, byte[] url, byte[] token, byte[] body,
                                 int connectMs, int totalMs) throws java.io.IOException {
        return Directory.request(method, url, token, body, connectMs, totalMs);
    }
    private TouchPad pad;
    private android.widget.PopupWindow overlay;
    private boolean menu;
    public void setMenu(boolean active) {
        runOnUiThread(() -> {
            menu = active;
            if (pad != null) pad.setMenu(active);
        });
    }
    public void setTouch(boolean enabled) {
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            if (overlay == null) {
                pad = new TouchPad(this);
                pad.setMenu(menu);
                overlay = new android.widget.PopupWindow(pad,-1,-1,false);
                overlay.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(0));
            }
            if (enabled && !overlay.isShowing()) overlay.showAtLocation(getWindow().getDecorView(),android.view.Gravity.TOP,0,0);
            if (!enabled) { pad.release(); overlay.dismiss(); }
        });
    }
    @Override protected void onPause() {
        if (pad!=null) pad.release();
        super.onPause();
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused && pad!=null) pad.release();
    }
    public void copyLobby(String code) {
        runOnUiThread(() -> getSystemService(android.content.ClipboardManager.class)
            .setPrimaryClip(android.content.ClipData.newPlainText("RAC Native", code)));
    }
    @Override protected void onCreate(Bundle state) {
        try {
            File slot = new File(getFilesDir(), getIntent().getBooleanExtra("slotB", false) ? "b" : "a");
            Os.setenv("RAC_ANDROID_ROOT", slot.getAbsolutePath(), true);
            Os.setenv("RAC_ANDROID_USER", new File(getFilesDir(),"userdata").getAbsolutePath(),true);
            Os.setenv("RAC_ANDROID_TOUCH", getIntent().getBooleanExtra("touch", true) ? "1" : "0", true);
        } catch (android.system.ErrnoException e) {
            throw new IllegalStateException(e);
        }
        super.onCreate(state);
        getWindow().getDecorView().post(() -> setTouch(getIntent().getBooleanExtra("touch",true)));
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
    @Override protected void onDestroy() {
        if (overlay!=null) overlay.dismiss();
        super.onDestroy();
        if (isFinishing()) System.exit(0);
    }
}
