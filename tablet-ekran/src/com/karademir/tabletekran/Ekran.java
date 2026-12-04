package com.karademir.tabletekran;

import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.graphics.RectF;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

// Tam ekran saat + hava sayfası (Node-RED /tv/ekran). Bekci açar; dokununca kapanır.
public class Ekran extends Activity {
  static final String ADRES = "http://192.168.1.112:1880/tv/ekran?ad=AKILLI%20EV%20PANEL%C4%B0";
  WebView w;
  final Handler h = new Handler(Looper.getMainLooper());
  // Sayfadaki müzik çalar kutusu (ekran pikseli). İçine dokunulursa ekran koruyucu kapanmaz, dokunuş sayfaya gider.
  volatile RectF alan = new RectF();
  boolean sayfaya = false;
  public class Kopru {
    @JavascriptInterface public void alan(float x, float y, float wd, float ht) {
      float d = getResources().getDisplayMetrics().density;
      alan = new RectF(x * d, y * d, (x + wd) * d, (y + ht) * d);
    }
  }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
    // Cast ekran koruyucusu ekranı karartıyor; bizimki normal parlaklıkta (gece karartmayı sayfa yapar)
    WindowManager.LayoutParams lp = getWindow().getAttributes();
    lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
    getWindow().setAttributes(lp);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    w = new WebView(this);
    w.setBackgroundColor(Color.rgb(40, 30, 60));
    WebSettings s = w.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    w.addJavascriptInterface(new Kopru(), "TabletEkran");
    w.setWebViewClient(new WebViewClient() {
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) h.postDelayed(new Runnable() { public void run() { if (w != null) w.loadUrl(ADRES); } }, 30000);
      }
    });
    setContentView(w);
    w.loadUrl(ADRES);
  }

  @Override protected void onResume() { super.onResume(); Bekci.ekranAcik = true; }

  @Override protected void onPause() {
    super.onPause();
    Bekci.ekranAcik = false;
    Bekci.sonKapanis = SystemClock.elapsedRealtime();
    if (!isFinishing()) finish();
  }

  @Override public boolean dispatchTouchEvent(MotionEvent e) {
    if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
      sayfaya = !alan.isEmpty() && alan.contains(e.getX(), e.getY());
      if (!sayfaya) { cik(); return true; }
    }
    if (sayfaya) return super.dispatchTouchEvent(e);
    return true;
  }

  // Önce alttaki Cast ekran koruyucusunu kapat (Bekci dokunur), sonra biz kapanalım.
  boolean cikiyor = false;
  void cik() {
    if (cikiyor) return;
    cikiyor = true;
    final Runnable kapan = new Runnable() { public void run() { if (!isFinishing()) finish(); } };
    Bekci b = Bekci.ben;
    if (b == null) { finish(); return; }
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
    Bekci.sonKapanis = 0;
    b.castKapat(new Runnable() { public void run() { h.post(kapan); } });
    h.postDelayed(kapan, 3000); // yedek
  }

  @Override protected void onDestroy() {
    h.removeCallbacksAndMessages(null);
    if (w != null) { w.destroy(); w = null; }
    super.onDestroy();
  }
}
