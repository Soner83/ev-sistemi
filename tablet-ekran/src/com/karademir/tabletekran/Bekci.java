package com.karademir.tabletekran;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.graphics.Path;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import java.util.regex.Pattern;

// v3.0: Hareketsizliği eWeLink CAST'in kendi ekran koruyucusu ölçer (Ayarlar > Screen saver, 5 dk).
// Cast'in ekran koruyucusu görününce (tarih yazısı "Nov 30, 2026") bizim ekran koruyucuyu (Ekran) üstüne açar.
// Bizimki dokunuşla kapanınca altta kalan Cast ekran koruyucusunu tek dokunuşla kapatır, böylece pano görünür.
public class Bekci extends AccessibilityService {
  static final Pattern TARIH = Pattern.compile("^[A-Z][a-z]{2,8}\\.? \\d{1,2}, \\d{4}$");
  static volatile long sonKapanis = 0;      // Ekran en son ne zaman kapandı
  static volatile boolean ekranAcik = false;
  static volatile Bekci ben;                // Ekran'ın çağırabilmesi için
  long sonBakis = 0;
  final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());

  @Override protected void onServiceConnected() { super.onServiceConnected(); ben = this; }
  @Override public void onDestroy() { if (ben == this) ben = null; super.onDestroy(); }

  // v3.2: Ekran'a dokununca Ekran dokunulmaz olur ve görünür kalır; biz ALTTAKİ Cast ekran koruyucusuna
  // dokunup onu kapatırız, sonra Ekran kapanır → arada Cast'in ekran koruyucusu görünmez.
  // v3.3: Önce Cast penceresindeki ekran koruyucuya erişilebilirlik "tıkla" komutu (pencere örtülü olsa da çalışır),
  // olmazsa ekran ortasına dokunuş. Sonra Cast'in ekran koruyucusu gerçekten kaybolana kadar (en çok 2,5 sn) bekler.
  static void iz(String s) {
    android.util.Log.i("TabletEkran", s);
    try { Bekci b = ben; if (b == null) return; java.io.File f = new java.io.File(b.getExternalFilesDir(null), "iz.txt");
      if (f.length() > 20000) f.delete();
      java.io.FileWriter w = new java.io.FileWriter(f, true); w.write(new java.util.Date() + " " + s + "\n"); w.close(); } catch (Exception x) { }
  }

  AccessibilityNodeInfo castKok() {
    try {
      for (android.view.accessibility.AccessibilityWindowInfo w : getWindows()) {
        AccessibilityNodeInfo k = w.getRoot();
        if (k != null && k.getPackageName() != null && "com.ewelinkcastapp".contentEquals(k.getPackageName())) return k;
      }
    } catch (Exception x) { }
    return null;
  }

  AccessibilityNodeInfo tarihDugum(AccessibilityNodeInfo n, int d) {
    if (n == null || d > 40) return null;
    CharSequence t = n.getText();
    if (t != null && TARIH.matcher(t.toString().trim()).matches()) return n;
    for (int i = 0; i < n.getChildCount(); i++) { AccessibilityNodeInfo c = tarihDugum(n.getChild(i), d + 1); if (c != null) return c; }
    return null;
  }

  boolean tikla(AccessibilityNodeInfo n) {
    for (AccessibilityNodeInfo x = n; x != null; x = x.getParent())
      if (x.isClickable() && x.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return true;
    return false;
  }

  boolean castKapat(final Runnable bitti) {
    final long bas = SystemClock.elapsedRealtime();
    h.postDelayed(new Runnable() { public void run() {
      AccessibilityNodeInfo k = castKok();
      AccessibilityNodeInfo t = k == null ? null : tarihDugum(k, 0);
      if (t == null) { iz("cast koruyucu bulunamadi (kok " + (k != null) + ")"); bitti.run(); return; }
      boolean ok = tikla(t);
      iz("tikla " + ok);
      if (!ok) {
        android.util.DisplayMetrics m = getResources().getDisplayMetrics();
        Path p = new Path(); p.moveTo(m.widthPixels / 2f, m.heightPixels / 2f);
        try { iz("dokunus " + dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, 60)).build(), null, null)); } catch (Exception x) { iz("dokunus hata " + x); }
      }
      // Cast'in ekran koruyucusu kaybolana kadar bekle
      h.postDelayed(new Runnable() { public void run() {
        AccessibilityNodeInfo k2 = castKok();
        boolean var = k2 != null && tarihDugum(k2, 0) != null;
        long ge = SystemClock.elapsedRealtime() - bas;
        if (!var || ge > 2500) { iz("bitti " + ge + " ms, hala var: " + var); h.postDelayed(bitti, var ? 0 : 120); }
        else h.postDelayed(this, 100);
      } }, 100);
    } }, 80);
    return true;
  }

  @Override public void onAccessibilityEvent(AccessibilityEvent e) {
    long simdi = SystemClock.elapsedRealtime();
    if (simdi - sonBakis < 700) return;
    sonBakis = simdi;
    if (ekranAcik) return;
    AccessibilityNodeInfo kok = getRootInActiveWindow();
    if (kok == null || !"com.ewelinkcastapp".contentEquals(kok.getPackageName() == null ? "" : kok.getPackageName())) return;
    if (!castKoruyucu(kok, 0)) return;
    if (simdi - sonKapanis < 4000) {
      // Bizimki az önce kapandı: Cast'in ekran koruyucusunu da kapat (ekran ortasına dokun)
      dokun(kok);
      sonKapanis = 0;
    } else {
      try { startActivity(new Intent(this, Ekran.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION)); } catch (Exception x) { }
    }
  }

  boolean castKoruyucu(AccessibilityNodeInfo n, int derinlik) {
    if (n == null || derinlik > 40) return false;
    CharSequence t = n.getText();
    if (t != null && TARIH.matcher(t.toString().trim()).matches()) return true;
    for (int i = 0; i < n.getChildCount(); i++) {
      AccessibilityNodeInfo c = n.getChild(i);
      if (c != null && castKoruyucu(c, derinlik + 1)) return true;
    }
    return false;
  }

  void dokun(AccessibilityNodeInfo kok) {
    android.graphics.Rect r = new android.graphics.Rect();
    kok.getBoundsInScreen(r);
    Path p = new Path();
    p.moveTo(r.centerX(), r.centerY());
    try { dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, 60)).build(), null, null); } catch (Exception x) { }
  }

  @Override public void onInterrupt() { }
}
