package it.racnative.launcher;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

// Only the verified private APK is ever made available to the system installer.
public final class UpdateFile extends ContentProvider {
    static File file(Context c) { return new File(c.getCacheDir(),"update.apk"); }
    static Uri uri(Context c) { return Uri.parse("content://"+c.getPackageName()+".updates/update.apk"); }
    public boolean onCreate() { return true; }
    public String getType(Uri uri) { return "application/vnd.android.package-archive"; }
    public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        if (!uri(getContext()).equals(uri) || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    public Cursor query(Uri uri,String[] fields,String filter,String[] args,String order) {
        if (!uri(getContext()).equals(uri)) return null;
        if (fields==null) fields=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor cursor=new MatrixCursor(fields);
        MatrixCursor.RowBuilder row=cursor.newRow();
        for(String field:fields) {
            if (OpenableColumns.SIZE.equals(field)) row.add(file(getContext()).length());
            else row.add(OpenableColumns.DISPLAY_NAME.equals(field)?"update.apk":null);
        }
        return cursor;
    }
    public Uri insert(Uri uri,ContentValues v) { throw new UnsupportedOperationException(); }
    public int update(Uri uri,ContentValues v,String f,String[] a) { throw new UnsupportedOperationException(); }
    public int delete(Uri uri,String f,String[] a) { throw new UnsupportedOperationException(); }
}
