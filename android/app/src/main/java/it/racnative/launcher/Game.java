package it.racnative.launcher;

import android.app.NativeActivity;
import android.hardware.input.InputManager;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.InputDevice;
import android.system.Os;
import java.io.File;

public final class Game extends NativeActivity implements InputManager.InputDeviceListener {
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
    private static native void devicesChanged();
    private Vibrator motor;
    private int vibratingId = -1;
    private boolean resumed;
    private void stopPad() {
        if (motor != null) motor.cancel();
        vibratingId = -1;
        motor = null;
    }
    // Called on the NativeActivity looper. Only use the physical controller's
    // own motor. A short pulse also expires if the game stops polling.
    public void rumblePad(int id,int strength) {
        runOnUiThread(() -> {
            if (id!=vibratingId || strength<=0 || !resumed) stopPad();
            if (!resumed || id<0 || strength<=0) return;
            if (motor==null) {
                InputDevice pad = InputDevice.getDevice(id);
                if (pad==null || pad.isVirtual() || !pad.getVibrator().hasVibrator()) return;
                motor=pad.getVibrator();
                vibratingId=id;
            }
            motor.vibrate(VibrationEffect.createOneShot(180,Math.min(strength,255)));
        });
    }
    @Override public void onInputDeviceAdded(int id) { devicesChanged(); }
    @Override public void onInputDeviceChanged(int id) { devicesChanged(); }
    @Override public void onInputDeviceRemoved(int id) {
        if (id==vibratingId) stopPad();
        devicesChanged();
    }
    @Override protected void onResume() {
        super.onResume();
        resumed=true;
        getSystemService(InputManager.class).registerInputDeviceListener(this,null);
    }
    @Override protected void onPause() {
        resumed=false;
        getSystemService(InputManager.class).unregisterInputDeviceListener(this);
        stopPad();
        if (pad!=null) pad.release();
        super.onPause();
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && getIntent().getBooleanExtra("fullscreen",false)) LauncherPrefs.immersive(getWindow(),true);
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
            int scale=getIntent().getIntExtra("autoScaleMax",0);
            if (scale==1 || scale==2) Os.setenv("RAC1_RENDER_SCALE",scale==1?"75":"50",true);
            else Os.unsetenv("RAC1_RENDER_SCALE");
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
