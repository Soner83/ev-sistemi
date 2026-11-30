package com.karademir.tabletekran;

import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.service.dreams.DreamService;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

// v2.0: Android'in kendi ekran koruyucusu (DreamService). Dokunmasızlığı Android sayar:
// ekran kapanma süresi (5 dk) dolunca, tablet şarjdayken ekranı kapatmak yerine bunu açar; dokununca kapanır.
// Eski sürümdeki görünmez dokunuş penceresi ve arka plan servisi yok (Huawei onları dondurunca "yanıt vermiyor" çıkıyordu).
public class Ruya extends DreamService {
  static final String ADRES = "http://192.168.1.112:1880/tv/ekran?ad=AKILLI%20EV%20PANEL%C4%B0";
  WebView w;
  final Handler h = new Handler(Looper.getMainLooper());
  final Runnable yeniden = new Runnable() { public void run() { if (w != null) w.loadUrl(ADRES); } };

  @Override public void onAttachedToWindow() {
    super.onAttachedToWindow();
    setInteractive(false);   // dokununca ekran koruyucu kapanır
    setFullscreen(true);
    setScreenBright(true);
    w = new WebView(this);
    w.setBackgroundColor(Color.rgb(40, 30, 60));
    WebSettings s = w.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    w.setWebViewClient(new WebViewClient() {
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) { h.removeCallbacks(yeniden); h.postDelayed(yeniden, 30000); }
      }
    });
    setContentView(w);
    w.loadUrl(ADRES);
  }

  @Override public void onDetachedFromWindow() {
    h.removeCallbacksAndMessages(null);
    if (w != null) { w.destroy(); w = null; }
    super.onDetachedFromWindow();
  }
}
