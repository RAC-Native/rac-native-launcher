package it.racnative.launcher;

import android.app.AlertDialog;
import android.os.Bundle;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.system.Os;
import android.view.ViewGroup;
import android.view.WindowManager;
import java.io.File;
import org.libsdl.app.SDLActivity;

public final class SdlGame extends SDLActivity {
    private TouchPad pad;
    private File user;
    private AlertDialog exitPrompt;

    // SDL3's Android GetPrefPath ignores the app name and uses getFilesDir().
    // Keep settings and cards outside both replaceable game slots.
    @Override public File getFilesDir() {
        return user == null ? super.getFilesDir() : user;
    }

    @Override protected String[] getLibraries() { return new String[]{"SDL3", "sdlboot"}; }
    @Override protected String[] getArguments() {
        return getIntent().getIntExtra("chapter",0)==4 ? new String[]{"--boot","--window"} : new String[0];
    }
    @Override protected void onCreate(Bundle state) {
        int chapter=getIntent().getIntExtra("chapter",0);
        if (chapter<2 || chapter>4) throw new IllegalArgumentException("Invalid chapter");
        boolean touch=getIntent().getBooleanExtra("touch",true);
        File root=new File(super.getFilesDir(),"rac"+chapter);
        File slot=new File(root,getIntent().getBooleanExtra("slotB",false)?"b":"a");
        user=new File(root,"userdata");
        if (!user.isDirectory() && !user.mkdirs()) throw new IllegalStateException("Cannot create userdata");
        try {
            if (chapter==4) {
                int cap=getIntent().getIntExtra("autoScaleMax",0);
                Os.setenv("DL_ANDROID_AUTO_SCALE_MAX",Integer.toString(cap),true);
            }
            Os.setenv("RAC_ANDROID_ROOT",slot.getPath(),true);
            Os.setenv("RAC_ANDROID_TOUCH",touch?"1":"0",true);
            Os.setenv("HOME",user.getPath(),true);
            Os.setenv("XDG_CONFIG_HOME",user.getPath(),true);
            Os.setenv("XDG_DATA_HOME",user.getPath(),true);
            Os.setenv("TMPDIR",getCacheDir().getPath(),true);
        } catch (android.system.ErrnoException e) { throw new IllegalStateException(e); }
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (touch) {
            pad=new TouchPad(this);
            addContentView(pad,new ViewGroup.LayoutParams(-1,-1));
        }
    }
    // SDL normally delivers Android Back as a game key. Preserve physical
    // pad events and provide a way out even if the game stops presenting.
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode()==KeyEvent.KEYCODE_BACK
                && !event.isFromSource(InputDevice.SOURCE_GAMEPAD)
                && !event.isFromSource(InputDevice.SOURCE_JOYSTICK)
                && !event.isFromSource(InputDevice.SOURCE_MOUSE)) {
            if (event.getAction()==KeyEvent.ACTION_UP && !event.isCanceled()) onBackPressed();
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
    @Override public void onBackPressed() {
        if (isFinishing() || exitPrompt!=null) return;
        boolean it=getIntent().getBooleanExtra("italian","it".equals(java.util.Locale.getDefault().getLanguage()));
        exitPrompt=new AlertDialog.Builder(this)
            .setTitle(it?"Tornare al launcher?":"Return to the launcher?")
            .setMessage(it?"Perderai i progressi non salvati.":"Unsaved progress will be lost.")
            .setNegativeButton(it?"Continua":"Resume",null)
            .setPositiveButton(it?"Esci":"Exit",(dialog,which)->finish())
            .setOnDismissListener(dialog->exitPrompt=null).show();
    }
    @Override protected void onPause() {
        if (pad!=null) pad.release();
        super.onPause();
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && getIntent().getBooleanExtra("fullscreen",false)) LauncherPrefs.immersive(getWindow(),true);
        if (!focused && pad!=null) pad.release();
    }
    @Override protected void onDestroy() {
        if (exitPrompt!=null) exitPrompt.dismiss();
        super.onDestroy();
        if (isFinishing()) System.exit(0);
    }
}
