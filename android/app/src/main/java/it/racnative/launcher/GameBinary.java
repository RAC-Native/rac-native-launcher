package it.racnative.launcher;

import java.io.*;

/** Catch truncated files and wrong link targets before activating a slot.
 * Android's dynamic loader still validates the full shared library. */
final class GameBinary {
    static boolean arm64(File file) {
        if (!file.isFile()) return false;
        try (RandomAccessFile in=new RandomAccessFile(file,"r")) {
            if (in.length()<64 || in.readInt()!=0x7f454c46 || in.read()!=2 || in.read()!=1) return false;
            in.seek(16);
            return in.readInt()==0x0300b700; // little-endian ET_DYN, EM_AARCH64
        } catch(IOException e) { return false; }
    }
}
