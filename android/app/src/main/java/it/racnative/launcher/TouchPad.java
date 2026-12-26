package it.racnative.launcher;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PointF;
import android.view.MotionEvent;
import android.view.View;

// Pad bits follow GLFW's standard gamepad layout. 15/16 are the two triggers.
final class TouchPad extends View {
    private static native void send(int buttons, float lx, float ly, float rx, float ry);
    private static final String[] LABEL = {"×","○","□","△","L1","R1","SELECT","START","","L3","R3","▲","▶","▼","◀","L2","R2"};
    private final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final PointF[] keys = new PointF[LABEL.length];
    private final PointF[] sticks = {new PointF(), new PointF()};
    private final PointF[] axes = {new PointF(), new PointF()};
    private final int[] owner = {-1,-1};
    private float radius;
    private int bits;
    private boolean menu;
    private int pointer = -1;
    private static native void point(float x, float y, int action);

    void setMenu(boolean active) {
        if (menu == active) return;
        release();
        menu = active;
        layoutKeys(getWidth(), getHeight());
    }

    TouchPad(Context c) {
        super(c);
        ink.setTextAlign(Paint.Align.CENTER);
        for (int i=0;i<keys.length;i++) keys[i]=new PointF();
    }
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH) {
        release();
        layoutKeys(w,h);
    }
    private void layoutKeys(int w,int h) {
        float r=radius=menu ? Math.min(h*.037f,w*.019f) : Math.min(h*.047f,w*.032f);
        sticks[0].set(3.55f*r,h-3.6f*r);
        sticks[1].set(w-3.55f*r,h-3.6f*r);
        for (int side=0;side<2;side++) {
            float x=sticks[side].x, y=menu ? h*.52f : h-10.2f*r;
            keys[side==0?11:3].set(x,y-2.15f*r);
            keys[side==0?12:1].set(x+2.15f*r,y);
            keys[side==0?13:0].set(x,y+2.15f*r);
            keys[side==0?14:2].set(x-2.15f*r,y);
            keys[4+side].set(x,4.6f*r);
            keys[15+side].set(x,2*r);
            if (menu) {
                keys[9+side].set(x,h-5*r);
                keys[6+side].set(x,h-2.2f*r);
            } else {
                keys[9+side].set(side==0?7.4f*r:w-7.4f*r,h-2*r);
                keys[6+side].set(w*.5f+(side==0?-2.25f:2.25f)*r,h-1.6f*r);
            }
        }
    }
    private void circle(Canvas c,PointF p,float r,boolean on) {
        ink.setStyle(Paint.Style.FILL);
        ink.setColor(on?0xc0ffb463:0x55203246);
        c.drawCircle(p.x,p.y,r,ink);
        ink.setStyle(Paint.Style.STROKE);
        ink.setStrokeWidth(radius*.05f);
        ink.setColor(on?0xffffdb97:0x9de2f1ff);
        c.drawCircle(p.x,p.y,r,ink);
    }
    @Override protected void onDraw(Canvas c) {
        for(int i=0;i<keys.length;i++) {
            if(i==8) continue;
            PointF key=keys[i];
            boolean pressed=(bits & (1<<i))!=0;
            circle(c,key,radius,pressed);
            ink.setStyle(Paint.Style.FILL);
            ink.setColor(pressed?0xff152338:0xe6ffffff);
            ink.setTextSize(radius*(i==6||i==7?.42f:i<4?1.26f:.68f));
            c.drawText(LABEL[i],key.x,key.y-(ink.ascent()+ink.descent())/2,ink);
        }
        if (menu) return;
        for(int i=0;i<2;i++) {
            PointF p=sticks[i], a=axes[i];
            circle(c,p,2.52f*radius,false);
            circle(c,new PointF(p.x+a.x*radius*1.54f,p.y+a.y*radius*1.54f),radius,owner[i]>=0);
        }
    }
    void release() { release(true); }
    private void release(boolean cancel) {
        if (pointer != -1) {
            point(0,0,MotionEvent.ACTION_CANCEL);
            pointer = -1;
        }
        owner[0]=owner[1]=-1;
        axes[0].set(0,0);
        axes[1].set(0,0);
        bits=0;
        if (cancel && getContext() instanceof SdlGame) {
            send(-1,0,0,0,0); // discard SDL press edges on focus loss or ACTION_CANCEL
            invalidate();
        } else publish();
    }
    private void publish() {
        send(bits,axes[0].x,axes[0].y,axes[1].x,axes[1].y);
        invalidate();
    }
    @Override public boolean onTouchEvent(MotionEvent e) {
        int action=e.getActionMasked();
        if (action == MotionEvent.ACTION_CANCEL) { release(); return true; }
        // One gesture owns either a menu pointer or a pad control until lift.
        // Never reinterpret a slider drag crossing a button as a pad press.
        if (pointer != -1) {
            int i = e.findPointerIndex(pointer);
            if (i < 0) { release(); return true; }
            if (action == MotionEvent.ACTION_UP ||
                    (action == MotionEvent.ACTION_POINTER_UP && e.getActionIndex() == i)) {
                point(e.getX(i),e.getY(i),MotionEvent.ACTION_UP);
                pointer = -1;
            } else if (action == MotionEvent.ACTION_MOVE) {
                point(e.getX(i),e.getY(i),MotionEvent.ACTION_MOVE);
            }
            return true;
        }
        if (action == MotionEvent.ACTION_UP) { release(false); return true; }
        bits=0;
        pointers: for(int i=0;i<e.getPointerCount();i++) {
            boolean changed=i==e.getActionIndex();
            int id=e.getPointerId(i);
            if(action==MotionEvent.ACTION_POINTER_UP && changed) {
                for(int s=0;s<2;s++) if(owner[s]==id) { owner[s]=-1; axes[s].set(0,0); }
                continue;
            }
            float x=e.getX(i), y=e.getY(i);
            for(int s=0;!menu && s<2;s++) {
                float dx=(x-sticks[s].x)/radius, dy=(y-sticks[s].y)/radius;
                float dist=(float)Math.hypot(dx,dy);
                if(owner[s]<0 && changed && (action==0 || action==MotionEvent.ACTION_POINTER_DOWN) && dist<=2.8f) owner[s]=id;
                if(owner[s]==id) {
                    float scale=Math.max(1.7f,dist);
                    axes[s].set(dx/scale,dy/scale);
                    continue pointers;
                }
            }
            for(int k=0;k<keys.length;k++) {
                if(k!=8 && Math.hypot(x-keys[k].x,y-keys[k].y)<radius*1.2f) bits|=1<<k;
            }
        }
        if (!menu && getContext() instanceof SdlGame && action == MotionEvent.ACTION_DOWN
                && bits == 0 && owner[0] < 0 && owner[1] < 0) return false;
        if (menu && action == MotionEvent.ACTION_DOWN && bits == 0) {
            pointer = e.getPointerId(0);
            point(e.getX(),e.getY(),MotionEvent.ACTION_DOWN);
        } else publish();
        return true;
    }
}
