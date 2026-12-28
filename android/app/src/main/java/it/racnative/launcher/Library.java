package it.racnative.launcher;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.*;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.nio.file.Files;
import java.util.concurrent.*;
import java.util.zip.*;

public final class Library extends Activity {
    private static final String ORIGIN = "https://rac.invalid/";
    private static final long GIB = 1L << 30;
    private static final int PICK = 42, EDIT_PAD = 43;
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView web;
    // A single installer runs at a time. Never switch its chapter mid-import.
    private static int chapter=1;
    private static boolean picking;
    private final boolean[] packaged=new boolean[5];
    private int selected;
    private File root;
    private SharedPreferences prefs;
    private static volatile boolean busy;
    private static java.lang.ref.WeakReference<Library> current = new java.lang.ref.WeakReference<>(null);
    private static String status = "";
    private static int progress;
    private boolean stick;
    private boolean vulkan13;
    private boolean supported(int id) {
        return (id == 1 || id == 3 || android.os.Build.VERSION.SDK_INT >= 33);
    }
    private static long started;
    private static volatile boolean resumed;
    private static final android.os.Handler ui=new android.os.Handler(android.os.Looper.getMainLooper());
    static void postUpdate(Runnable task) {
        ui.post(()->{
            task.run();
            Library a=current.get();
            if (a!=null && a.web!=null && !a.isDestroyed()) a.state();
        });
    }
    static void openInstaller(Intent intent) {
        ui.post(()->{
            Library a=current.get();
            if (a==null || !resumed || busy || picking || a.isDestroyed() || !a.hasWindowFocus()) return;
            try { a.startActivity(intent); }
            catch (ActivityNotFoundException | SecurityException e) { a.update("Installer unavailable",0); }
        });
    }
    @Override protected void onResume() { super.onResume(); resumed=true; if(web!=null) state(); }
    @Override protected void onPause() { resumed=false; super.onPause(); }
    private int required(boolean importing) { return (selected==1?7:14)+(importing?5:0); }
    private static boolean italian() { return "it".equals(java.util.Locale.getDefault().getLanguage()); }

