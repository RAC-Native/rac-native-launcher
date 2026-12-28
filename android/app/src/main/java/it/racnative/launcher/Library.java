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
    private static final int PICK = 42, EDIT_PAD = 43, EXPORT = 44;
    private static volatile boolean cardBusy;
    private static String cardStatus="";
    private String exportId;
    private LauncherPrefs options;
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
    @Override protected void onResume() { super.onResume(); resumed=true; if(web!=null) { readProgress(); state(); } }
    @Override protected void onPostResume() {
        super.onPostResume();
        // Process exit reports can arrive just after the game window closes.
        ui.postDelayed(()->{
            if (resumed && !busy && current.get()==this && !isDestroyed() && failure.isEmpty()) {
                String reason=LastGameExit.failure(this,selected);
                if (!reason.isEmpty()) { failure=reason; state(); }
            }
        },1500);
    }
    @Override protected void onPause() { resumed=false; super.onPause(); }
    private int required(boolean importing) { return (selected==1?7:14)+(importing?5:0); }
    private static boolean italian() { return LauncherPrefs.italian(); }

    private long version;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        options=new LauncherPrefs(this);
        current = new java.lang.ref.WeakReference<>(this);
        if (!busy && saved!=null) {
            chapter=saved.getInt("chapter",chapter);
            exportId=saved.getString("exportId");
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
        out.putString("exportId",exportId);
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
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && options!=null) LauncherPrefs.immersive(getWindow(),
            options.fullscreen() || getWindow().getAttributes().screenBrightness>=0);
    }
    private void dimScreen(boolean dim) {
        if (dim == (getWindow().getAttributes().screenBrightness >= 0)) return;
        LauncherPrefs.immersive(getWindow(),dim || options.fullscreen());
        WindowManager.LayoutParams params=getWindow().getAttributes();
        params.screenBrightness=dim?.02f:WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
        getWindow().setAttributes(params);
    }
    private File bootError() { return new File(root,slotB()?"b/boot.err":"a/boot.err"); }
    private File gameLog() {
        return bootError().isFile()?bootError():new File(root,slotB()?"b/game.log":"a/game.log");
    }
    private JSONObject lastGame;
    private String failure="";
    private void readProgress() {
        failure=selected<=3 && bootError().isFile()?"load":LastGameExit.failure(this,selected);
        lastGame=null;
        if(selected>3 || !ready()) return;
        File file=new File(root,"userdata/rac"+selected+"-native/progress.json");
        if (!file.isFile() || file.length()>65536) return;
        try {
            JSONObject record=new JSONObject(new String(Files.readAllBytes(file.toPath()),java.nio.charset.StandardCharsets.UTF_8));
            lastGame=new JSONObject().put("planet",record.optString("planet")).put("name",record.optString("planet_name"))
                .put("visited",record.optJSONArray("visited")).put("percent",record.optInt("percent"))
                .put("playtime",record.optLong("playtime_s")).put("slot",record.optInt("slot"));
        } catch(Exception e) { Log.w("RacLibrary","Progress unavailable",e); }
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
                .put("failure",failure).put("hasGameLog",gameLog().isFile())
                .put("outdated",ready() && prefs.getLong("built",0)<BuildConfig.KIT_REVISIONS[selected])
                .put("space",getFilesDir().getUsableSpace()/GIB);
            data.put("lastGame",lastGame).put("options",options.state()).put("cardBusy",cardBusy).put("cardStatus",cardStatus);
            if (!busy && selected<=3) data.put("cards",new org.json.JSONArray(cards().list()));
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
    private CardBackups cards() { return new CardBackups(root,selected); }
    private boolean cardAllowed() { return resumed && !busy && !picking && selected<=3; }
    private void cardOperation(String id,Uri destination) {
        if (busy || picking || selected>3) return;
        boolean it=italian();
        busy=cardBusy=true;
        started=android.os.SystemClock.elapsedRealtime();
        cardStatus="";
        state();
        worker.execute(()->{
            String result;
            try {
                CardBackups store=cards();
                if (destination!=null) {
                    var path=store.verified(id);
                    try(OutputStream out=getContentResolver().openOutputStream(destination,"wt")) {
                        if (out==null) throw new IOException("Cannot open destination");
                        Files.copy(path,out);
                    }
                    result=it?"Copia esportata":"Backup exported";
                } else if (id!=null) {
                    store.restore(id,options.keep());
                    result=it?"Memory card ripristinata":"Memory card restored";
                } else {
                    result=store.save("manual",options.keep())==null?
                        (it?"Nessun salvataggio presente":"No saved games yet"):(it?"Backup creato":"Backup created");
                }
            } catch(Exception e) {
                Log.e("RacCards","Card operation failed",e);
                result=it?"Operazione non riuscita. Controlla la copia e lo spazio libero.":
                    "Operation failed. Check the backup and free space.";
            }
            String text=result;
            runOnUiThread(()->{
                cardStatus=text;
                busy=cardBusy=false;
                state();
            });
        });
    }
    public final class Bridge {
        @JavascriptInterface public void gameOptions(int game,String key,int index) {
            runOnUiThread(()->{
                if (key==null || game!=selected || game>3 || !ready() || busy || picking || !resumed) return;
                File base=root;
                worker.execute(()->{
                    JSONObject settings=null;
                    try(InputStream catalog=getAssets().open("web/options"+game+".json")) {
                        GameSettings store=new GameSettings(base,game,catalog);
                        if (!key.isEmpty()) store.write(key,index);
                        settings=store.read();
                    } catch(Exception e) { Log.e("RacLibrary","Settings unavailable",e); }
                    JSONObject result=settings;
                    runOnUiThread(()->{
                        if (isDestroyed() || game!=selected) return;
                        if (result!=null && game==1 && "render_scale".equals(key)) {
                            prefs.edit().remove("autoScaleMax").apply();
                            state();
                        }
                        web.evaluateJavascript("window.renderOptions?.("+game+","+result+")",null);
                    });
                });
            });
        }
        @JavascriptInterface public void preference(String key) {
            runOnUiThread(()->{
                if (busy || picking || key==null) return;
                options.cycle(key);
                if (key.equals("fullscreen")) LauncherPrefs.immersive(getWindow(),options.fullscreen());
                state();
            });
        }
        @JavascriptInterface public void saveCard() {
            runOnUiThread(()->{ if (cardAllowed()) cardOperation(null,null); });
        }
        @JavascriptInterface public void restoreCard(String id) {
            runOnUiThread(()->{
                if (!cardAllowed() || !cards().list().contains(id)) return;
                int game=selected;
                new android.app.AlertDialog.Builder(Library.this)
                    .setTitle(italian()?"Ripristinare la memory card?":"Restore memory card?")
                    .setMessage(italian()?"I salvataggi attuali verranno copiati prima di sostituirli con il backup scelto.":
                        "Current saves will be backed up before being replaced with the selected backup.")
                    .setNegativeButton(android.R.string.cancel,null)
                    .setPositiveButton(android.R.string.ok,(d,w)->{
                        if (cardAllowed() && game==selected) cardOperation(id,null);
                    }).show();
            });
        }
        @JavascriptInterface public void exportCard(String id) {
            runOnUiThread(()->{
                if (!cardAllowed() || !cards().list().contains(id)) return;
                picking=true;
                exportId=id;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("application/zip")
                        .putExtra(Intent.EXTRA_TITLE,"rac"+selected+"-"+id.substring(0,13)+".zip"),EXPORT);
                } catch(ActivityNotFoundException | SecurityException e) {
                    picking=false;
                    exportId=null;
                    cardStatus=italian()?"Esportazione non disponibile":"Export unavailable";
                    state();
                }
            });
        }
        @JavascriptInterface public void choose(int id) {
            runOnUiThread(() -> {
                if (!busy && !picking && id>=1 && id<=4 && id!=selected) {
                    status=""; cardStatus=""; progress=0;
                    select(id);
                    readProgress();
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
                boolean it=italian();
                new android.app.AlertDialog.Builder(Library.this)
                    .setTitle(it?"Cambiare versione del gioco?":"Switch game build?")
                    .setMessage(it?"Verrà attivata l’altra versione installata. I salvataggi sono condivisi fra le due versioni.":
                        "The other installed build will become active. Both builds share the same saves.")
                    .setNegativeButton(android.R.string.cancel,null)
                    .setPositiveButton(android.R.string.ok,(dialog,which)->{
                        if (busy || picking || id!=selected || !canRestore()) return;
                        if (!GameBinary.arm64(new File(root,slotB()?"a/game.so":"b/game.so"))) {
                            update(it?"Versione di ripristino danneggiata":"The previous build is damaged",0);
                            return;
                        }
                        long previous=prefs.getLong("previousBuild",0);
                        boolean ok=prefs.edit().putBoolean("slotB",!slotB()).putLong("built",previous)
                            .putLong("previousBuild",prefs.getLong("built",0)).commit();
                        if (ok) { LastGameExit.dismiss(Library.this,selected); readProgress(); }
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
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK);
                } catch(ActivityNotFoundException | SecurityException e) {
                    picking=false;
                    update(italian()?"Selettore file non disponibile":"File picker unavailable",0);
                }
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
        @JavascriptInterface public void dismissFailure() {
            runOnUiThread(()->{
                LastGameExit.dismiss(Library.this,selected);
                bootError().delete();
                failure="";
                state();
            });
        }
        @JavascriptInterface public void viewLog(boolean game) {
            runOnUiThread(()->{
                if (busy || picking) return;
                try(RandomAccessFile file=new RandomAccessFile(game?gameLog():new File(root,"setup.log"),"r")) {
                    int size=(int)Math.min(8192,file.length());
                    file.seek(file.length()-size);
                    byte[] data=new byte[size];
                    file.readFully(data);
                    new android.app.AlertDialog.Builder(Library.this)
                        .setTitle(game?(italian()?"Registro partita":"Game log"):(italian()?"Registro installazione":"Installation log"))
                        .setMessage(new String(data,java.nio.charset.StandardCharsets.UTF_8))
                        .setPositiveButton(android.R.string.ok,null).show();
                } catch(IOException e) { update(italian()?"Registro non disponibile":"Log unavailable",0); }
            });
        }
        @JavascriptInterface public void rebuild() { runOnUiThread(() -> build(null)); }
        @JavascriptInterface public void play() {
            runOnUiThread(() -> {
                if (busy || picking || !resumed || !packaged[selected] || !supported(selected) || !ready()) return;
                if (selected<=3) {
                    if (!GameBinary.arm64(new File(root,slotB()?"b/game.so":"a/game.so"))) {
                        failure="load";
                        state();
                        return;
                    }
                    try { cards().recover(); }
                    catch (IOException e) {
                        update(italian()?"Ripristino memory card incompleto":"Memory card recovery incomplete",0);
                        return;
                    }
                }
                LastGameExit.starting(Library.this,selected);
                bootError().delete();
                failure="";
                status="";
                startActivity(new Intent(Library.this, selected==1 ? Game.class : SdlGame.class)
                    .putExtra("fullscreen",selected<=3 && options.fullscreen())
                    .putExtra("italian",italian())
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
        if (request==EXPORT) {
            picking=false;
            String id=exportId;
            exportId=null;
            if (id!=null && result==RESULT_OK && data!=null && data.getData()!=null
                    && "content".equals(data.getData().getScheme())) cardOperation(id,data.getData());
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
        update((italian()?"Preparazione…":"Preparing…"),0);
        worker.execute(() -> {
            File tmp = new File(root,"incoming.iso");
            try {
                Files.createDirectories(root.toPath());
                boolean next = !slotB();
                File target = new File(root, next?"b":"a");
                File disc = activeDisc();
                if (root.getUsableSpace() < required(uri!=null)*GIB) throw new IOException((italian()?"Spazio insufficiente":"Insufficient space"));
                if (uri!=null) {
                    try (InputStream in=getContentResolver().openInputStream(uri);
                         OutputStream out=new FileOutputStream(tmp)) {
                        if (in==null) throw new IOException((italian()?"ISO non leggibile":"Cannot read the ISO"));
                        byte[] block = new byte[1024*1024];
                        long size=0;
                        int n, last=-1;
                        while ((n=in.read(block))!=-1) {
                            size+=n;
                            if (size>5*GIB) throw new IOException((italian()?"Immagine troppo grande":"Disc image too large"));
                            out.write(block,0,n);
                            int pct=(int)(size*15/(5*GIB));
                            if (pct!=last) { update((italian()?"Importazione ISO…":"Importing ISO…"),pct); last=pct; }
                        }
                    }
                }
                update((italian()?"Verifica del disco e degli strumenti…":"Verifying disc and tools…"),16);
                unpack("tools.zip",new File(getFilesDir(),"tools"));
                // Check the ISO and kit before retiring a working rollback slot.
                File staging = new File(root,"staging");
                clearDirectory(staging);
                unpack(pack(selected),staging);
                run(staging,uri==null?disc:tmp,"check");
                if (selected<=3) {
                    update(italian()?"Backup dei salvataggi…":"Backing up saves…",17);
                    cards().save("update",options.keep());
                    cardStatus="";
                }
                if (prefs.contains("previousBuild") && !prefs.edit().remove("previousBuild").commit())
                    throw new IOException((italian()?"Salvataggio non riuscito":"Cannot save installation state"));
                clearDirectory(target);
                Files.move(staging.toPath(),target.toPath());
                File candidate = disc;
                if (uri!=null) {
                    candidate = new File(root,disc.getName().equals("disc.iso") ? "next.iso" : "disc.iso");
                    android.system.Os.rename(tmp.getPath(),candidate.getPath());
                }
                run(target,candidate,uri==null && ready() ? "update" : "build");
                if (!GameBinary.arm64(new File(target,"game.so"))) throw new IOException((italian()?"Build incompleta":"Incomplete build"));
                SharedPreferences.Editor activate=prefs.edit().putBoolean("slotB",next)
                    .putString("disc",candidate.getName()).putLong("built",BuildConfig.KIT_REVISIONS[selected]);
                // Only same-disc updates leave a playable previous version.
                if (uri==null && ready()) activate.putLong("previousBuild",prefs.getLong("built",0));
                activate.putLong("lastDuration",(android.os.SystemClock.elapsedRealtime()-started)/1000)
                    .remove("running");
                if (!activate.commit()) throw new IOException((italian()?"Salvataggio non riuscito":"Cannot save installation state"));
                if (uri!=null) disc.delete();
                update((italian()?"Installazione completata":"Installation complete"),100);
            } catch (Exception e) {
                Log.e("RacInstall","Setup failed",e);
                update((italian()?"Installazione interrotta · ":"Setup stopped · ")+e.getMessage(),0);
            } finally {
                prefs.edit().remove("running").apply();
                tmp.delete();
                runOnUiThread(() -> {
                    busy=false;
                    if (progress==100) LastGameExit.dismiss(Library.this,selected);
                    readProgress();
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
                if (!file.getCanonicalPath().startsWith(dest.getCanonicalPath()+"/")) throw new IOException((italian()?"Percorso non valido":"Invalid path"));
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
                    update(italian()?parts[2]:SetupMessages.english(parts[2]),Integer.parseInt(parts[1]));
                }
                if (!line.trim().isEmpty()) last=line;
                Log.i("RacInstall",line);
            }
        }
        int exit=child.waitFor();
        if (exit!=0 && !italian()) last=SetupMessages.english(last);
        if (exit!=0) throw new IOException("("+exit+") "+last.substring(0,Math.min(190,last.length())));
    }
    private void pad(String key) { web.evaluateJavascript("window.pad?.('"+key+"')",null); }
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        String key=switch(e.getKeyCode()) {
            case KeyEvent.KEYCODE_BUTTON_L1 -> "prev";
            case KeyEvent.KEYCODE_BUTTON_R1 -> "next";
            case KeyEvent.KEYCODE_BUTTON_X -> "setup";
            case KeyEvent.KEYCODE_BUTTON_Y -> "options";
            case KeyEvent.KEYCODE_DPAD_LEFT -> "left";
            case KeyEvent.KEYCODE_DPAD_RIGHT -> "right";
            case KeyEvent.KEYCODE_DPAD_UP -> "up";
            case KeyEvent.KEYCODE_DPAD_DOWN -> "down";
            case KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER -> "ok";
            case KeyEvent.KEYCODE_BUTTON_A -> options.swap()?"back":"ok";
            case KeyEvent.KEYCODE_BUTTON_B -> options.swap()?"ok":"back";
            case KeyEvent.KEYCODE_BACK -> "back";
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
