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
    private static final int PICK = 42;
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView web;
    private File root;
    private SharedPreferences prefs;
    private static volatile boolean busy;
    private static java.lang.ref.WeakReference<Library> current = new java.lang.ref.WeakReference<>(null);
    private static String status = "";
    private static int progress;
    private boolean stick;
    private static boolean available;
    private long version;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        root = getFilesDir();
        current = new java.lang.ref.WeakReference<>(this);
        prefs = getSharedPreferences("library", MODE_PRIVATE);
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
    }
    private File activeDisc() { return new File(root, prefs.getString("disc","disc.iso")); }
    private boolean slotB() { return prefs.getBoolean("slotB",false); }
    private boolean ready() { return new File(root,slotB()?"b/game.so":"a/game.so").isFile() && prefs.contains("slotB"); }
    private void state() {
        Library active = current.get();
        if (active == null || active.isDestroyed()) return;
        if (active != this) { active.state(); return; }
        if (busy) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        try {
            JSONObject data = new JSONObject().put("busy",busy).put("ready",ready()).put("status",status)
                .put("progress",progress).put("hasDisc",activeDisc().isFile()).put("touch",prefs.getBoolean("touch",true))
                .put("available",available).put("outdated",ready() && prefs.getLong("built",0)<version)
                .put("space",root.getUsableSpace()/GIB);
            web.evaluateJavascript("window.renderState?.("+data+")",null);
        } catch (org.json.JSONException e) { throw new IllegalStateException(e); }
    }
    private void update(String text, int value) {
        runOnUiThread(() -> { status=text; progress=value; state(); });
    }
    public final class Bridge {
        @JavascriptInterface public void refresh() { runOnUiThread(Library.this::state); }
        @JavascriptInterface public void back() { runOnUiThread(() -> { if (!busy) finish(); }); }
        @JavascriptInterface public void controls(boolean touch) {
            prefs.edit().putBoolean("touch", touch).apply();
            refresh();
        }
        @JavascriptInterface public void install() {
            runOnUiThread(() -> {
                if (!busy) startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
            });
        }
        @JavascriptInterface public void updates() {
            runOnUiThread(() -> {
                if (busy) return;
                if (available) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(Updates.RELEASES))); }
                    catch (ActivityNotFoundException e) { update("Browser non disponibile",0); }
                    return;
                }
                busy=true;
                update("Ricerca aggiornamenti Android…",0);
                worker.execute(() -> {
                    try {
                        int newest=Updates.latest();
                        available=newest>version;
                        update(available ? "Disponibile APK "+newest+" · dopo l’installazione aggiorna RAC1" :
                            newest==0 ? "Nessun APK Android pubblicato nelle ultime release" : "Launcher aggiornato",0);
                    } catch (Exception e) { update("Controllo aggiornamenti non riuscito · "+e.getMessage(),0); }
                    finally { runOnUiThread(() -> { busy=false; state(); }); }
                });
            });
        }
        @JavascriptInterface public void rebuild() { runOnUiThread(() -> build(null)); }
        @JavascriptInterface public void play() {
            runOnUiThread(() -> {
                if (!busy && ready()) startActivity(new Intent(Library.this, Game.class)
                    .putExtra("slotB",slotB()).putExtra("touch",prefs.getBoolean("touch",true)));
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (request==PICK && result==RESULT_OK && data!=null && data.getData()!=null
                && "content".equals(data.getData().getScheme())) build(data.getData());
    }
    private void build(Uri uri) {
        if (busy) return;
        busy=true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        update("Preparazione…",0);
        worker.execute(() -> {
            File tmp = new File(root,"incoming.iso");
            try {
                boolean next = !slotB();
                File target = new File(root, next?"b":"a");
                File disc = activeDisc();
                if (root.getUsableSpace() < (uri==null?7:12)*GIB) throw new IOException("Spazio insufficiente");
                if (uri!=null) {
                    try (InputStream in=getContentResolver().openInputStream(uri);
                         OutputStream out=new FileOutputStream(tmp)) {
                        if (in==null) throw new IOException("ISO non leggibile");
                        byte[] block = new byte[1024*1024];
                        long size=0;
                        int n, last=-1;
                        while ((n=in.read(block))!=-1) {
                            size+=n;
                            if (size>5*GIB) throw new IOException("Immagine troppo grande per RAC1");
                            out.write(block,0,n);
                            int pct=(int)(size*15/(4*GIB));
                            if (pct!=last) { update("Importazione ISO…",pct); last=pct; }
                        }
                    }
                }
                update("Verifica del disco e degli strumenti…",16);
                unpack("tools.zip",new File(root,"tools"));
                // Only clear the inactive slot. Never follow the setup ISO symlink.
                if (target.exists()) {
                    try (var entries=Files.walk(target.toPath())) {
                        for (var entry : entries.sorted(java.util.Comparator.reverseOrder()).toArray(java.nio.file.Path[]::new))
                            Files.delete(entry);
                    }
                }
                unpack("port.zip",target);
                run(target,uri==null?disc:tmp,"check");
                File candidate = disc;
                if (uri!=null) {
                    candidate = new File(root,disc.getName().equals("disc.iso") ? "next.iso" : "disc.iso");
                    android.system.Os.rename(tmp.getPath(),candidate.getPath());
                }
                run(target,candidate,uri==null && ready() ? "update" : "build");
                if (!new File(target,"game.so").isFile()) throw new IOException("Build incompleta");
                if (!prefs.edit().putBoolean("slotB",next).putString("disc",candidate.getName()).putLong("built",version).commit()) throw new IOException("Salvataggio non riuscito");
                if (uri!=null) disc.delete();
                update("RAC1 · Installazione completata",100);
            } catch (Exception e) {
                Log.e("RacInstall","Setup failed",e);
                update("Installazione interrotta · "+e.getMessage(),0);
            } finally {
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
        File tools=new File(root,"tools");
        String bin=getApplicationInfo().nativeLibraryDir;
        ProcessBuilder pb=new ProcessBuilder(bin+"/libpython3.14-bin.so","-Bu","install.py",mode,iso.getPath(),bin);
        pb.directory(cwd).redirectErrorStream(true);
        pb.environment().put("LD_LIBRARY_PATH",tools+"/lib");
        pb.environment().put("PYTHONHOME",tools.getPath());
        pb.environment().put("HOME",root.getPath());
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