    private long version;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        current = new java.lang.ref.WeakReference<>(this);
        if (!busy && saved!=null) {
            chapter=saved.getInt("chapter",chapter);
            picking=saved.getBoolean("picking",false);
        }
        try {
            var assets=java.util.Arrays.asList(getAssets().list(""));
            for (int i=1;i<=4;i++) packaged[i]=assets.contains(pack(i));
            vulkan13=getPackageManager().hasSystemFeature(
                    android.content.pm.PackageManager.FEATURE_VULKAN_HARDWARE_VERSION, (1<<22)|(3<<12));
        } catch (IOException e) { throw new IllegalStateException(e); }
        select(chapter);
        try { version=getPackageManager().getPackageInfo(getPackageName(),0).getLongVersionCode(); }
        catch (android.content.pm.PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (url.startsWith(ORIGIN) && !url.contains("..")) {
                    String path = url.substring(ORIGIN.length());
                    String type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css"
                            : path.endsWith(".woff2") ? "font/woff2" : "text/html";
                    try { return new WebResourceResponse(type, null, getAssets().open("web/"+path)); }
                    catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain","utf-8",null);
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN+"index.html");
        Updates.startup(this);
    }
    @Override protected void onSaveInstanceState(Bundle out) {
        out.putInt("chapter",selected);
        out.putBoolean("picking",picking);
        super.onSaveInstanceState(out);
    }
    private static String pack(int id) { return id==1 ? "port.zip" : "port"+id+".zip"; }
    private void select(int id) {
        selected=chapter=id;
        // Preserve the original RAC1 install and preferences in place.
        root=id==1 ? getFilesDir() : new File(getFilesDir(),"rac"+id);
        prefs=getSharedPreferences(id==1 ? "library" : "library"+id,MODE_PRIVATE);
    }
    private File activeDisc() { return new File(root, prefs.getString("disc","disc.iso")); }
    private boolean slotB() { return prefs.getBoolean("slotB",false); }
    private boolean ready() { return new File(root,slotB()?"b/game.so":"a/game.so").isFile() && prefs.contains("slotB"); }
    private boolean canRestore() {
        return ready() && prefs.contains("previousBuild")
            && new File(root,slotB()?"a/game.so":"b/game.so").isFile();
    }
    private int priorBars;
    private void dimScreen(boolean dim) {
        if (dim == (getWindow().getAttributes().screenBrightness >= 0)) return;
        // The tablet taskbar would otherwise stay lit over the black progress view.
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                if (dim) {
                    priorBars = bars.getSystemBarsBehavior();
                    bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    bars.hide(WindowInsets.Type.navigationBars());
                } else {
                    bars.setSystemBarsBehavior(priorBars);
                    bars.show(WindowInsets.Type.navigationBars());
                }
            }
        } else {
            View decor = getWindow().getDecorView();
            if (dim) priorBars = decor.getSystemUiVisibility();
            decor.setSystemUiVisibility(dim ? priorBars | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION : priorBars);
        }
        WindowManager.LayoutParams params=getWindow().getAttributes();
        params.screenBrightness=dim?.02f:WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
        getWindow().setAttributes(params);
    }
    private void state() {
        Library active = current.get();
        if (active == null || active.isDestroyed()) return;
        if (active != this) { active.state(); return; }
        if (busy) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (getWindow().getAttributes().screenBrightness>=0) dimScreen(false);
        }
        try {
            JSONObject data = new JSONObject().put("chapter",selected).put("packaged",packaged[selected])
                .put("supported",supported(selected)).put("vulkan13",vulkan13)
                .put("busy",busy).put("ready",ready()).put("status",status)
                .put("autoScaleMax",prefs.getInt("autoScaleMax",0))
                .put("canRestore",canRestore()).put("built",prefs.getLong("built",0)).put("apk",version).put("kit",BuildConfig.KIT_REVISIONS[selected])
                .put("progress",progress).put("hasDisc",activeDisc().isFile()).put("touch",prefs.getBoolean("touch",true))
                .put("minimum",required(false)).put("previous",prefs.getLong("previousBuild",0))
                .put("elapsed",busy?(android.os.SystemClock.elapsedRealtime()-started)/1000:0)
                .put("lastDuration",prefs.getLong("lastDuration",0))
                .put("interrupted",!busy && prefs.getBoolean("running",false))
                .put("hasLog",new File(root,"setup.log").isFile())
                .put("outdated",ready() && prefs.getLong("built",0)<BuildConfig.KIT_REVISIONS[selected])
                .put("space",getFilesDir().getUsableSpace()/GIB);
            Updates.state(this,data);
            org.json.JSONArray games=new org.json.JSONArray();
            for(int i=1;i<=4;i++) {
                SharedPreferences g=getSharedPreferences(i==1?"library":"library"+i,MODE_PRIVATE);
                long build=g.getLong("built",0);
                games.put(!packaged[i]?"missing":build==0?"new":build<BuildConfig.KIT_REVISIONS[i]?"update":"ready");
            }
            data.put("games",games);
            web.evaluateJavascript("window.renderState?.("+data+")",null);
        } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
    }
    private void update(String text, int value) {
        runOnUiThread(() -> { status=text; progress=value; state(); });
    }
    public final class Bridge {
        @JavascriptInterface public void choose(int id) {
            runOnUiThread(() -> {
                if (!busy && !picking && id>=1 && id<=4 && id!=selected) {
                    status=""; progress=0;
                    select(id);
                }
                state();
            });
        }
        @JavascriptInterface public void refresh() { runOnUiThread(Library.this::state); }
        @JavascriptInterface public void back() { runOnUiThread(() -> { if (!busy) finish(); }); }
        @JavascriptInterface public void controls(boolean touch) {
            runOnUiThread(() -> {
                if (!busy && !picking) prefs.edit().putBoolean("touch",touch).apply();
                state();
            });
        }
        @JavascriptInterface public void cycleAutoScale() {
            runOnUiThread(() -> {
                if (!busy && !picking && (selected==1 || selected==4)) {
                    int cap=prefs.getInt("autoScaleMax",0);
                    prefs.edit().putInt("autoScaleMax",(cap+1)%3).apply();
                }
                state();
            });
        }
        @JavascriptInterface public void dim(boolean enabled) {
            runOnUiThread(() -> dimScreen(enabled && busy));
        }
        @JavascriptInterface public void restore() {
            runOnUiThread(() -> {
                if (busy || picking || !canRestore()) return;
                int id=selected;
                boolean it="it".equals(java.util.Locale.getDefault().getLanguage());
                new android.app.AlertDialog.Builder(Library.this)
                    .setTitle(it?"Cambiare versione del gioco?":"Switch game build?")
                    .setMessage(it?"Verrà attivata l’altra versione installata. I salvataggi sono condivisi fra le due versioni.":
                        "The other installed build will become active. Both builds share the same saves.")
                    .setNegativeButton(android.R.string.cancel,null)
                    .setPositiveButton(android.R.string.ok,(dialog,which)->{
                        if (busy || picking || id!=selected || !canRestore()) return;
                        long previous=prefs.getLong("previousBuild",0);
                        boolean ok=prefs.edit().putBoolean("slotB",!slotB()).putLong("built",previous)
                            .putLong("previousBuild",prefs.getLong("built",0)).commit();
                        update(ok?"":it?"Impossibile cambiare versione":"Cannot switch builds",0);
                    }).show();
            });
        }
        @JavascriptInterface public void editPad() {
            runOnUiThread(() -> {
                if (!busy && !picking) startActivityForResult(new Intent(Library.this,PadEditor.class)
                    .putExtra("chapter",selected).putExtra("padLayout",prefs.getString("padLayout",null)),EDIT_PAD);
            });
        }
        @JavascriptInterface public void install() {
            runOnUiThread(() -> {
                if (busy || picking || !packaged[selected] || !supported(selected)) return;
                picking=true;
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
            });
        }
        @JavascriptInterface public void updates(String key) {
            runOnUiThread(() -> {
                if (busy || picking) return;
                try { Updates.action(Library.this,key); }
                catch(ActivityNotFoundException | SecurityException e) { update("Store unavailable",0); }
                state();
            });
        }
        @JavascriptInterface public void viewLog() {
            runOnUiThread(()->{
                if (busy || picking) return;
                try(RandomAccessFile file=new RandomAccessFile(new File(root,"setup.log"),"r")) {
                    int size=(int)Math.min(8192,file.length());
                    file.seek(file.length()-size);
                    byte[] data=new byte[size];
                    file.readFully(data);
                    new android.app.AlertDialog.Builder(Library.this)
                        .setTitle(italian()?"Registro installazione":"Installation log")
                        .setMessage(new String(data,java.nio.charset.StandardCharsets.UTF_8))
                        .setPositiveButton(android.R.string.ok,null).show();
                } catch(IOException e) { update(italian()?"Registro non disponibile":"Log unavailable",0); }
            });
        }
        @JavascriptInterface public void rebuild() { runOnUiThread(() -> build(null)); }
        @JavascriptInterface public void play() {
            runOnUiThread(() -> {
                if (!busy && !picking && packaged[selected] && supported(selected) && ready()) startActivity(new Intent(Library.this, selected==1 ? Game.class : SdlGame.class)
                    .putExtra("chapter",selected)
                    .putExtra("padLayout",prefs.getString("padLayout",null))
                    .putExtra("autoScaleMax",prefs.getInt("autoScaleMax",0))
                    .putExtra("slotB",slotB()).putExtra("touch",prefs.getBoolean("touch",true)));
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (request==EDIT_PAD && result==RESULT_OK && data!=null && data.getIntExtra("chapter",0)==selected) {
            prefs.edit().putString("padLayout",PadLayout.read(data.getStringExtra("padLayout")).encode())
                .putBoolean("touch",true).apply();
            state();
        }
        if (request==PICK) picking=false;
        if (request==PICK && result==RESULT_OK && data!=null && data.getData()!=null
                && "content".equals(data.getData().getScheme())) build(data.getData());
    }
    private static void clearDirectory(File target) throws IOException {
        if (!target.exists()) return;
        // Don't follow the setup ISO symlink.
        try (var entries=Files.walk(target.toPath())) {
            for (var entry : entries.sorted(java.util.Comparator.reverseOrder()).toArray(java.nio.file.Path[]::new))
                Files.delete(entry);
        }
    }
    private void build(Uri uri) {
        if (busy || picking || !packaged[selected] || !supported(selected)) return;
        busy=true;
        started=android.os.SystemClock.elapsedRealtime();
        prefs.edit().putBoolean("running",true).apply();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        update("Preparazione…",0);
        worker.execute(() -> {
            File tmp = new File(root,"incoming.iso");
            try {
                Files.createDirectories(root.toPath());
                boolean next = !slotB();
                File target = new File(root, next?"b":"a");
                File disc = activeDisc();
                if (root.getUsableSpace() < required(uri!=null)*GIB) throw new IOException("Spazio insufficiente");
                if (uri!=null) {
                    try (InputStream in=getContentResolver().openInputStream(uri);
                         OutputStream out=new FileOutputStream(tmp)) {
                        if (in==null) throw new IOException("ISO non leggibile");
                        byte[] block = new byte[1024*1024];
                        long size=0;
                        int n, last=-1;
                        while ((n=in.read(block))!=-1) {
                            size+=n;
                            if (size>5*GIB) throw new IOException("Immagine troppo grande");
                            out.write(block,0,n);
                            int pct=(int)(size*15/(5*GIB));
                            if (pct!=last) { update("Importazione ISO…",pct); last=pct; }
                        }
                    }
                }
                update("Verifica del disco e degli strumenti…",16);
                unpack("tools.zip",new File(getFilesDir(),"tools"));
                // Check the ISO and kit before retiring a working rollback slot.
                File staging = new File(root,"staging");
                clearDirectory(staging);
                unpack(pack(selected),staging);
                run(staging,uri==null?disc:tmp,"check");
                if (prefs.contains("previousBuild") && !prefs.edit().remove("previousBuild").commit())
                    throw new IOException("Salvataggio non riuscito");
                clearDirectory(target);
                Files.move(staging.toPath(),target.toPath());
                File candidate = disc;
                if (uri!=null) {
                    candidate = new File(root,disc.getName().equals("disc.iso") ? "next.iso" : "disc.iso");
                    android.system.Os.rename(tmp.getPath(),candidate.getPath());
                }
                run(target,candidate,uri==null && ready() ? "update" : "build");
                if (!new File(target,"game.so").isFile()) throw new IOException("Build incompleta");
                SharedPreferences.Editor activate=prefs.edit().putBoolean("slotB",next)
                    .putString("disc",candidate.getName()).putLong("built",BuildConfig.KIT_REVISIONS[selected]);
                // Only same-disc updates leave a playable previous version.
                if (uri==null && ready()) activate.putLong("previousBuild",prefs.getLong("built",0));
                activate.putLong("lastDuration",(android.os.SystemClock.elapsedRealtime()-started)/1000)
                    .remove("running");
                if (!activate.commit()) throw new IOException("Salvataggio non riuscito");
                if (uri!=null) disc.delete();
                update("Installazione completata",100);
            } catch (Exception e) {
                Log.e("RacInstall","Setup failed",e);
                update("Installazione interrotta · "+e.getMessage(),0);
            } finally {
                prefs.edit().remove("running").apply();
                tmp.delete();
                runOnUiThread(() -> {
                    busy=false;
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    state();
                });
            }
        });
    }
    private void unpack(String name,File dest) throws IOException {
        try (ZipInputStream zip=new ZipInputStream(new BufferedInputStream(getAssets().open(name)))) {
            ZipEntry entry;
            while ((entry=zip.getNextEntry())!=null) {
                if (entry.isDirectory()) continue;
                File file=new File(dest,entry.getName());
                if (!file.getCanonicalPath().startsWith(dest.getCanonicalPath()+"/")) throw new IOException("Percorso non valido");
                Files.createDirectories(file.getParentFile().toPath());
                try (OutputStream out=new BufferedOutputStream(new FileOutputStream(file))) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n=zip.read(buf))!=-1) out.write(buf,0,n);
                }
            }
        }
    }
    private void run(File cwd,File iso,String mode) throws Exception {
        File tools=new File(getFilesDir(),"tools");
        String bin=getApplicationInfo().nativeLibraryDir;
        ProcessBuilder pb=new ProcessBuilder(bin+"/libpython3.14-bin.so","-Bu","install.py",mode,iso.getPath(),bin);
        pb.directory(cwd).redirectErrorStream(true);
        pb.environment().put("LD_LIBRARY_PATH",tools+"/lib:"+bin);
        pb.environment().put("PYTHONHOME",tools.getPath());
        pb.environment().put("HOME",root.getPath());
        pb.environment().put("RAC_CHAPTER",Integer.toString(selected));
        pb.environment().put("TMPDIR",getCacheDir().getPath());
        Process child=pb.start();
        String last="";
        try (BufferedReader in=new BufferedReader(new InputStreamReader(child.getInputStream()));
             PrintWriter log=new PrintWriter(new FileOutputStream(new File(root,"setup.log"),!mode.equals("check")))) {
            String line;
            while ((line=in.readLine())!=null) {
                log.println(line);
                if (line.startsWith("@@ ")) {
                    String[] parts=line.split(" ",3);
                    update(parts[2],Integer.parseInt(parts[1]));
                }
                if (!line.trim().isEmpty()) last=line;
                Log.i("RacInstall",line);
            }
        }
        int exit=child.waitFor();
        if (exit!=0) throw new IOException("("+exit+") "+last.substring(0,Math.min(190,last.length())));
    }
    private void pad(String key) { web.evaluateJavascript("window.pad?.('"+key+"')",null); }
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        String key=switch(e.getKeyCode()) {
            case KeyEvent.KEYCODE_DPAD_LEFT, KeyEvent.KEYCODE_BUTTON_L1 -> "left";
            case KeyEvent.KEYCODE_DPAD_RIGHT, KeyEvent.KEYCODE_BUTTON_R1 -> "right";
            case KeyEvent.KEYCODE_DPAD_UP -> "up";
            case KeyEvent.KEYCODE_DPAD_DOWN -> "down";
            case KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_BUTTON_A -> "ok";
            case KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_BUTTON_B -> "back";
            default -> null;
        };
        if (key==null) return super.dispatchKeyEvent(e);
        if (e.getAction()==KeyEvent.ACTION_DOWN && e.getRepeatCount()==0) pad(key);
        return true;
    }
    @Override public boolean dispatchGenericMotionEvent(MotionEvent e) {
        if (!e.isFromSource(InputDevice.SOURCE_JOYSTICK)) return super.dispatchGenericMotionEvent(e);
        float x=e.getAxisValue(MotionEvent.AXIS_X)+e.getAxisValue(MotionEvent.AXIS_HAT_X);
        float y=e.getAxisValue(MotionEvent.AXIS_Y)+e.getAxisValue(MotionEvent.AXIS_HAT_Y);
        float mag=Math.max(Math.abs(x),Math.abs(y));
        if (mag<.35f) stick=false;
        if (!stick && mag>.65f) {
            stick=true;
            pad(Math.abs(x)>Math.abs(y)?(x<0?"left":"right"):(y<0?"up":"down"));
        }
        return true;
    }
}
