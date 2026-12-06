package com.karademir.smarttv;

import android.graphics.Color;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;
import android.util.TypedValue;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Kameralar: sagda liste, solda buyuk canli onizleme, OK = tam ekran.
 * Goruntu: mevcut Node-RED "Kapi Kamerasi" HLS aktarmasi (/kapi/api/stream.m3u8?src=...&mp4), go2rtc'ye dokunulmaz.
 * TV'nin kendi oynaticisi (MediaPlayer) bu akisi acamadi (TS: hazira gecmiyor, fMP4: -1007),
 * bu yuzden Kapi sayfasindaki gibi WebView + hls.js kullanilir. WebView yalniz bu ekran acikken vardir;
 * ekrandan cikinca yok edilir (akis kapanir, bellek birakilir). Ayni anda tek akis.
 */
class KameraEkrani extends AltEkran {
    static final String TABAN = EvEkrani.TABAN;
    // src, gorunen ad, iHost priz adinda gecen
    static final String[][] KAM = {
        { "kapi", "Kapı", "DIŞ KAMERA" },
        { "ust_kat", "Üst Kat", "ÜST KAT KAMERA" },
        { "yatak_odasi", "Yatak Odası", "YATAK O. KAMERA" },
        { "cocuk_odasi", "Çocuk Odası", "ÇOCUK O. KAMERA" } };
    // Sonoff S-CAM listeden kaldirildi (2026-11-28, kullanici: acilmiyorsa kaldir; go2rtc'de akisi yok, iHost'ta cevrimdisi)

    private final String[] prizSeri = new String[KAM.length];
    private final Boolean[] prizAcik = new Boolean[KAM.length];   // null = bilinmiyor
    private final Boolean[] cevrimici = new Boolean[KAM.length];
    private final long[] acildi = new long[KAM.length];
    private final View[] satir = new View[KAM.length];

    private FrameLayout sahne;
    private WebView web;
    private TextView canli, adYazi, durum, ustBaslik;
    private int secili = 0, oynayan = -1;
    private boolean tamEkran = false;

    KameraEkrani(Ana a) { super(a); }

