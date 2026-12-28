package it.racnative.launcher;
import java.nio.file.*;
import java.util.*;
import java.io.*;

public class TestCardBackups {
    public static void main(String[] args) throws Exception {
        Path tmp=Files.createTempDirectory("cards");
        try {
            CardBackups cards=new CardBackups(tmp.resolve("unused/..").toFile(),1);
            assert cards.save("manual",3)==null;
            assert cards.list().isEmpty();
            Path save=cards.card.resolve("slot/save.bin");
            Files.createDirectories(save.getParent());
            Files.write(save,new byte[]{1,2,3});
            String first=cards.save("manual",3);
            Files.write(save,new byte[]{4});
            cards.restore(first,3);
            assert Arrays.equals(Files.readAllBytes(save),new byte[]{1,2,3});
            assert cards.list().size()==2;
            Files.move(cards.card,cards.prior);
            cards.recover();
            assert Files.exists(save);
            Files.write(cards.verified(first),new byte[]{0});
            try { cards.restore(first,3); throw new AssertionError(); } catch(IOException expected) {}
            assert Files.readAllBytes(save).length==3;
            try { cards.restore("../bad",3); throw new AssertionError(); } catch(IOException expected) {}
            for(int i=0;i<5;i++) cards.save("update",3);
            assert cards.list().size()==3;
            Files.createSymbolicLink(cards.card.resolve("link"),tmp);
            try { cards.save("update",3); throw new AssertionError(); } catch(IOException expected) {}
            assert cards.list().size()==3;
            assert new CardBackups(tmp.toFile(),2).card.endsWith("userdata/rac2-native/memcard");
            assert new CardBackups(tmp.toFile(),3).card.endsWith("userdata/rac3-native/memcard");
        } finally {
            try(var tree=Files.walk(tmp)) {
                for(Path p:tree.sorted(Comparator.reverseOrder()).toArray(Path[]::new)) Files.delete(p);
            }
        }
    }
}
