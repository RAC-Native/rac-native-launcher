package it.racnative.launcher;

import java.io.*;
import java.nio.file.*;

public final class TestGameBinary {
    public static void main(String[] args) throws Exception {
        Path tmp=Files.createTempFile("test-game",".so");
        try {
            for(String file:args) assert GameBinary.arm64(new File(file));
            assert !GameBinary.arm64(tmp.toFile());
            byte[] lib={0x7f,69,76,70,2,1,1,0,0,0,0,0,0,0,0,0,3,0,(byte)183,0};
            Files.write(tmp,lib);
            assert !GameBinary.arm64(tmp.toFile());
            lib=java.util.Arrays.copyOf(lib,64);
            Files.write(tmp,lib);
            assert GameBinary.arm64(tmp.toFile());
            for(int offset:new int[]{0,4,5,16,18}) {
                byte[] bad=lib.clone();
                bad[offset]=0;
                Files.write(tmp,bad);
                assert !GameBinary.arm64(tmp.toFile());
            }
        } finally { Files.delete(tmp); }
    }
}
