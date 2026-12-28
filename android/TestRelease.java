package it.racnative.launcher;
public class TestRelease {
    public static void main(String[] args) {
        String digest="sha256:"+"f".repeat(64);
        String apk="rac-native-android-arm64-123.apk";
        assert Release.parse(apk,"v0.2.0-beta.3",digest,100).version==123;
        for (String invalid:new String[]{"../"+apk,"bad.apk",apk+".exe",apk.replace("123","01"),apk.replace("123","9999999999")})
            assert Release.parse(invalid,"v1",digest,1)==null;
        assert Release.parse(apk,"../../v1",digest,100)==null;
        assert Release.parse(apk,"v1","",100)==null;
        assert Release.parse(apk,"v1",digest,0)==null;
        assert Release.parse(apk,"v1",digest,Long.MAX_VALUE)==null;
        assert Release.due(123,0) && Release.due(123,124);
        assert !Release.due(124,123) && Release.due(86400123,123);
    }
}
