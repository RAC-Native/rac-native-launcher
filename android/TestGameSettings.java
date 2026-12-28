package it.racnative.launcher;

import java.io.*;
import java.nio.file.*;
import java.util.*;

/** Run on Android with the three Vite-generated catalogs in args[0]. */
public class TestGameSettings {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    public static void main(String[] args) throws Exception {
        Path tmp=Files.createTempDirectory("game-settings");
        try {
            for(int game=1;game<=3;game++) {
                Path root=tmp.resolve("game"+game);
                GameSettings options;
                try(InputStream in=new FileInputStream(new File(args[0],"options"+game+".json"))) {
                    options=new GameSettings(root.toFile(),game,in);
                }
                check(options.read().length()==0);
                String sep=game==2?"=":" ";
                Path path=root.resolve("userdata").resolve(game==2?"settings.ini":"rac"+game+"-native/graphics_options.txt");
                options.write("vsync",0);
                check(options.read().getString("vsync").equals("0"));
                if (game==1) check(options.read().getString("ratchet_fur").equals("1"));
                String other="keep"+sep+"a custom value";
                Files.write(path,Arrays.asList("# comment",other,"vsync"+sep+"0","vsync"+sep+"0"));
                options.write("vsync",1);
                check(Files.readAllLines(path).equals(Arrays.asList("# comment",other,"vsync"+sep+"1","vsync"+sep+"1")));
                options.write("render_scale",game==3?3:2);
                check(options.read().getString("render_scale").equals("100"));
                byte[] before=Files.readAllBytes(path);
                for(String key:Arrays.asList("renderer","window","../../other","bad\nline")) {
                    try { options.write(key,0); throw new AssertionError(); } catch(IOException expected) {}
                }
                try { options.write("vsync",2); throw new AssertionError(); } catch(IOException expected) {}
                check(Arrays.equals(before,Files.readAllBytes(path)));
                System.out.println("RAC"+game+" OK");
            }
        } finally {
            try(var tree=Files.walk(tmp)) {
                for(Path p:tree.sorted(Comparator.reverseOrder()).toArray(Path[]::new)) Files.delete(p);
            }
        }
    }
}
