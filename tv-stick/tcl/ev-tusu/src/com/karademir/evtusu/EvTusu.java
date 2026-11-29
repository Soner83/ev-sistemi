package com.karademir.evtusu;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

/**
 * Google TV ana ekranini kapatmadan (TCL'de kapatinca kurtarma ekrani aciliyor),
 * Home tusunu ve Google TV ana ekraninin one gelmesini yakalayip Karademir ana ekranini acar.
 */
public class EvTusu extends AccessibilityService {
    private static final String GOOGLE_EV = "com.google.android.apps.tv.launcherx";
    private long son = 0;
    private String sonPencere = "";
    private final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
    // Son one gelen pencere Google TV ana sayfasiysa tekrar yonlendir (uyanista Google TV ana sayfayi art arda iki kez aciyor; 2026-11-30)
    private final Runnable kontrol = new Runnable() { @Override public void run() {
        if (sonPencere.startsWith(GOOGLE_EV) && sonPencere.endsWith(".home.HomeActivity")) anaEkran();
    } };
    private void kontrolEt(long... gecikmeler) { for (long g : gecikmeler) h.postDelayed(kontrol, g); }

    private void anaEkran() {
        long simdi = System.currentTimeMillis();
        if (simdi - son < 400) { kontrolEt(450); return; } // cok sik: atlama, biraz sonra yeniden bak
        son = simdi;
        kontrolEt(700, 1600);
        // SONER SMART TV kurulu ve acik ise o, degilse eski Karademir ana ekrani.
        // Eskiye donmek icin: adb shell pm disable-user --user 0 com.karademir.smarttv (ya da uninstall)
        String paket = "com.karademir.anaekran", sinif = "com.karademir.anaekran.Ana";
        try {
            if (getPackageManager().getApplicationInfo("com.karademir.smarttv", 0).enabled) {
                paket = "com.karademir.smarttv"; sinif = "com.karademir.smarttv.Ana";
            }
        } catch (Exception yok) { }
        try {
            Intent i = new Intent(Intent.ACTION_MAIN)
                .setClassName(paket, sinif)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            startActivity(i);
            android.util.Log.i("EvTusu", "ana ekran acildi");
        } catch (Exception e) { android.util.Log.w("EvTusu", "acilamadi: " + e); }
    }

    @Override
    protected boolean onKeyEvent(KeyEvent e) {
        android.util.Log.i("EvTusu", "tus " + e.getKeyCode() + " " + e.getAction());
        if (e.getKeyCode() == KeyEvent.KEYCODE_HOME) {
            if (e.getAction() == KeyEvent.ACTION_UP && !e.isLongPress()) anaEkran();
            return true; // Google TV'ye gitmesin
        }
        // TCL Home tusu (4137) -> SONER SMART TV Akilli Ev menusu  (2026-11-29)
        if (e.getKeyCode() == 4137) {
            if (e.getAction() == KeyEvent.ACTION_UP) {
                try {
                    startActivity(new Intent(Intent.ACTION_MAIN).setClassName("com.karademir.smarttv", "com.karademir.smarttv.Ana")
                        .putExtra("ekran", "ev").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception x) { android.util.Log.w("EvTusu", "akilli ev acilamadi: " + x); }
            }
            return true;
        }
        // Netflix (4062), Prime Video (4099), YouTube (4065) tuslari bos: basilinca hicbir sey olmasin (2026-11-29)
        if (e.getKeyCode() == 4062 || e.getKeyCode() == 4099 || e.getKeyCode() == 4065) return true;
        // Kumandadaki Web tusu (TCL kodu 4159, scan 651) -> TV'de Radyo  (2026-11-29; eskiden i tusu)
        if (e.getKeyCode() == 4159) {
            if (e.getAction() == KeyEvent.ACTION_UP) ac("de.fitzood.radio.tv");
            return true;
        }
        // Kumandadaki TCL Channel tusu (TCL kodu 4020, scan 227) -> Televizo  (2026-11-29; eskiden List tusu)
        if (e.getKeyCode() == 4020) {
            if (e.getAction() == KeyEvent.ACTION_UP) {
                try {
                    Intent t = getPackageManager().getLeanbackLaunchIntentForPackage("com.ottplay.ottplay");
                    if (t == null) t = getPackageManager().getLaunchIntentForPackage("com.ottplay.ottplay");
                    if (t != null) startActivity(t.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception x) { android.util.Log.w("EvTusu", "Televizo acilamadi: " + x); }
            }
            return true;
        }
        return false;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        android.util.Log.i("EvTusu", "pencere " + e.getPackageName() + " / " + e.getClassName());
        if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && e.getPackageName() != null)
            sonPencere = e.getPackageName() + "/" + (e.getClassName() == null ? "" : e.getClassName());
        if (e.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
                && e.getPackageName() != null && GOOGLE_EV.contentEquals(e.getPackageName())
                && e.getClassName() != null && e.getClassName().toString().endsWith(".home.HomeActivity")) { // sadece ana sayfa; ayar paneli vb. kapanmasin
            anaEkran();
        }
    }

    private void ac(String paket) {
        try {
            Intent t = getPackageManager().getLeanbackLaunchIntentForPackage(paket);
            if (t == null) t = getPackageManager().getLaunchIntentForPackage(paket);
            if (t != null) startActivity(t.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception x) { android.util.Log.w("EvTusu", paket + " acilamadi: " + x); }
    }

    /**
     * Acilista Google TV ana ekrani bu servis baglanmadan once one geliyor (olay kaciyor).
     * Servis ekran icerigini okumadigi icin: TV yeni acildiysa (ilk 3 dk) baglaninca ana ekrani bir kez acar.
     * Sonradan gelen Google TV pencereleri zaten onAccessibilityEvent ile yakalanir.
     */
    @Override protected void onServiceConnected() {
        super.onServiceConnected();
        long acik = android.os.SystemClock.elapsedRealtime();
        android.util.Log.i("EvTusu", "baglandi, acik kalma " + acik / 1000 + " sn");
        if (acik < 180000) new android.os.Handler().postDelayed(new Runnable() { @Override public void run() { anaEkran(); } }, 1500);
        // Ekran her acildiginda (bekleme modundan uyanis) birkac kez kontrol et
        android.content.IntentFilter f = new android.content.IntentFilter(Intent.ACTION_SCREEN_ON);
        registerReceiver(new android.content.BroadcastReceiver() { @Override public void onReceive(android.content.Context c, Intent i) {
            kontrolEt(500, 1200, 2200, 3500);
        } }, f);
    }

    @Override public void onInterrupt() { }
}