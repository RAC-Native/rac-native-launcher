package it.racnative.launcher;

import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.zip.*;

import static java.nio.file.LinkOption.NOFOLLOW_LINKS;
import static java.nio.file.StandardCopyOption.ATOMIC_MOVE;

/** Private, per-game memory cards. Never copy account details or GPU caches. */
final class CardBackups {
    final Path card, folder, staging, prior;
    private static final String PATTERN="[0-9]{13}-(manual|update|restore)-[0-9a-f-]{36}";
    CardBackups(File root,int chapter) {
        if(chapter<1 || chapter>3) throw new IllegalArgumentException();
        card=root.toPath().toAbsolutePath().normalize().resolve("userdata").resolve(chapter==1?"memcards":"rac"+chapter+"-native/memcard");
        folder=root.toPath().toAbsolutePath().normalize().resolve("card-backups");
        staging=folder.resolve("candidate");
        prior=folder.resolve("previous");
    }
    private static void remove(Path path) throws IOException {
        if (!Files.exists(path,NOFOLLOW_LINKS)) return;
        try (var tree=Files.walk(path)) {
            for (Path entry:tree.sorted(Comparator.reverseOrder()).toArray(Path[]::new)) Files.delete(entry);
        }
    }
    // A kill between the two renames must not let a game create a new blank card.
    void recover() throws IOException {
        if (Files.exists(prior,NOFOLLOW_LINKS)) {
            if (!Files.exists(card,NOFOLLOW_LINKS)) Files.move(prior,card,ATOMIC_MOVE);
            else remove(prior);
        }
        remove(staging);
        remove(folder.resolve("writing"));
    }
    List<String> list() {
        File[] entries=folder.toFile().listFiles();
        List<String> names=new ArrayList<>();
        if (entries!=null) for (File file:entries)
            if (file.getName().matches(PATTERN) && Files.isRegularFile(file.toPath().resolve("card.zip"),NOFOLLOW_LINKS))
                names.add(file.getName());
        Collections.sort(names,Comparator.reverseOrder());
        return names;
    }
    private static String hash(Path path) throws IOException {
        try {
            MessageDigest md=MessageDigest.getInstance("SHA-256");
            try (InputStream in=Files.newInputStream(path)) {
                byte[] buf=new byte[65536];
                for(int n;(n=in.read(buf))!=-1;) md.update(buf,0,n);
            }
            return Base64.getEncoder().encodeToString(md.digest());
        } catch(NoSuchAlgorithmException e) { throw new IOException(e); }
    }
    Path verified(String id) throws IOException {
        if (id==null || !id.matches(PATTERN)) throw new IOException("Invalid backup");
        Path dir=folder.resolve(id), zip=dir.resolve("card.zip");
        if (!Files.isDirectory(dir,NOFOLLOW_LINKS) || !Files.isRegularFile(zip,NOFOLLOW_LINKS)
                || !hash(zip).equals(new String(Files.readAllBytes(dir.resolve("sha256")),java.nio.charset.StandardCharsets.US_ASCII)))
            throw new IOException("Backup damaged");
        return zip;
    }
    private void prune(int keep) throws IOException {
        List<String> names=list();
        for(int i=Math.max(3,keep);i<names.size();i++) remove(folder.resolve(names.get(i)));
    }
    String save(String reason,int keep) throws IOException {
        recover();
        if (!Files.exists(card,NOFOLLOW_LINKS)) return null;
        if (!Files.isDirectory(card,NOFOLLOW_LINKS)) throw new IOException("Invalid memory card");
        Path writing=folder.resolve("writing");
        Files.createDirectories(writing);
        Path zip=writing.resolve("card.zip");
        int count=0;
        try (var tree=Files.walk(card);
             ZipOutputStream out=new ZipOutputStream(new BufferedOutputStream(Files.newOutputStream(zip)))) {
            Iterator<Path> it=tree.iterator();
            while(it.hasNext()) {
                Path file=it.next();
                if (Files.isDirectory(file,NOFOLLOW_LINKS)) continue;
                if (!Files.isRegularFile(file,NOFOLLOW_LINKS)) throw new IOException("Unexpected card entry");
                ZipEntry entry=new ZipEntry(card.relativize(file).toString());
                entry.setTime(Files.getLastModifiedTime(file).toMillis());
                out.putNextEntry(entry);
                Files.copy(file,out);
                out.closeEntry();
                count++;
            }
        }
        if (count==0) { remove(writing); return null; }
        Files.write(writing.resolve("sha256"),hash(zip).getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        String id=System.currentTimeMillis()+"-"+reason+"-"+UUID.randomUUID();
        if (!id.matches(PATTERN)) throw new IOException("Invalid snapshot ID");
        Files.move(writing,folder.resolve(id),ATOMIC_MOVE);
        if (!reason.equals("restore")) prune(keep);
        return id;
    }
    void restore(String id,int keep) throws IOException {
        Path zip=verified(id);
        save("restore",keep);
        Files.createDirectories(staging);
        int files=0;
        try (ZipInputStream in=new ZipInputStream(new BufferedInputStream(Files.newInputStream(zip)))) {
            ZipEntry entry;
            while((entry=in.getNextEntry())!=null) {
                Path target=staging.resolve(entry.getName()).normalize();
                if (!target.startsWith(staging) || target.equals(staging) || entry.isDirectory()) throw new IOException("Invalid entry");
                Files.createDirectories(target.getParent());
                Files.copy(in,target);
                if (entry.getTime()>0) Files.setLastModifiedTime(target,java.nio.file.attribute.FileTime.fromMillis(entry.getTime()));
                files++;
            }
        }
        if (files==0) throw new IOException("Empty backup");
        Files.createDirectories(card.getParent());
        if (Files.exists(card,NOFOLLOW_LINKS)) Files.move(card,prior,ATOMIC_MOVE);
        try { Files.move(staging,card,ATOMIC_MOVE); }
        catch (IOException e) { recover(); throw e; }
        remove(prior);
        prune(keep);
    }
}
