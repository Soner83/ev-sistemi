package com.karademir.tabletekran;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

// Tam ekran saat + hava sayfası (Node-RED /tv/ekran). Dokununca kapanır, Cast'a dönülür.
public class Ekran extends Activity {
  static final String ADRES = "http://192.168.1.112:1880/tv/ekran?ad=AKILLI%20EV%20PANEL%C4%B0";
  WebView w;
  final Handler h = new Handler(Looper.getMainLooper());

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    // v1.2: kilit ekranı (kaydırmalı) açıkken de kilidin üstünde görünsün; yoksa açılır açılmaz arkada kalıp kapanıyordu
    if (android.os.Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
    else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    w = new WebView(this);
    w.setBackgroundColor(Color.BLACK);
    WebSettings s = w.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    w.setWebViewClient(new WebViewClient() {
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) h.postDelayed(new Runnable() { public void run() { if (w != null) w.loadUrl(ADRES); } }, 30000);
      }
    });
    setContentView(w);
    w.loadUrl(ADRES);
  }

  @Override protected void onResume() { super.onResume(); Gozcu.ekranAcik = true; }

  @Override protected void onPause() {
    super.onPause();
    Gozcu.ekranAcik = false;
    Gozcu.son = SystemClock.elapsedRealtime();
    if (!isFinishing()) finish();
  }

  @Override public boolean dispatchTouchEvent(MotionEvent e) {
    if (e.getAction() == MotionEvent.ACTION_DOWN) finish();
    return true;
  }

  @Override protected void onDestroy() {
    h.removeCallbacksAndMessages(null);
    if (w != null) { w.destroy(); w = null; }
    super.onDestroy();
  }
}
