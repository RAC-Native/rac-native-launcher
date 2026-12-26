package it.racnative.launcher;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import static java.nio.charset.StandardCharsets.UTF_8;
import javax.net.ssl.HttpsURLConnection;

// Called on rac::net's own worker. The first two bytes are the HTTP status.
final class Directory {
    static byte[] request(byte[] method, byte[] url, byte[] token, byte[] body,
                          int connectMs, int totalMs) throws IOException {
        HttpsURLConnection http=(HttpsURLConnection)new URL(new String(url, UTF_8)).openConnection();
        long deadline=android.os.SystemClock.elapsedRealtime()+totalMs;
        try {
            http.setInstanceFollowRedirects(false);
            http.setUseCaches(false);
            http.setConnectTimeout(connectMs);
            http.setReadTimeout(totalMs);
            http.setRequestMethod(new String(method, UTF_8));
            http.setRequestProperty("User-Agent","rac-engine");
            http.setRequestProperty("Content-Type","application/json");
            if (token.length>0) http.setRequestProperty("Authorization","Bearer "+new String(token, UTF_8));
            if (body.length>0) {
                http.setDoOutput(true);
                http.setFixedLengthStreamingMode(body.length);
                try (OutputStream out=http.getOutputStream()) { out.write(body); }
            }
            int code=http.getResponseCode();
            if (code<100 || code>599) throw new IOException("Invalid status");
            ByteArrayOutputStream response=new ByteArrayOutputStream();
            response.write(code>>8);
            response.write(code);
            try (InputStream in=code>=400?http.getErrorStream():http.getInputStream()) {
                byte[] block=new byte[16384];
                for(int n;in!=null && (n=in.read(block))!=-1;) {
                    if (response.size()+n>4194306 || android.os.SystemClock.elapsedRealtime()>deadline)
                        throw new IOException("Response limit exceeded");
                    response.write(block,0,n);
                }
            }
            return response.toByteArray();
        } finally { http.disconnect(); }
    }
}
