package com.karademir.tabletekran;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.util.regex.Pattern;

// v4.0: Hareketsizliği eWeLink CAST'in kendi ekran koruyucusu ölçer (Cast ayarı Screen saver, 5 dk).
// Cast'in ekran koruyucusu görününce (tarih yazısı "Dec 4, 2026") bizim saat/hava sayfamızı ERİŞİLEBİLİRLİK KATMANI
// (TYPE_ACCESSIBILITY_OVERLAY) olarak üstüne koyarız. Bu katman Cast penceresini erişilebilirlikten gizlemez, yani
// Cast'in ekran koruyucusunun açık mı kapalı mı olduğunu biz üstteyken de görürüz.
// Dokunulunca (parmak kalkınca) katman dokunulmaz olur, altındaki Cast ekran koruyucusuna dokunuş gönderilir,
// Cast'inki GERÇEKTEN kapandıktan sonra katman kaldırılır → arada Cast'in ekran koruyucusu hiç görünmez.
public class Bekci extends AccessibilityService {
  static final String ADRES = "http://192.168.1.112:1880/tv/ekran?ad=AKILLI%20EV%20PANEL%C4%B0";
  static final Pattern TARIH = Pattern.compile("^[A-Z][a-z]{2,8}\\.? \\d{1,2}, \\d{4}$");
  static volatile Bekci ben;
  final Handler h = new Handler(Looper.getMainLooper());
  WindowManager wm;
  FrameLayout ortu;
  WebView w;
  WindowManager.LayoutParams lp;
  volatile RectF alan = new RectF();   // sayfadaki müzik çalar kutusu: dokunuş sayfaya gider
  boolean sayfaya = false, kapaniyor = false, kontrolSirada = false;
  long kapanisBas = 0, sonKaldirma = 0;
  int deneme = 0;

  static void iz(String s) {
    android.util.Log.i("TabletEkran", s);
    try { Bekci b = ben; if (b == null) return; java.io.File f = new java.io.File(b.getExternalFilesDir(null), "iz.txt");
      if (f.length() > 30000) f.delete();
      java.io.FileWriter fw = new java.io.FileWriter(f, true); fw.write(new java.util.Date() + " " + s + "\n"); fw.close(); } catch (Exception x) { }
  }

  @Override protected void onServiceConnected() {
    super.onServiceConnected();
    ben = this;
    wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
    iz("servis baglandi v4.0");
    kontrolEt();
  }

  @Override public void onDestroy() { kaldir("servis kapandi"); if (ben == this) ben = null; super.onDestroy(); }
  @Override public void onInterrupt() { }

