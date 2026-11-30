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
  long sonBakis = 0;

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
