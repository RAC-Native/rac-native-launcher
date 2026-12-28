package it.racnative.launcher;

import android.content.*;
import android.content.pm.*;
import android.net.*;
import android.provider.Settings;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.util.Arrays;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class Updates {
    private static final String REPO="RAC-Native/rac-native-launcher";
    private static final String BASE="https://github.com/"+REPO+"/releases/download/";
    private static final ExecutorService worker=Executors.newSingleThreadExecutor();
    private static boolean checking, installing;
    private static String message="";
    private static Release offer;
    private static int percent;
    private static boolean downloaded;
    private static final boolean it="it".equals(java.util.Locale.getDefault().getLanguage());
    private static String t(String a,String b) { return it?a:b; }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("updates",0); }

    static void state(Context c,JSONObject data) throws JSONException {
        data.put("playStore",false).put("updateMode",prefs(c).getInt("mode",0))
            .put("checking",checking).put("updateMessage",message).put("download",percent)
            .put("available",offer==null?0:offer.version).put("downloaded",downloaded && UpdateFile.file(c).isFile());
    }

    private static HttpsURLConnection connect(URL url) throws IOException {
        HttpsURLConnection h=(HttpsURLConnection)url.openConnection();
        h.setConnectTimeout(7000);
        h.setReadTimeout(20000);
        h.setInstanceFollowRedirects(false);
        h.setRequestProperty("User-Agent","RAC-Native-Android");
        return h;
    }

    static Release latest() throws Exception {
        HttpsURLConnection http=connect(new URL("https://api.github.com/repos/"+REPO+"/releases?per_page=30"));
        try {
            if (http.getResponseCode()!=200) throw new IOException("HTTP "+http.getResponseCode());
            try (InputStream in=http.getInputStream()) {
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                byte[] block=new byte[16384];
                for (int n;(n=in.read(block))!=-1;) {
                    if (bytes.size()+n>4194304) throw new IOException();
                    bytes.write(block,0,n);
                }
                JSONArray releases = new JSONArray(bytes.toString(StandardCharsets.UTF_8.name()));
                Release best=null;
                for (int i=0;i<releases.length();i++) {
                    JSONObject r=releases.getJSONObject(i);
                    if (r.optBoolean("draft") || (r.optBoolean("prerelease") && !BuildConfig.DEBUG)) continue;
                    JSONArray assets=r.getJSONArray("assets");
                    for (int k=0;k<assets.length();k++) {
                        JSONObject a=assets.getJSONObject(k);
                        Release next=Release.parse(a.optString("name"),r.optString("tag_name"),a.optString("digest"),a.optLong("size"));
                        if (next!=null && (best==null || next.version>best.version)) best=next;
                    }
                }
                return best;
            }
        } finally { http.disconnect(); }
    }

    private static void verify(Context c,File f,Release r) throws Exception {
        if (f.length()!=r.size) throw new IOException();
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        try (InputStream in=new FileInputStream(f)) {
            byte[] buf=new byte[131072];
            for(int n;(n=in.read(buf))!=-1;) sha.update(buf,0,n);
        }
        StringBuilder hex=new StringBuilder();
        for(byte b:sha.digest()) hex.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        if (!r.digest.equals(hex.toString())) throw new SecurityException();
        PackageManager pm=c.getPackageManager();
        PackageInfo apk=pm.getPackageArchiveInfo(f.getPath(),PackageManager.GET_SIGNING_CERTIFICATES);
        PackageInfo me=pm.getPackageInfo(c.getPackageName(),PackageManager.GET_SIGNING_CERTIFICATES);
        if (apk==null || !me.packageName.equals(apk.packageName) || apk.getLongVersionCode()!=r.version ||
            r.version<=me.getLongVersionCode() || apk.signingInfo==null || me.signingInfo==null ||
            !Arrays.equals(me.signingInfo.getApkContentsSigners(),apk.signingInfo.getApkContentsSigners()))
            throw new SecurityException();
    }

    private static boolean unmetered(Context c) {
        ConnectivityManager cm=c.getSystemService(ConnectivityManager.class);
        return cm.getActiveNetwork()!=null && !cm.isActiveNetworkMetered();
    }
    private static void download(Context c,Release r,boolean automatic) throws Exception {
        File tmp=new File(c.getCacheDir(),"candidate.apk");
        URL url=new URL(BASE+r.tag+"/"+r.name);
        try {
            if (tmp.getParentFile().getUsableSpace()<r.size*2) throw new IOException();
            for(int attempt=0;attempt<4;attempt++) {
                HttpsURLConnection h=connect(url);
                try {
                    int code=h.getResponseCode();
                    if (code==302 || code==307 || code==301) {
                        url=new URL(url,h.getHeaderField("Location"));
                        if (!url.getProtocol().equals("https") || !url.getHost().equals("release-assets.githubusercontent.com") ||
                            url.getUserInfo()!=null || url.getPort()!=-1) throw new SecurityException();
                        continue;
                    }
                    if (code!=200) throw new IOException();
                    try (InputStream in=h.getInputStream(); OutputStream out=new FileOutputStream(tmp)) {
                        byte[] buf=new byte[131072];
                        long size=0;
                        int last=-1;
                        for(int n;(n=in.read(buf))!=-1;) {
                            if ((size+=n)>r.size) throw new IOException();
                            out.write(buf,0,n);
                            int value=(int)(size*100/r.size);
                            if (value!=last) {
                                if (automatic && (!unmetered(c) || prefs(c).getInt("mode",0)!=2)) throw new IOException();
                                last=value;
                                Library.postUpdate(()->percent=value);
                            }
                        }
                    }
                    verify(c,tmp,r);
                    Files.move(tmp.toPath(),UpdateFile.file(c).toPath(),StandardCopyOption.ATOMIC_MOVE);
                    return;
                } finally { h.disconnect(); }
            }
            throw new IOException();
        } finally { tmp.delete(); }
    }

    static void startup(Library activity) {
        Context c=activity.getApplicationContext();
        SharedPreferences p=prefs(c);
        if (checking) return;
        Release saved=Release.parse(p.getString("name",""),p.getString("tag",""),p.getString("digest",""),p.getLong("size",0));
        if (saved!=null && saved.version>BuildConfig.VERSION_CODE) {
            offer=saved;
            downloaded=UpdateFile.file(c).length()==saved.size && saved.digest.equals(p.getString("verified",""));
        } else if (saved!=null) {
            UpdateFile.file(c).delete();
            p.edit().remove("name").remove("verified").apply();
        }
        if (p.getInt("mode",0)!=0 && Release.due(System.currentTimeMillis(),p.getLong("last",0))) start(c,true,false);
    }

    static void action(Library a,String key) {
        if (key.equals("mode")) {
            SharedPreferences p=prefs(a);
            int mode=(p.getInt("mode",0)+1)%3;
            p.edit().putInt("mode",mode).apply();
            if (mode!=0 && !checking) start(a.getApplicationContext(),true,false);
            return;
        }
        if (checking) return;
        if (key.equals("check")) start(a.getApplicationContext(),false,false);
        if (!key.equals("get") || offer==null) return;
        if (!downloaded || !UpdateFile.file(a).isFile()) {
            start(a.getApplicationContext(),false,true);
            return;
        }
        if (!a.getPackageManager().canRequestPackageInstalls()) {
            try { a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+a.getPackageName()))); }
            catch(ActivityNotFoundException e) { message=t("Permesso non disponibile","Permission unavailable"); return; }
            message=t("Dopo il consenso, premi di nuovo Installa.","After granting permission, press Install again.");
            return;
        }
        installing=true;
        start(a.getApplicationContext(),false,true);
    }
    private static void start(Context c,boolean automatic,boolean fetch) {
        checking=true;
        percent=0;
        message=fetch?t("Verifica APK…","Checking APK…"):t("Ricerca aggiornamenti…","Checking for updates…");
        Release selected=offer;
        boolean install=installing;
        worker.execute(()->{
            try {
                Release r=fetch?selected:latest();
                SharedPreferences p=prefs(c);
                if (!fetch) p.edit().putLong("last",System.currentTimeMillis()).apply();
                if (r==null || r.version<=BuildConfig.VERSION_CODE) {
                    Library.postUpdate(()->message=t("Nessuna nuova versione compatibile","No newer compatible release"));
                    return;
                }
                p.edit().putString("name",r.name).putString("tag",r.tag).putString("digest","sha256:"+r.digest).putLong("size",r.size).apply();
                File file=UpdateFile.file(c);
                boolean cached=r.digest.equals(p.getString("verified","")) && file.length()==r.size;
                Library.postUpdate(()->{ offer=r; downloaded=cached; message=""; });
                if (install) {
                    try { verify(c,file,r); }
                    catch(Exception failure) {
                        file.delete();
                        p.edit().remove("verified").apply();
                        Library.postUpdate(()->downloaded=false);
                        throw failure;
                    }
                    Library.openInstaller(new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateFile.uri(c),
                        "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                } else if (!cached && (fetch || (automatic && p.getInt("mode",0)==2 && unmetered(c)))) {
                    Library.postUpdate(()->message=t("Download APK…","Downloading APK…"));
                    download(c,r,automatic);
                    p.edit().putString("verified",r.digest).apply();
                    Library.postUpdate(()->{ downloaded=true; message=""; });
                }
            } catch(Exception e) {
                Library.postUpdate(()->message=t("Aggiornamento non riuscito. Riprova.","Update failed. Try again."));
            } finally { Library.postUpdate(()->{ checking=false; installing=false; percent=0; }); }
        });
    }
}
