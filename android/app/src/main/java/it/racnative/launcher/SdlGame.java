package it.racnative.launcher;

import android.os.Bundle;
import android.system.Os;
import android.view.ViewGroup;
import android.view.WindowManager;
import java.io.File;
import org.libsdl.app.SDLActivity;

public final class SdlGame extends SDLActivity {
    private TouchPad pad;
    private File user;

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
            Os.setenv("RAC_ANDROID_ROOT",slot.getPath(),true);
            Os.setenv("RAC_ANDROID_TOUCH",touch?"1":"0",true);
            if (chapter==3) {
                // Keep frame submission on the game thread while investigating
                // the level transition on Mali. Keep the saved renderer intact.
                Os.setenv("RAC3_PIPELINE","0",true);
                Os.setenv("RAC3_SINK_THREAD","0",true);
            }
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
    @Override protected void onPause() {
        if (pad!=null) pad.release();
        super.onPause();
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused && pad!=null) pad.release();
    }
    @Override protected void onDestroy() {
        super.onDestroy();
        if (isFinishing()) System.exit(0);
    }
}
