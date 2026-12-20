package app.frameahead.demo;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.AttributeSet;
import android.view.View;

import java.util.Random;

/** A small vector night drive, drawn once per size or mode change. */
public final class RaceBanner extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();

    public RaceBanner(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    private void shape(Canvas canvas, int color, float... points) {
        paint.setColor(color);
        path.rewind();
        path.moveTo(points[0], points[1]);
        for (int i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        path.close();
        canvas.drawPath(path, paint);
    }

    private void rect(Canvas c, int color, float x, float y, float w, float h) {
        paint.setColor(color);
        c.drawRect(x, y, x+w, y+h, paint);
    }

    @Override protected void onDraw(Canvas c) {
        float h = getHeight();
        float w = getWidth() * 150f / h;
        c.scale(h / 150, h / 150);
        if (w < 340) {
            c.scale(w / 340f, 1);
            w = 340;
        }
        c.translate(w - 340, 0);
        int neon = isActivated() ? 0xff52ffe2 : 0xff96a9ff;
        int glow = isActivated() ? 0xff007c88 : 0xff45429c;
        paint.setShader(new RadialGradient(253, 89, 164, new int[]{
                0xfffc7086, 0xff8547bc, glow, 0xff101e36}, new float[]{0, .32f, .75f, 1}, Shader.TileMode.CLAMP));
        c.drawRect(340-w, 0, 340, 150, paint);
        paint.setShader(null);
        Random rng = new Random(18);
        for (int i=0; i<72; i++) {
            rect(c, 0xafffffff, 135+rng.nextInt(206), rng.nextInt(75), .8f, .8f);
        }
        path.rewind();
        path.addCircle(252, 66, 43, Path.Direction.CW);
        c.save();
        c.clipPath(path);
        paint.setShader(new LinearGradient(0, 23, 0, 94, 0xffffec99, 0xffff457a, Shader.TileMode.CLAMP));
        c.drawRect(205, 20, 298, 55, paint);
        for (int i=0; i<6; i++) c.drawRect(205, 56+i*7, 298, 62+i*7-i*.6f, paint);
        paint.setShader(null);
        c.restore();
        // Distant ridges, then a layered skyline.
        shape(c, 0xff5c368f, 110,100, 180,58, 209,75, 223,70, 248,88, 260,79, 271,82, 320,48, 340,63, 340,100);
        for (int layer=0; layer<2; layer++) {
            for (int x=126; x<340;) {
                int size = 4+rng.nextInt(10);
                int y=86-rng.nextInt(10)-(int)(Math.abs(x-252)*rng.nextFloat()*.8f)+layer*6;
                int body=layer==0 ? 0xff35275f : 0xff141735;
                rect(c, body, x, y, size, 100-y);
                if (rng.nextBoolean()) rect(c, body, x+2, y-7, 1, 8);
                rect(c, rng.nextBoolean() ? neon : 0xffff6ba2, x, y, .8f, 3+rng.nextInt(12));
                for(int j=y+3; j<91; j+=4) {
                    if (rng.nextBoolean()) rect(c, 0x99c8b4ff, x+2, j, size/2f, 1);
                }
                x+=size+1;
            }
        }
        paint.setShader(new LinearGradient(0, 92, 0, 150, 0xff672958, 0xff080f28, Shader.TileMode.CLAMP));
        c.drawRect(100,92,340,150,paint);
        paint.setShader(null);
        for(int x=30;x<530;x+=32) shape(c,0x804e539f,252,92,x,150,x+1.6f,150);
        for(int y : new int[]{95, 99, 106, 117, 135}) rect(c,0x804f53ae,110,y,240,1);
        shape(c,neon,236,93,147,150,139,150);
        shape(c,neon,263,93,340,132,340,137);
        shape(c,0xffff669e,227,93,119,134,119,129);
        shape(c,0xffff669e,275,93,340,107,340,110);
        shape(c,0x99d17cff,250,93,207,150,216,150);
        shape(c,0x99d17cff,257,93,316,150,326,150);
        // Rear view of the racer, with reflected light on the road.
        shape(c,0x99ee2866,226,120,288,120,312,150,202,150);
        shape(c,0xff290f31,231,123,283,123,301,150,217,150);
        paint.setColor(0xff090b19);
        c.drawOval(new RectF(210,119,305,132),paint);
        shape(c,0xff070b1d,216,109,227,99,236,88,244,86,270,86,277,89,287,99,298,109,295,127,281,127,279,123,235,123,233,127,219,127);
        shape(c,0xff856bdf,220,105,235,89,245,87,268,87,277,90,294,105);
        shape(c,0xff171634,230,99,238,90,274,90,283,99);
        shape(c,neon,238,90,244,88,270,88,275,90);
        shape(c,0xff36366c,216,105,230,100,284,100,298,105,294,120,278,122,236,122,220,120);
        shape(c,0xff0c1025,216,107,298,107,295,117,279,119,271,115,243,115,235,119,219,117);
        shape(c,0xffff275f,217,109,297,109,293,114,277,114,272,112,242,112,237,114,221,114);
        rect(c,0xffffbfad,220,109,74,1.4f);
        rect(c,neon,251,116,12,3);
        rect(c,0xff101426,213,96,88,3);
        rect(c,neon,213,95,88,1);
        rect(c,0xff090e18,228,98,3,7);
        rect(c,0xff090e18,283,98,3,7);
        rect(c,neon,233,123,48,1);
        paint.setShader(new LinearGradient(340-w,0,340,0,
                new int[]{0xff101d31,0xf5111e32,0x00111e32},new float[]{0,.35f,.68f},Shader.TileMode.CLAMP));
        c.drawRect(340-w,0,340,150,paint);
        paint.setShader(null);
    }
}