    @Override void kur() {
        // zemin: ana ekranin gecisli arka plani gorunur - 2026-12-06
        baslik(1, Ana.MAVI, "Kameralar", "OK = TAM EKRAN  ·  GERİ = ana ekran", Ana.SOL);
        ustBaslik = (TextView) getChildAt(2);

        sahne = new FrameLayout(a);
        sahne.setBackground(a.kutu(Color.argb(120, 8, 6, 20), 24, Ana.CIZGI));
        sahne.setClipToOutline(true);
        addView(sahne, a.yer(Ana.SOL, 176, 1180, 664));
        durum = a.yazi("", 28, Ana.SOLUK, Ana.NORMAL);
        durum.setGravity(Gravity.CENTER);
        durum.setSingleLine(false);
        FrameLayout.LayoutParams dl = new FrameLayout.LayoutParams(-2, -2);
        dl.gravity = Gravity.CENTER;
        sahne.addView(durum, dl);
        canli = a.yazi("", 18, Color.WHITE, Ana.ORTA);
        canli.setPadding(a.px(16), a.px(8), a.px(16), a.px(8));
        canli.setBackground(a.kutu(Color.argb(140, 0, 0, 0), 12, 0));
        android.text.SpannableString cs = new android.text.SpannableString("●  CANLI");
        cs.setSpan(new android.text.style.ForegroundColorSpan(Ana.KIRMIZI), 0, 1, 0);
        canli.setText(cs);
        canli.setVisibility(GONE);
        // Kameralar kendi tarih/saatini sol ustte yaziyor; CANLI rozeti sag ustte (ayri saat yok)
        FrameLayout.LayoutParams cl = new FrameLayout.LayoutParams(-2, -2);
        cl.gravity = Gravity.TOP | Gravity.RIGHT; cl.topMargin = a.px(24); cl.rightMargin = a.px(28);
        sahne.addView(canli, cl);
        adYazi = a.yazi("", 30, Color.WHITE, Ana.ORTA);
        adYazi.setShadowLayer(10 * a.o(), 0, 2 * a.o(), Color.BLACK);
        FrameLayout.LayoutParams al = new FrameLayout.LayoutParams(-2, -2);
        al.gravity = Gravity.BOTTOM | Gravity.LEFT; al.leftMargin = a.px(28); al.bottomMargin = a.px(24);
        sahne.addView(adYazi, al);

        LinearLayout liste = new LinearLayout(a);
        liste.setOrientation(LinearLayout.VERTICAL);
        liste.setClipChildren(false);
        addView(liste, a.yer(1316, 176, 1920 - 1316 - Ana.SOL, -2));
        for (int i = 0; i < KAM.length; i++) {
            satir[i] = satirKur(i);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, a.px(116));
            lp.bottomMargin = a.px(16);
            liste.addView(satir[i], lp);
        }
        ipucu(new String[][] { { "▲ ▼", "Kamera değiştir" }, { "OK", "Tam ekran" }, { "OK basılı tut", "Kamera prizi" }, { "GERİ", "Ana ekran (akış kapanır)" } }, Ana.SOL);
    }

    View satirKur(final int i) {
        final FrameLayout s = new FrameLayout(a);
        s.setFocusable(true);
        View kucuk = new View(a);
        kucuk.setBackground(a.kutu(Ana.CAM3, 12, 0));
        FrameLayout.LayoutParams kl = a.yer(24, 0, 120, 72);
        kl.gravity = Gravity.CENTER_VERTICAL | Gravity.LEFT; kl.topMargin = 0;
        s.addView(kucuk, kl);
        TextView ad = a.yazi(KAM[i][1], 23, Ana.YAZI, Ana.ORTA);
        ad.setTag("ad");
        s.addView(ad, a.yer(166, 30, -2, -2));
        TextView d = a.yazi("…", 17, Ana.SOLUK, Ana.NORMAL);
        d.setTag("durum");
        s.addView(d, a.yer(166, 66, -2, -2));
        s.setOnFocusChangeListener(new OnFocusChangeListener() {
            @Override public void onFocusChange(View v, boolean f) {
                if (f && secili != i) { secili = i; h.removeCallbacks(sec); h.postDelayed(sec, 500); }
                satirlariCiz();
            }
        });
        s.setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { tamEkranAc(); } });
        s.setOnLongClickListener(new OnLongClickListener() { @Override public boolean onLongClick(View v) { prizMenu(i); return true; } });
        return s;
    }

    private final Runnable sec = new Runnable() { @Override public void run() { oynat(secili); } };

    void satirlariCiz() {
        int sayi = 0, kapali = 0;
        for (int i = 0; i < KAM.length; i++) {
            View s = satir[i];
            boolean odak = s.isFocused(), sec = i == secili;
            s.setBackground(odak ? a.kutu(Color.WHITE, 20, 0) : sec ? a.kutu(Ana.CAM_SEC, 20, 0) : a.kutu(Ana.CAM1, 20, Ana.CIZGI));
            ((TextView) s.findViewWithTag("ad")).setTextColor(odak ? Color.rgb(17, 17, 17) : Ana.YAZI);
            TextView d = (TextView) s.findViewWithTag("durum");
            String t; int r;
            if (KAM[i][0] == null) { t = Boolean.TRUE.equals(cevrimici[i]) ? "Görüntü desteklenmiyor" : "Çevrimdışı"; r = Ana.COK_SOLUK; }
            else if (Boolean.FALSE.equals(prizAcik[i])) { t = "Kamera kapalı · basılı tut = aç"; r = Ana.COK_SOLUK; kapali++; }
            else if (i == oynayan) { t = "Çevrimiçi · izleniyor"; r = Ana.YESIL; sayi++; }
            else { t = prizAcik[i] == null ? "Durum okunuyor…" : "Açık"; r = Ana.SOLUK; if (prizAcik[i] != null) sayi++; }
            d.setText("●  " + t);
            d.setTextColor(odak ? Color.rgb(85, 85, 85) : r);
            s.setAlpha(KAM[i][0] == null || Boolean.FALSE.equals(prizAcik[i]) ? (odak ? 1f : 0.55f) : 1f);
        }
        ustBaslik.setText((sayi + " AÇIK  ·  " + kapali + " KAPALI  ·  OK = TAM EKRAN").toUpperCase(EvEkrani.TR));
    }

    /** Kontrol merkezindeki "Dis Kamera" kartindan: kapi kamerasi dogrudan tam ekran; GERI ana ekrana doner. */
    boolean dogrudanDis = false;

    @Override void basla() {
        if (dogrudanDis) secili = 0;
        satirlariCiz();
        satir[secili].requestFocus();
        h.post(prizDongu);
        oynat(secili);
        if (dogrudanDis) tamEkranAc();
    }

    @Override void duraklat() {
        super.duraklat();
        durdur();
        webYokEt();
    }

    @Override void kapat() {
        durdur();
        webYokEt();
        if (tamEkran) tamEkranKapat();
        dogrudanDis = false;
        super.kapat();
    }

    // ------------------------------------------------------------ oynatma (WebView + hls.js)
    static final String SAYFA = "<!doctype html><html><head><meta name=viewport content='width=device-width'>"
        + "<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;background:#000}</style></head>"
        + "<body><video id=v muted autoplay playsinline></video>"
        + "<script src='https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js'></script><script>"
        // Once HD (<ad>_hd, go2rtc'ye kullanici ekledi), acilmazsa SD; HD basarisiz olan kamera 10 dk SD'de kalir
        + "var v=document.getElementById('v'),hls=null,src=null,akan=null,son=-1,tak=0,bildirildi=false,hdYok={};"
        // 2026-12-05: once WebRTC (go2rtc, <1 sn gecikme, yeniden baglanirken siyah yok), olmazsa HLS
        + "var pc=null,rtcYok={},rtcOk={};"
        + "function rtcKayit(m){try{if(window.TV)TV.kayit(m)}catch(e){}}"
        + "function rtcKapat(){if(pc){try{pc.close()}catch(e){}pc=null}}"
        + "function ac(s){"
        + "if(!s){rtcKapat();hlsAc(null);return}"
        + "if(rtcYok[s]||!window.RTCPeerConnection){rtcKapat();hlsAc(s);return}"
        + "src=s;if(hls){try{hls.destroy()}catch(e){}hls=null}"
        + "if(window.akan!==undefined)akan=s;"
        + "var p=new RTCPeerConnection({iceServers:[]}),bitti=false,eski=pc;"
        + "p.addTransceiver('video',{direction:'recvonly'});"
        + "var z=setTimeout(function(){hata('zaman')},12000);"
        + "function hata(n){if(bitti)return;bitti=true;clearTimeout(z);try{p.close()}catch(e){}"
        + "if(src!==s)return;rtcKayit(s+' webrtc olmadi '+n);"
        + "if(rtcOk[s]){setTimeout(function(){if(src===s)ac(s)},2000);return}"
        + "rtcYok[s]=1;rtcKapat();hlsAc(s)}"
        + "p.ontrack=function(e){var st=e.streams&&e.streams[0]?e.streams[0]:new MediaStream([e.track]);"
        + "var g=document.createElement('video');g.muted=true;g.playsInline=true;g.srcObject=st;"
        + "var go=function(){if(bitti||src!==s){if(!bitti){bitti=true;clearTimeout(z)}try{p.close()}catch(q){}return}"
        + "bitti=true;clearTimeout(z);pc=p;rtcOk[s]=1;v.removeAttribute('src');v.srcObject=st;bildirildi=false;oyna();son=-1;tak=0;"
        + "if(eski&&eski!==p)setTimeout(function(){try{eski.close()}catch(q){}},300);g.srcObject=null;rtcKayit(s+' webrtc')};"
        + "if('requestVideoFrameCallback' in g){g.requestVideoFrameCallback(go)}else{g.onloadeddata=go}"
        + "var pp=g.play();if(pp&&pp.catch)pp.catch(function(){})};"
        + "p.onconnectionstatechange=function(){if(p.connectionState==='failed'&&pc===p){pc=null;if(src===s)ac(s)}};"
        + "p.createOffer().then(function(o){return p.setLocalDescription(o)}).then(function(){return new Promise(function(r){"
        + "if(p.iceGatheringState==='complete')return r();var t=setTimeout(r,1500);"
        + "p.onicegatheringstatechange=function(){if(p.iceGatheringState==='complete'){clearTimeout(t);r()}}})})"
        + ".then(function(){return fetch('/kapi/api/webrtc?src='+s,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'offer',sdp:p.localDescription.sdp})})})"
        + ".then(function(r){if(!r.ok)throw new Error('http '+r.status);return r.text()})"
        + ".then(function(t){var d;try{d=JSON.parse(t).sdp}catch(e){d=t}if(!d||d.indexOf('v=0')<0)throw new Error('cevap');return p.setRemoteDescription({type:'answer',sdp:d})})"
        + ".catch(function(e){hata(e&&e.message)})}"
        + "function hlsAc(s){v.srcObject=null;src=s;bildirildi=false;if(hls){try{hls.destroy()}catch(e){}hls=null}v.removeAttribute('src');v.load();if(!s)return;"
        + "var hd=!hdYok[s]&&!(window.TV&&TV.hdYok(s));akan=hd?s+'_hd':s;"
        + "var u='/kapi/api/stream.m3u8?src='+akan+'&mp4&_='+Date.now();"
        // go2rtc HLS listesinde yalniz 3 parca var (0,5 sn): canlidan 2 parca geride (kapi sayfasindaki gibi),
        // 4 parca denendi -> listeye sigmadi, acilmadi. Takilmada kucuk atlama ile toparla.
        + "if(window.Hls&&Hls.isSupported()){hls=new Hls({liveSyncDurationCount:2,liveMaxLatencyDurationCount:5,"
        + "maxBufferLength:6,backBufferLength:2,nudgeMaxRetry:10,highBufferWatchdogPeriod:1,enableWorker:true,lowLatencyMode:false,"
        // H.265 kameralarda go2rtc ilk init.mp4'u ~3 sn hazirlayamayip 404 veriyor; hls.js 404'u varsayilan olarak
        // tekrar denemiyor -> 404 dahil her hatada ayni oturumda tekrar dene
        + "fragLoadPolicy:{default:{maxTimeToFirstByteMs:15000,maxLoadTimeMs:30000,"
        + "timeoutRetry:{maxNumRetry:6,retryDelayMs:500,maxRetryDelayMs:2000},"
        + "errorRetry:{maxNumRetry:20,retryDelayMs:700,maxRetryDelayMs:2000,shouldRetry:function(c,n){return n<(hd?12:20)}}}},"
        + "playlistLoadPolicy:{default:{maxTimeToFirstByteMs:10000,maxLoadTimeMs:20000,"
        + "timeoutRetry:{maxNumRetry:4,retryDelayMs:500,maxRetryDelayMs:2000},"
        + "errorRetry:{maxNumRetry:8,retryDelayMs:700,maxRetryDelayMs:2000,shouldRetry:function(c,n){return n<8}}}}});"
        + "hls.on(Hls.Events.ERROR,function(e,x){TV.kayit('hls '+x.type+' '+x.details+(x.fatal?' FATAL':''));"
        + "if(x.fatal){if(x.type==='mediaError'&&!x.kurtarildi){x.kurtarildi=1;try{hls.recoverMediaError();return}catch(q){}}"
        + "if(hd&&src===s){hdYok[s]=1;TV.hdBasarisiz(s);ac(s);return}"
        + "TV.durum('hata|'+x.details+' '+(x.response?x.response.code:'')+' '+(x.frag?(x.frag.relurl||'').slice(0,24):'')+' '+(x.error?String(x.error).slice(0,60):''));setTimeout(function(){if(src===s)ac(s)},3000)}});"
        + "hls.loadSource(u);hls.attachMedia(v)}else{TV.durum('hlsyok')}"
        + "oyna();son=-1;tak=0}"
        + "function oyna(){v.muted=true;var p=v.play();if(p&&p.catch)p.catch(function(){})}"
        + "v.addEventListener('playing',function(){if(!bildirildi){bildirildi=true;TV.durum('oynuyor|'+(akan&&akan.slice(-3)==='_hd'?'HD':'SD'));TV.kayit(src+' oynuyor '+v.videoWidth+'x'+v.videoHeight)}});"
        + "v.addEventListener('waiting',function(){TV.kayit(src+' bekliyor (tampon)')});"
        + "setInterval(function(){if(!src)return;if(v.paused)oyna();"
        + "if(v.currentTime===son){if(++tak>=3){TV.durum('takildi');ac(src)}}else{tak=0;son=v.currentTime}"
        + "if(v.buffered.length){var e=v.buffered.end(v.buffered.length-1);if(e-v.currentTime>6)v.currentTime=e-1}},5000);"
        + "</script></body></html>";

    void webKur() {
        if (web != null) return;
        web = new WebView(a);
        web.setFocusable(false);
        web.setBackgroundColor(Color.BLACK);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        // hls.js (CDN) onbellekten gelsin: her acilista ~140 KB yeniden inmesin. Kamera listeleri zaten
        // 'cache-control: no-store' + adres sonunda zaman damgasi ile geliyor, onbellege alinmaz.
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Kopru(), "TV");
        sahne.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
        sayfaHazir = false;
        web.setWebViewClient(new android.webkit.WebViewClient() {
            @Override public void onPageFinished(WebView v, String u) {
                sayfaHazir = true;
                if (bekleyenSrc != null) { js("ac('" + bekleyenSrc + "')"); bekleyenSrc = null; }
            }
        });
        web.loadDataWithBaseURL(TABAN + "/", SAYFA, "text/html", "utf-8", null);
    }

    private boolean sayfaHazir = false;
    private String bekleyenSrc;

    void js(String k) { if (web != null) web.evaluateJavascript(k, null); }

    void webYokEt() {
        if (web == null) return;
        try {
            web.evaluateJavascript("ac(null)", null);
            sahne.removeView(web);
            web.loadUrl("about:blank");
            web.destroy();
        } catch (Exception e) { }
        web = null;
    }

    /** HD'si acilmayan kameralar: 30 dk dogrudan SD (kapi kamerasi eskisi gibi hizli acilsin). Uygulama acik kaldikca saklanir. */
    static final java.util.Map<String, Long> HD_YOK = new java.util.HashMap<>();

    class Kopru {
        @JavascriptInterface public void kayit(String s) { android.util.Log.i("SSTVKamera", s); }
        @JavascriptInterface public boolean hdYok(String s) {
            synchronized (HD_YOK) { Long t = HD_YOK.get(s); return t != null && System.currentTimeMillis() - t < 30 * 60000; }
        }
        @JavascriptInterface public void hdBasarisiz(String s) {
            synchronized (HD_YOK) { HD_YOK.put(s, System.currentTimeMillis()); }
            android.util.Log.i("SSTVKamera", s + " HD yok -> SD");
        }
        @JavascriptInterface public void durum(final String d) {
            post(new Runnable() {
                @Override public void run() {
                    if (d.startsWith("oynuyor")) {
                        durum.setText("");
                        String k = d.length() > 8 ? "  ·  " + d.substring(8) : "";
                        android.text.SpannableString cs = new android.text.SpannableString("●  CANLI" + k);
                        cs.setSpan(new android.text.style.ForegroundColorSpan(Ana.KIRMIZI), 0, 1, 0);
                        canli.setText(cs);
                        canli.setVisibility(VISIBLE);
                    }
                    else if (d.startsWith("hata")) {
                        canli.setVisibility(GONE);
                        String neden = d.length() > 5 ? d.substring(5) : "";
                        android.util.Log.i("SSTVKamera", "hata " + neden);
                        // init.mp4 404 = go2rtc kameradan baslangic verisi alamadi (cogunlukla kamera Wi-Fi'i)
                        durum.setText(neden.contains("init.mp4") ? "Kamera görüntü göndermiyor, yeniden deneniyor…\n(kameranın Wi-Fi sinyali zayıf olabilir)"
                            : "Görüntü alınamadı, yeniden deneniyor…");
                    }
                    else if (d.equals("takildi")) { canli.setVisibility(GONE); durum.setText("Görüntü takıldı, yeniden bağlanıyor…"); }
                    else if (d.equals("hlsyok")) durum.setText("Oynatıcı yüklenemedi (internet?)");
                }
            });
        }
    }

    void oynat(int i) {
        durdur();
        adYazi.setText(KAM[i][1] + " Kamerası");
        if (KAM[i][0] == null) { durum.setText(Boolean.TRUE.equals(cevrimici[i]) ? "Bu kameranın görüntüsü\nmevcut sistemden alınamıyor" : "Kamera çevrimdışı"); return; }
        if (Boolean.FALSE.equals(prizAcik[i])) { durum.setText("Kamera kapalı\nAçmak için OK'a basılı tutun"); return; }
        durum.setText(System.currentTimeMillis() - acildi[i] < 45000 ? "Kamera açılıyor…\n(yaklaşık 40 sn)" : "Bağlanıyor…");
        oynayan = i;
        satirlariCiz();
        webKur();
        if (sayfaHazir) js("ac('" + KAM[i][0] + "')"); else bekleyenSrc = KAM[i][0];
    }

    void durdur() {
        canli.setVisibility(GONE);
        bekleyenSrc = null;
        if (oynayan >= 0 && sayfaHazir) js("ac(null)");
        oynayan = -1;
    }

    // ------------------------------------------------------------ tam ekran
    void tamEkranAc() {
        if (tamEkran) return;
        tamEkran = true;
        sahne.setLayoutParams(new FrameLayout.LayoutParams(-1, -1));
        sahne.setBackgroundColor(Color.BLACK);
        sahne.bringToFront();
        sahne.setFocusable(true);
        sahne.requestFocus();
    }

    void tamEkranKapat() {
        tamEkran = false;
        satir[secili].requestFocus();
        sahne.setLayoutParams(a.yer(Ana.SOL, 176, 1180, 664));
        sahne.setBackground(a.kutu(Color.argb(120, 8, 6, 20), 24, Ana.CIZGI));
        sahne.setFocusable(false);
        satir[secili].requestFocus();
    }

    @Override boolean geri() {
        if (tamEkran && !dogrudanDis) { tamEkranKapat(); return true; }
        return false; // dogrudan acildiysa GERI = ana ekran
    }

    /** Tam ekranda yukari/asagi kamera degistirir. */
    boolean tus(KeyEvent e) {
        if (!tamEkran || e.getAction() != KeyEvent.ACTION_DOWN) return false;
        int k = e.getKeyCode();
        if (k == KeyEvent.KEYCODE_DPAD_UP || k == KeyEvent.KEYCODE_DPAD_DOWN) {
            secili = (secili + (k == KeyEvent.KEYCODE_DPAD_DOWN ? 1 : KAM.length - 1)) % KAM.length;
            oynat(secili);
            return true;
        }
        return k == KeyEvent.KEYCODE_DPAD_LEFT || k == KeyEvent.KEYCODE_DPAD_RIGHT || k == KeyEvent.KEYCODE_DPAD_CENTER;
    }

    // ------------------------------------------------------------ prizler
    private final Runnable prizDongu = new Runnable() {
        @Override public void run() { prizOku(); h.postDelayed(this, 5000); }
    };

    void prizOku() {
        istek("GET", TABAN + "/panel/api/devices", null, new Sonuc() {
            @Override public void geldi(String g) {
                if (g == null || getVisibility() != VISIBLE) return;
                try {
                    JSONArray l = new JSONObject(g).getJSONObject("data").getJSONArray("device_list");
                    for (int i = 0; i < l.length(); i++) {
                        JSONObject d = l.getJSONObject(i);
                        String ad = d.optString("name");
                        for (int k = 0; k < KAM.length; k++) {
                            // "ÜST KAT KAMERA" (priz) ile "ÜST KAT KAMERASI" (kamera kaydi) karismasin: ad tam bu sozle bitmeli
                            if (!ad.trim().endsWith(KAM[k][2])) continue;
                            if (KAM[k][0] == null) { cevrimici[k] = d.optBoolean("online"); continue; }
                            JSONObject st = d.optJSONObject("state");
                            JSONObject p = st == null ? null : st.optJSONObject("power");
                            prizSeri[k] = d.optString("serial_number");
                            Boolean eski = prizAcik[k];
                            prizAcik[k] = p != null && "on".equals(p.optString("powerState")) && d.optBoolean("online", true);
                            if (k == secili && eski != null && !eski.equals(prizAcik[k])) {
                                if (prizAcik[k]) acildi[k] = System.currentTimeMillis();
                                oynat(k);
                            } else if (k == secili && eski == null && !prizAcik[k]) oynat(k);
                        }
                    }
                    satirlariCiz();
                } catch (Exception e) { }
            }
        });
    }

    void prizMenu(final int i) {
        if (KAM[i][0] == null || prizSeri[i] == null || prizAcik[i] == null) { bildir("Bu kameranın prizi kontrol edilemiyor"); return; }
        final boolean ac = !prizAcik[i];
        onayla(KAM[i][1] + " kamerası", KAM[i][1] + " kamerasının prizi " + (ac ? "açılsın mı?" : "kapatılsın mı?"), ac ? "Aç" : "Kapat", new Runnable() {
            @Override public void run() {
                String govde = "{\"state\":{\"power\":{\"powerState\":\"" + (ac ? "on" : "off") + "\"}}}";
                istek("PUT", TABAN + "/panel/api/devices/" + prizSeri[i], govde, new Sonuc() {
                    @Override public void geldi(String g) {
                        boolean ok = false;
                        try { ok = new JSONObject(g).optInt("error", -1) == 0; } catch (Exception e) { }
                        if (!ok) { bildir("Komut gitmedi"); return; }
                        prizAcik[i] = ac;
                        if (ac) acildi[i] = System.currentTimeMillis();
                        bildir(KAM[i][1] + " kamerası " + (ac ? "açıldı, görüntü ~40 sn içinde gelir" : "kapatıldı"));
                        if (i == secili) oynat(i);
                        satirlariCiz();
                    }
                });
            }
        });
    }
}
