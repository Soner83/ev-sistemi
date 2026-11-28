package com.karademir.wifi;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;

/**
 * Ana ekran (FLauncher) ondeyken sol ust koseye Wi-Fi sinyal gostergesi cizer.
 * Baska bir uygulama acilinca gizlenir. Ekran icerigini okumaz; sadece hangi
 * uygulamanin onde oldugunu (pencere degisim olayi) dinler.
 */
public class Gosterge extends AccessibilityService {
    private static final String ANA_EKRAN = "me.efesser.flauncher";

    private WindowManager wm;
    private Cizim cizim;
    private boolean gorunur = false;
    private final Handler zamanlayici = new Handler();

    private final Runnable yenile = new Runnable() {
        @Override public void run() {
            if (cizim != null) cizim.seviyeAyarla(seviyeOku());
            zamanlayici.postDelayed(this, 5000);
        }
    };

    @Override
    protected void onServiceConnected() {
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        cizim = new Cizim(this);
        // Hizmet acildiginda ana ekrandaysak hemen goster.
        goster();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent olay) {
        if (olay.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence p = olay.getPackageName();
        if (p == null) return;
        String paket = p.toString();
        if (paket.equals(ANA_EKRAN)) { goster(); return; }
        // Klavye gibi ustte acilan kucuk pencereler ana ekrani kapatmaz.
        if (paket.contains("inputmethod") || paket.equals(getPackageName())) return;
        gizle();
    }

    private void goster() {
        if (gorunur || wm == null) return;
        float o = getResources().getDisplayMetrics().widthPixels / 1920f;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            Math.round(Cizim.EN * o), Math.round(Cizim.BOY * o),
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        lp.x = Math.round(64 * o);   // "Uygulamalar" basligiyla ayni hizada
        lp.y = Math.round(28 * o);   // ayarlar dislisi ve saatle ayni yukseklikte
        cizim.olcek = o;
        cizim.seviyeAyarla(seviyeOku());
        try { wm.addView(cizim, lp); gorunur = true; } catch (Exception e) { return; }
        zamanlayici.removeCallbacks(yenile);
        zamanlayici.postDelayed(yenile, 5000);
    }

    private void gizle() {
        zamanlayici.removeCallbacks(yenile);
        if (!gorunur) return;
        try { wm.removeView(cizim); } catch (Exception e) { }
        gorunur = false;
    }

    /** 0-4 arasi sinyal seviyesi; Wi-Fi kapali ya da bagli degilse -1. */
    private int seviyeOku() {
        try {
            WifiManager w = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (w == null || !w.isWifiEnabled()) return -1;
            WifiInfo b = w.getConnectionInfo();
            if (b == null || b.getNetworkId() == -1) return -1;
            return WifiManager.calculateSignalLevel(b.getRssi(), 5);
        } catch (Exception e) {
            return -1;
        }
    }

    @Override public void onInterrupt() { }

    @Override
    public void onDestroy() {
        gizle();
        super.onDestroy();
    }

    /** Disli simgesindeki gibi yari saydam daire icinde Wi-Fi yaylari + durum yazisi. */
    static class Cizim extends View {
        static final int EN = 300, BOY = 56;
        static final String[] YAZI = { "Çok zayıf", "Zayıf", "Orta", "İyi", "Çok iyi" };
        float olcek = 1f;
        private int seviye = -1;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();

        Cizim(Context c) { super(c); }

        void seviyeAyarla(int s) {
            if (s != seviye) { seviye = s; invalidate(); }
        }

        @Override
        protected void onDraw(Canvas c) {
            c.save();
            c.scale(olcek, olcek);
            float cx = 28, cy = 28;
            // arka daire (FLauncher dislisiyle ayni gorunum)
            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.argb(40, 255, 255, 255));
            c.drawCircle(cx, cy, 28, p);

            int renk = seviye < 0 ? Color.rgb(255, 138, 138) : Color.WHITE;
            int yanan = seviye < 0 ? 0 : (seviye == 0 ? 1 : seviye);   // nokta + 3 yay
            float my = cy + 9;

            p.setColor(renk);
            p.setAlpha(yanan >= 1 ? 255 : 70);
            c.drawCircle(cx, my, 3.2f, p);

            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(3.6f);
            p.setStrokeCap(Paint.Cap.ROUND);
            float[] yaricap = { 8.5f, 15f, 21.5f };
            for (int i = 0; i < 3; i++) {
                float y = yaricap[i];
                r.set(cx - y, my - y, cx + y, my + y);
                p.setColor(renk);
                p.setAlpha(yanan >= i + 2 ? 255 : 70);
                c.drawArc(r, -135, 90, false, p);
            }

            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.WHITE);
            p.setAlpha(220);
            p.setTextSize(30);
            c.drawText(seviye < 0 ? "Bağlantı yok" : YAZI[seviye], 72, cy + 10.5f, p);
            c.restore();
        }
    }
}
