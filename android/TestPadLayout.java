package it.racnative.launcher;

public final class TestPadLayout {
    public static void main(String[] args) {
        for (int[] screen:new int[][]{{2800,1752},{2800,1588},{1280,720},{2560,1080},{1600,1200}}) {
            for (int size:new int[]{70,100,110}) {
                PadLayout p=new PadLayout();
                p.size=size;
                int w=screen[0],h=screen[1];
                p.arrange(w,h,false);
                for (int key=0;key<19;key++) {
                    if (key==8) continue;
                    assert p.hit(p.x[key],p.y[key])==key;
                }
                float orig=p.x[0], y=p.y[3];
                p.drag(0,-w/10f,h/20f);
                assert Math.abs(p.x[0]-orig+w/10f)<0.01;
                assert Math.abs(p.y[3]-y-h/20f)<0.01;
                p.opacity=45;
                PadLayout restored=PadLayout.read(p.encode());
                assert restored.encode().equals(p.encode());
                restored.arrange(w,h,false);
                assert restored.x[0]==p.x[0];
                restored.drag(11,-w,-h);
                for (int key=11;key<=14;key++) {
                    assert restored.x[key]>=restored.radius && restored.y[key]>=restored.radius;
                }
                restored.reset();
                assert new PadLayout().encode().equals(restored.encode());
                assert PadLayout.read(p.encode().replaceFirst(",0[.]0",",NaN")).size==100;
            }
        }
        assert PadLayout.read("bad data").size==100;
        System.out.println("Touch layout tests passed");
    }
}
