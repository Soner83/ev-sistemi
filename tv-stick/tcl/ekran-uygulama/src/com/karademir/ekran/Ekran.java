package com.karademir.ekran;

import android.content.Context;
import android.graphics.Color;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.service.dreams.DreamService;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Ekran koruyucu: iHost'taki Node-RED sayfasini tam ekran gosterir.
 * Sayfaya ulasilamazsa sade bir saat gosterir ve 60 sn'de bir yeniden dener.
 * Sayfaya "TV.wifi()" ile Wi-Fi sinyal seviyesini (0-4, kapali/bagli degilse -1) verir.
 */
public class Ekran extends DreamService {
    // tema=koyu: SONER SMART TV ile ayni tema (2026-11-28)
    private static final String ADRES = "http://192.168.1.112:1880/tv/ekran?ad=OTURMA%20ODASI%20TV%27S%C4%B0&tema=koyu";
    private static final String YEDEK =
        "<html><body style='margin:0;background:linear-gradient(to top right,#68441f,#682c47,#38235c,#162f5a);color:#fff;font-family:sans-serif;"
        + "display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh'>"
        + "<div id=s style='font-size:14vw;font-weight:200'></div>"
        + "<div style='font-size:2vw;opacity:.6'>Hos geldiniz, SONER KARADEMIR</div>"
        + "<script>function f(){var d=new Date();document.getElementById('s').textContent="
        + "('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)}f();setInterval(f,1000)</script>"
        + "</body></html>";

    private WebView web;
    private final Handler zamanlayici = new Handler();
    private boolean hataVar = false;

    private final Runnable yenidenDene = new Runnable() {
        @Override public void run() {
            if (web != null) { hataVar = false; web.loadUrl(ADRES); }
        }
    };

    /** Sayfanin JavaScript'ine acilan kucuk arayuz. */
    public class TvArayuz {
        @JavascriptInterface
        public int wifi() {
            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm == null || !wm.isWifiEnabled()) return -1;
                WifiInfo bilgi = wm.getConnectionInfo();
                if (bilgi == null || bilgi.getRssi() <= -127 || bilgi.getSupplicantState() != android.net.wifi.SupplicantState.COMPLETED) return -1; // Android 12: networkId gizli
                return WifiManager.calculateSignalLevel(bilgi.getRssi(), 5);
            } catch (Exception e) {
                return -1;
            }
        }
    }

    @Override
    public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setInteractive(false);
        setFullscreen(true);
        setScreenBright(true);

        // Mavi ekran olmasin (2026-12-06): once sayfanin zeminiyle ayni gecis aninda gorunur,
        // WebView sayfa cizilene kadar saydam/gizli kalir, sonra yumusakca belirir.
        android.widget.FrameLayout kok = new android.widget.FrameLayout(this);
        android.graphics.drawable.GradientDrawable zemin = new android.graphics.drawable.GradientDrawable(
            android.graphics.drawable.GradientDrawable.Orientation.BL_TR,
            new int[] { Color.rgb(104, 68, 32), Color.rgb(104, 44, 71), Color.rgb(56, 35, 92), Color.rgb(22, 47, 90) });
        kok.setBackground(zemin);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setAlpha(0f);
        WebSettings ayar = web.getSettings();
        ayar.setJavaScriptEnabled(true);
        ayar.setMediaPlaybackRequiresUserGesture(false); // kapi kamerasi kendiliginden oynasin
        ayar.setDomStorageEnabled(true);
        ayar.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        web.addJavascriptInterface(new TvArayuz(), "TV");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                // ilk boyama icin kisa pay, sonra belir
                v.postDelayed(new Runnable() { @Override public void run() {
                    if (web != null) web.animate().alpha(1f).setDuration(250).start();
                } }, 120);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest istek, WebResourceError hata) {
                if (istek.isForMainFrame() && !hataVar) {
                    hataVar = true;
                    v.loadDataWithBaseURL(null, YEDEK, "text/html", "utf-8", null);
                    zamanlayici.removeCallbacks(yenidenDene);
                    zamanlayici.postDelayed(yenidenDene, 60000);
                }
            }
        });
        kok.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        setContentView(kok);
        web.loadUrl(ADRES);
    }

    @Override
    public void onDetachedFromWindow() {
        zamanlayici.removeCallbacks(yenidenDene);
        if (web != null) { web.destroy(); web = null; }
        super.onDetachedFromWindow();
        // Ekran koruyucu bitince sureci tamamen kapat: yoksa WebView ile ~110 MB bellekte kaliyor,
        // 1,8 GB'lik TV'de Canli TV ve kanal gecisi yavasliyor (2026-12-04). Sonraki seferde yeniden acilir.
        new Handler().postDelayed(new Runnable() {
            @Override public void run() { android.os.Process.killProcess(android.os.Process.myPid()); }
        }, 1500);
    }
}
