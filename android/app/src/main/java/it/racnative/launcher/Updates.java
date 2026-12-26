package it.racnative.launcher;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;

// Explicit checks only. The system browser handles downloads and Android
// verifies APK signatures. No code from a branch or API response is loaded.
final class Updates {
    private static final String REPO = "RAC-Native/rac-native-launcher";
    static final String RELEASES = "https://github.com/"+REPO+"/releases";
    private static final Pattern NAME = Pattern.compile("rac-native-android-arm64-([1-9][0-9]{0,8})\\.apk");

    static int latest() throws IOException, JSONException {
        HttpsURLConnection http=(HttpsURLConnection)new URL(
            "https://api.github.com/repos/"+REPO+"/releases?per_page=10").openConnection();
        try {
            http.setConnectTimeout(5000);
            http.setReadTimeout(10000);
            http.setInstanceFollowRedirects(false);
            http.setRequestProperty("User-Agent","RAC-Native-Android");
            if (http.getResponseCode()!=200) throw new IOException("GitHub HTTP "+http.getResponseCode());
            try (InputStream in=http.getInputStream()) {
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                byte[] block=new byte[16384];
                for (int n;(n=in.read(block))!=-1;) {
                    if (bytes.size()+n>2097152) throw new IOException("Response too large");
                    bytes.write(block,0,n);
                }
                JSONArray releases = new JSONArray(bytes.toString(StandardCharsets.UTF_8.name()));
                int newest=0;
                for (int i=0;i<releases.length();i++) {
                    if (releases.getJSONObject(i).optBoolean("draft")) continue;
                    JSONArray assets=releases.getJSONObject(i).getJSONArray("assets");
                    for (int k=0;k<assets.length();k++) {
                        Matcher name=NAME.matcher(assets.getJSONObject(k).getString("name"));
                        if (name.matches()) newest=Math.max(newest,Integer.parseInt(name.group(1)));
                    }
                }
                return newest;
            }
        } finally { http.disconnect(); }
    }
}