  // ---- Cast'in ekran koruyucusu var mı? (null = Cast penceresi görünmüyor, bilinmiyor)
  AccessibilityNodeInfo castKok() {
    try {
      for (AccessibilityWindowInfo pw : getWindows()) {
        AccessibilityNodeInfo k = pw.getRoot();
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

  @Override public void onAccessibilityEvent(AccessibilityEvent e) {
    if (kontrolSirada) return;
    kontrolSirada = true;
    h.postDelayed(new Runnable() { public void run() { kontrolSirada = false; kontrolEt(); } }, 150);
  }

  final Runnable periyot = new Runnable() { public void run() { kontrolEt(); } };

  void kontrolEt() {
    h.removeCallbacks(periyot);
    AccessibilityNodeInfo k = castKok();
    Boolean var = k == null ? null : tarihDugum(k, 0) != null;
    if (ortu == null) {
      // Kaldırdıktan hemen sonra (1,5 sn) yeniden açma: Cast'inki o an kapanıyor olabilir
      if (Boolean.TRUE.equals(var) && SystemClock.elapsedRealtime() - sonKaldirma > 1500) ac();
    } else {
      if (Boolean.FALSE.equals(var) && !kapaniyor) kaldir("cast koruyucusu kendiliginden kapandi");
      if (ortu != null) h.postDelayed(periyot, 1500);
    }
  }

  // ---- Katman
  public class Kopru {
    @JavascriptInterface public void alan(float x, float y, float wd, float ht) {
      float d = getResources().getDisplayMetrics().density;
      alan = new RectF(x * d, y * d, (x + wd) * d, (y + ht) * d);
    }
  }

  void ac() {
    if (ortu != null) return;
    try {
      kapaniyor = false; sayfaya = false; alan = new RectF();
      ortu = new FrameLayout(this) {
        @Override public boolean dispatchTouchEvent(MotionEvent e) {
          int a = e.getActionMasked();
          if (a == MotionEvent.ACTION_DOWN) sayfaya = !alan.isEmpty() && alan.contains(e.getX(), e.getY());
          if (sayfaya) return super.dispatchTouchEvent(e);
          if (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL) kapatBasla();
          return true;
        }
      };
      ortu.setBackgroundColor(Color.rgb(40, 30, 60));
      w = new WebView(this);
      w.setBackgroundColor(Color.rgb(40, 30, 60));
      w.getSettings().setJavaScriptEnabled(true);
      w.getSettings().setDomStorageEnabled(true);
      w.addJavascriptInterface(new Kopru(), "TabletEkran");
      w.setWebViewClient(new WebViewClient() {
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError er) {
          if (r.isForMainFrame()) h.postDelayed(new Runnable() { public void run() { if (w != null) w.loadUrl(ADRES); } }, 30000);
        }
      });
      ortu.addView(w, new FrameLayout.LayoutParams(-1, -1));
      ortu.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
          | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
      lp = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
          WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
          | WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
          PixelFormat.OPAQUE);
      lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
      wm.addView(ortu, lp);
      w.loadUrl(ADRES);
      iz("katman acildi");
      h.postDelayed(periyot, 1500);
    } catch (Exception x) { iz("katman acilamadi " + x); kaldir("hata"); }
  }

  void kaldir(String neden) {
    h.removeCallbacks(periyot); h.removeCallbacks(dokunAdim);
    if (ortu == null) return;
    try { wm.removeView(ortu); } catch (Exception x) { }
    try { if (w != null) w.destroy(); } catch (Exception x) { }
    ortu = null; w = null; kapaniyor = false;
    sonKaldirma = SystemClock.elapsedRealtime();
    iz("katman kaldirildi: " + neden);
  }

  // Parmak kalktı: katmanı dokunulmaz yap, alttaki Cast ekran koruyucusuna dokun, kapanınca katmanı kaldır
  void kapatBasla() {
    if (kapaniyor || ortu == null) return;
    kapaniyor = true; deneme = 0; kapanisBas = SystemClock.elapsedRealtime();
    try { lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE; wm.updateViewLayout(ortu, lp); } catch (Exception x) { iz("dokunulmaz yapilamadi " + x); }
    try { if (w != null) { w.onPause(); w.loadUrl("about:blank"); } } catch (Exception x) { }
    h.postDelayed(dokunAdim, 100);
  }

  final Runnable dokunAdim = new Runnable() { public void run() {
    if (ortu == null) return;
    long ge = SystemClock.elapsedRealtime() - kapanisBas;
    AccessibilityNodeInfo k = castKok();
    AccessibilityNodeInfo t = k == null ? null : tarihDugum(k, 0);
    if (k != null && t == null) { kaldir("cast koruyucusu kapandi, " + ge + " ms, " + deneme + " dokunus"); return; }
    if (ge > 9000) { kaldir("zaman asimi, cast " + (k == null ? "gorunmuyor" : "koruyucu hala acik")); return; }
    if (deneme == 0 || (ge > deneme * 800L && deneme < 10)) {
      deneme++;
      float x, y;
      if (deneme == 4 || deneme == 8) { try { performGlobalAction(GLOBAL_ACTION_BACK); } catch (Exception xb) { } }
      if (t != null) { Rect r = new Rect(); t.getBoundsInScreen(r); x = r.centerX(); y = r.centerY(); }
      else { android.util.DisplayMetrics m = getResources().getDisplayMetrics(); x = m.widthPixels / 2f; y = m.heightPixels / 2f; }
      x += (deneme % 3 - 1) * 30; y += (deneme % 2) * 20;
      Path p = new Path(); p.moveTo(x, y);
      final int no = deneme;
      try {
        boolean ok = dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, deneme % 2 == 1 ? 50 : 140)).build(),
          new GestureResultCallback() {
            @Override public void onCompleted(GestureDescription g) { iz("dokunus " + no + " tamam"); }
            @Override public void onCancelled(GestureDescription g) { iz("dokunus " + no + " iptal"); }
          }, h);
        iz("dokunus " + no + " gonderildi " + ok + " (" + (int) x + "," + (int) y + ") cast " + (k != null));
      } catch (Exception x2) { iz("dokunus hata " + x2); }
    }
    h.postDelayed(this, 80);
  } };
}
