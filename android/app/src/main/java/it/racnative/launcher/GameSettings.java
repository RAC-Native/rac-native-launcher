package it.racnative.launcher;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import org.json.*;

/** One game's private text files. Preserve comments, order and unknown options. */
final class GameSettings {
    private final Path folder;
    private final JSONArray settings;
    private final JSONObject files;
    private final String sep;
    GameSettings(File root,int chapter,InputStream catalog) throws IOException,JSONException {
        if(chapter<1 || chapter>3) throw new IOException("Unknown chapter");
        Path user=root.toPath().resolve("userdata");
        folder=chapter==2?user:user.resolve("rac"+chapter+"-native");
        sep=chapter==2?"=":" ";
        ByteArrayOutputStream data=new ByteArrayOutputStream();
        byte[] buffer=new byte[4096];
        for(int n;(n=catalog.read(buffer))!=-1;) data.write(buffer,0,n);
        JSONObject schema=new JSONObject(data.toString("UTF-8"));
        settings=schema.getJSONArray("settings");
        files=schema.getJSONObject("files");
    }
    private Path path(String file) throws IOException {
        if (sep.equals("=")?!file.equals("settings.ini"):
            !Arrays.asList("graphics_options.txt","advanced_options.txt","console.txt").contains(file))
            throw new IOException("Unknown settings file");
        return folder.resolve(file);
    }
    private List<String> lines(String file) throws IOException {
        Path path=path(file);
        if (!Files.exists(path,LinkOption.NOFOLLOW_LINKS)) return new ArrayList<>();
        if (!Files.isRegularFile(path,LinkOption.NOFOLLOW_LINKS) || Files.size(path)>1048576)
            throw new IOException("Invalid settings file");
        return Files.readAllLines(path,StandardCharsets.UTF_8);
    }
    private String key(String line) {
        int i=line.indexOf(sep);
        return i>0?line.substring(0,i).trim():"";
    }
    JSONObject read() throws IOException,JSONException {
        Map<String,Map<String,String>> cache=new HashMap<>();
        JSONObject result=new JSONObject();
        for(int i=0;i<settings.length();i++) {
            JSONObject d=settings.getJSONObject(i);
            String name=d.getString("file"), k=d.getString("key");
            if (!cache.containsKey(name)) {
                Map<String,String> values=new HashMap<>();
                for (String line:lines(name)) if (!key(line).isEmpty())
                    values.put(key(line),line.substring(line.indexOf(sep)+1).trim());
                cache.put(name,values);
            }
            Map<String,String> values=cache.get(name);
            if(values.containsKey(k)) result.put(k,values.get(k));
            else if (!values.isEmpty() && d.has("missing")) result.put(k,d.getJSONArray("stored").getString(d.getInt("missing")));
        }
        return result;
    }
    void write(String key,int index) throws IOException,JSONException {
        JSONObject option=null;
        for(int i=0;i<settings.length();i++) {
            JSONObject d=settings.getJSONObject(i);
            if (d.getString("key").equals(key)) option=d;
        }
        if(option==null || index<0 || index>=option.getJSONArray("stored").length())
            throw new IOException("Invalid setting");
        String name=option.getString("file");
        List<String> lines=lines(name);
        Map<String,String> changes=new LinkedHashMap<>();
        JSONObject def=files.optJSONObject(name);
        JSONObject fresh=def==null?null:def.optJSONObject("fresh");
        if(fresh!=null && lines.stream().noneMatch(l->!key(l).isEmpty()))
            for(Iterator<String> it=fresh.keys();it.hasNext();) {
                String k=it.next();
                changes.put(k,fresh.getString(k));
            }
        changes.put(key,option.getJSONArray("stored").getString(index));
        Set<String> seen=new HashSet<>();
        for(int i=0;i<lines.size();i++) {
            String k=key(lines.get(i));
            if(changes.containsKey(k)) {
                lines.set(i,k+sep+changes.get(k));
                seen.add(k);
            }
        }
        for(String k:changes.keySet()) if(!seen.contains(k)) lines.add(k+sep+changes.get(k));
        Files.createDirectories(folder);
        Path tmp=Files.createTempFile(folder,"preferences-",".tmp");
        try {
            Files.write(tmp,lines,StandardCharsets.UTF_8);
            Files.move(tmp,path(name),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        } finally { Files.deleteIfExists(tmp); }
    }
}
