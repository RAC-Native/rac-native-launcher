package it.racnative.launcher;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import java.util.Locale;

public final class PadEditor extends Activity {
    private final boolean it="it".equals(Locale.getDefault().getLanguage());
    private PadLayout layout;
    private TouchPad preview;
    private LinearLayout panel;
    private int dp(int n) { return Math.round(n*getResources().getDisplayMetrics().density); }

    private TextView label(String words, int size, int tint) {
        TextView v=new TextView(this);
        v.setText(words);
        v.setTextColor(tint);
        v.setTextSize(size);
        v.setGravity(Gravity.CENTER);
        v.setPadding(0,dp(3),0,dp(3));
        panel.addView(v);
        return v;
    }
    private SeekBar slider(boolean size) {
        String name=size?(it?"Dimensione":"Size"):(it?"Opacità":"Opacity");
        TextView value=label("",14,0xffd5e5fd);
        SeekBar bar=new SeekBar(this);
        bar.setContentDescription(name);
        bar.setMin(size?70:20);
        bar.setMax(size?110:100);
        bar.setProgress(size?layout.size:layout.opacity);
        value.setText(name+"   "+bar.getProgress()+"%");
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s,int v,boolean user) {
                if (size) layout.size=v;
                else layout.opacity=v;
                value.setText(name+"   "+v+"%");
                preview.refresh();
            }
            @Override public void onStartTrackingTouch(SeekBar b) {}
            @Override public void onStopTrackingTouch(SeekBar b) {}
        });
        panel.addView(bar,new LinearLayout.LayoutParams(-1,dp(40)));
        return bar;
    }
    private Button action(LinearLayout row,String text,View.OnClickListener onClick) {
        Button b=new Button(this);
        b.setAllCaps(false);
        b.setText(text);
        b.setTextSize(14);
        b.setOnClickListener(onClick);
        row.addView(b,new LinearLayout.LayoutParams(0,-2,1));
        return b;
    }
    @Override public void onSaveInstanceState(Bundle state) {
        state.putString("padLayout",layout.encode());
        super.onSaveInstanceState(state);
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        layout=PadLayout.read(saved==null?getIntent().getStringExtra("padLayout"):saved.getString("padLayout"));
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(0xff081123);
        preview=new TouchPad(this,layout,true);
        root.addView(preview);
        ScrollView scroll=new ScrollView(this);
        panel=new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(14),dp(10),dp(14),dp(10));
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(0xff132139);
        bg.setCornerRadius(dp(18));
        bg.setStroke(dp(1),0xff38506c);
        scroll.setBackground(bg);
        scroll.addView(panel);
        int width=Math.min(dp(370),getResources().getDisplayMetrics().widthPixels*43/100);
        FrameLayout.LayoutParams bounds=new FrameLayout.LayoutParams(width,-2,Gravity.CENTER);
        bounds.setMargins(0,dp(10),0,getResources().getDisplayMetrics().heightPixels/7);
        root.addView(scroll,bounds);
        label(it?"Comandi touch":"Touch controls",21,0xffffc476).setTypeface(Typeface.DEFAULT_BOLD);
        label(it?"Trascina i comandi e salva per questo gioco.":"Drag the controls and save for this game.",14,0xffb7c8dd);
        SeekBar size=slider(true),opacity=slider(false);
        LinearLayout row=new LinearLayout(this);
        panel.addView(row);
        action(row,it?"Ripristina":"Reset",v->{
            layout.reset();
            size.setProgress(layout.size);
            opacity.setProgress(layout.opacity);
            preview.refresh();
        });
        action(row,it?"Salva":"Save",v->{
            setResult(RESULT_OK,new Intent().putExtra("padLayout",layout.encode())
                .putExtra("chapter",getIntent().getIntExtra("chapter",0)));
            finish();
        }).setTextColor(0xffffc476);
        label(it?"Indietro per annullare":"Back to cancel",12,0xffa4bad2);
        setContentView(root);
    }
}
