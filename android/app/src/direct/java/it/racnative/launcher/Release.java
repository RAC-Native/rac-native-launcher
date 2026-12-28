package it.racnative.launcher;

import java.util.regex.*;

final class Release {
    private static final Pattern NAME=Pattern.compile("rac-native-android-arm64-([1-9][0-9]{0,8})\\.apk");
    final int version;
    final String name, tag, digest;
    final long size;
    private Release(int version,String name,String tag,String digest,long size) {
        this.version=version; this.name=name; this.tag=tag; this.digest=digest; this.size=size;
    }
    static Release parse(String name,String tag,String digest,long size) {
        Matcher m=NAME.matcher(name);
        if (!m.matches() || !tag.matches("[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,127}") ||
                !digest.matches("sha256:[0-9a-f]{64}") || size<=0 || size>512L*1024*1024) return null;
        return new Release(Integer.parseInt(m.group(1)),name,tag,digest.substring(7),size);
    }
    static boolean due(long now,long last) { return last==0 || now<last || now-last>=86400000L; }
}
