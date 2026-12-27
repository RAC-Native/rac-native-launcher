package it.racnative.launcher;

import java.util.Arrays;

// Offsets are fractions of the play area. A zero offset tracks the default
// anchor across aspect ratios. The hit test and the preview use the same positions.
final class PadLayout {
    static final int LEFT=17, RIGHT=18;
    private static final int[] GROUP={0,0,0,0,1,2,3,4,-1,5,6,7,7,7,7,8,9,10,11};
    private final float[] dx=new float[12], dy=new float[12];
    final float[] x=new float[19], y=new float[19];
    int size=100, opacity=100;
    float radius;
    private int width, height;

    void reset() {
        size=opacity=100;
        Arrays.fill(dx,0); Arrays.fill(dy,0);
    }
    private static float limit(float v,float min,float max) {
        return Math.max(min, Math.min(v,max));
    }
    String encode() {
        StringBuilder text=new StringBuilder(size+","+opacity);
        for (int i=0;i<dx.length;i++) text.append(',').append(dx[i]).append(',').append(dy[i]);
        return text.toString();
    }
    static PadLayout read(String text) {
        PadLayout p=new PadLayout();
        if (text==null || text.length()>1024) return p;
        String[] parts=text.split(",");
        if (parts.length!=2+2*p.dx.length) return p;
        try {
            p.size=Integer.parseInt(parts[0]);
            p.opacity=Integer.parseInt(parts[1]);
            if (p.size<70 || p.size>110 || p.opacity<20 || p.opacity>100) return new PadLayout();
            for (int i=0;i<p.dx.length;i++) {
                p.dx[i]=Float.parseFloat(parts[2+2*i]);
                p.dy[i]=Float.parseFloat(parts[3+2*i]);
                if (!(Math.abs(p.dx[i])<=1 && Math.abs(p.dy[i])<=1)) return new PadLayout();
            }
        } catch (NumberFormatException e) { return new PadLayout(); }
        return p;
    }
    private void place(int i,float cx,float cy,float extent) {
        int g=GROUP[i];
        float pad=extent*radius;
        x[i]=limit(cx+dx[g]*width,pad,width-pad);
        y[i]=limit(cy+dy[g]*height,pad,height-pad);
    }
    void arrange(int w,int h,boolean menu) {
        width=w; height=h;
        float r=radius=(menu?Math.min(h*.037f,w*.019f):Math.min(h*.047f,w*.032f))*size/100;
        for (int side=0;side<2;side++) {
            float cx=side==0?3.55f*r:w-3.55f*r;
            place(LEFT+side,cx,h-3.6f*r,2.7f);
            float cy=menu?h*.52f:Math.max(h-10.2f*r,8.85f*r);
            int top=side==0?11:3;
            place(top,cx,cy,3.35f);
            float px=x[top],py=y[top],gap=2.15f*r;
            y[top]=py-gap;
            int right=side==0?12:1, bottom=side==0?13:0, left=side==0?14:2;
            x[right]=px+gap; y[right]=py;
            x[bottom]=px; y[bottom]=py+gap;
            x[left]=px-gap; y[left]=py;
            place(4+side,cx,4.6f*r,1.2f);
            place(15+side,cx,2*r,1.2f);
            place(9+side,menu?cx:side==0?7.4f*r:w-7.4f*r,h-(menu?5:2)*r,1.2f);
            place(6+side,menu?cx:w*.5f+(side==0?-2.25f:2.25f)*r,h-(menu?2.2f:1.6f)*r,1.2f);
        }
    }
    int hit(float px,float py) {
        int closest=-1;
        double best=Double.MAX_VALUE;
        for (int i=0;i<x.length;i++) {
            if (GROUP[i]<0) continue;
            double d=Math.hypot(px-x[i],py-y[i]);
            if (d<best && d<radius*(i<LEFT?1.2:2.8)) { closest=i; best=d; }
        }
        return closest;
    }
    void drag(int key,float deltaX,float deltaY) {
        if (key<0 || width==0 || height==0) return;
        int g=GROUP[key];
        dx[g]=limit(dx[g]+deltaX/width,-1,1);
        dy[g]=limit(dy[g]+deltaY/height,-1,1);
        arrange(width,height,false);
    }
}
