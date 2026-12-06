package com.karademir.smarttv;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.os.Debug;
import android.os.Environment;
import android.os.Handler;
import android.os.StatFs;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * SONER SMART TV - ana ekran (Asama 3).
 * Olculer 1920x1080'e gore yazildi; ekran boyutuna gore olceklenir.
 * Kutuphane yok, WebView yok. Ekran gorunurken: saat (sistem), durum 10 sn'de bir,
 * ev ozeti 60 sn'de bir, hava 15 dk'da bir. Ekran gizlenince hepsi durur.
 */
public class Ana extends Activity {

    // ------------------------------------------------------------------ renkler
    static final int ZEMIN = Color.rgb(11, 11, 13), KAT1 = Color.rgb(20, 20, 23), KAT2 = Color.rgb(28, 28, 33),
        KAT3 = Color.rgb(38, 38, 44), YAZI = Color.rgb(242, 242, 244), SOLUK = Color.rgb(154, 154, 163),
        COK_SOLUK = Color.rgb(94, 94, 102), VURGU = Color.rgb(255, 159, 46), YESIL = Color.rgb(52, 211, 153),
        KIRMIZI = Color.rgb(255, 90, 90), MAVI = Color.rgb(90, 169, 255), MOR = Color.rgb(192, 132, 252);
    static final int CIZGI = Color.argb(28, 255, 255, 255);
    // Ana ekran renkli zeminde yari saydam kutular (2026-12-06)
    static final int CAM1 = Color.argb(30, 255, 255, 255), CAM3 = Color.argb(34, 255, 255, 255);

    static final Typeface INCE = Typeface.create("sans-serif-light", Typeface.NORMAL);
    static final Typeface NORMAL = Typeface.create("sans-serif", Typeface.NORMAL);
    static final Typeface ORTA = Typeface.create("sans-serif-medium", Typeface.NORMAL);
    static final Typeface KALIN = Typeface.create("sans-serif", Typeface.BOLD);

    /** Varsayilan uygulama sirasi; listede olmayanlar sona (ada gore). */
    static final List<String> SIRA = Arrays.asList(
        "com.netflix.ninja", "com.google.android.youtube.tv", "com.amazon.amazonvideo.livingroom",
        "com.disney.disneyplus", "com.wbd.stream", "com.hbo.hbonow", "com.spotify.tv.android",
        "com.google.android.youtube.tvmusic", "com.ottplay.ottplay", "com.tcl.tv", "de.fitzood.radio.tv",
        "com.android.vending", "com.android.tv.settings");
    static final List<String> GIZLI = Arrays.asList(
        "com.karademir.smarttv", "com.karademir.anaekran", "me.efesser.flauncher", "com.tcl.suspension",
        "com.tcl.waterfall.overseas");   // TCL Channel (kaldirildi; geri gelirse de gorunmesin)

    static final String EV_API = "http://192.168.1.112:1880/panel/api/devices";
    static final int SOL = 96;

    private float o = 1f;
    private FrameLayout kok, ana, ayarEkrani;
    private View geceKatman;
    private final Handler h = new Handler();
    private SharedPreferences ayar;

    // ana ekran parcalari
    private LinearLayout uygSatir;
    private TextView selam, evOzet, sonYazi, internetYazi, sistemYazi, havaSimge, havaDerece, havaYazi;
    private Nokta internetNokta;
    private WifiSimge wifiSimge;
    private View disli;
    private final List<View> kontrolKartlari = new ArrayList<>();
    private final Map<String, String> etiketler = new HashMap<>();

    // ------------------------------------------------------------------ yasam dongusu
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        o = getResources().getDisplayMetrics().widthPixels / 1920f;
        ayar = getSharedPreferences("sstv", MODE_PRIVATE);
        getWindow().setBackgroundDrawable(null);

        kok = new FrameLayout(this);
        kok.addView(new ArkaPlan(this), new FrameLayout.LayoutParams(-1, -1));
        ana = new FrameLayout(this);
        ana.setClipChildren(false);
        kok.addView(ana, new FrameLayout.LayoutParams(-1, -1));
        anaEkraniKur();
        geceKatman = new View(this);
        geceKatman.setBackgroundColor(Color.argb(110, 0, 0, 0));
        geceKatman.setVisibility(View.GONE);
        kok.addView(geceKatman, new FrameLayout.LayoutParams(-1, -1));
        setContentView(kok);
        uygulamalariCiz(null);

        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_PACKAGE_ADDED);
        f.addAction(Intent.ACTION_PACKAGE_REMOVED);
        f.addAction(Intent.ACTION_PACKAGE_CHANGED);
        f.addDataScheme("package");
        registerReceiver(paketDinleyici, f);
        ekranIstegi(getIntent());
    }

    private boolean listeEskidi = false;
    private final BroadcastReceiver paketDinleyici = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { listeEskidi = true; }
    };

    @Override protected void onResume() {
        super.onResume();
        onde = true;
        if (listeEskidi) { listeEskidi = false; uygulamalariCiz(odaktakiPaket()); }
        sonKullanilanYaz();
        selamYaz();
        h.removeCallbacksAndMessages(null);
        h.post(durumDongu);
        h.post(evDongu);
        long gecen = System.currentTimeMillis() - havaZaman;
        h.postDelayed(havaDongu, gecen > 15 * 60000 ? 0 : 15 * 60000 - gecen);
        if (acikAlt != null) acikAlt.basla();
        disCanliBaslat();
    }

    @Override protected void onPause() {
        onde = false;
        h.removeCallbacksAndMessages(null);
        if (acikAlt != null) acikAlt.duraklat();
        disCanliDurdur();
        super.onPause();
    }

    @Override protected void onDestroy() {
        try { unregisterReceiver(paketDinleyici); } catch (Exception e) { }
        super.onDestroy();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        // TCL Home ikinci kez: Akilli Ev zaten ondeyse ana ekrana don (ekranIstegi'ni atla)
        boolean evOnde = hasWindowFocus() && acikAlt != null && acikAlt == ev;
        // Home'a basilinca hep ana ekrana don
        if (ayarEkrani != null && ayarEkrani.getVisibility() == View.VISIBLE) ayarKapat();
        altKapat();
        if (evOnde && i != null) i.removeExtra("ekran");
        ekranIstegi(i);
    }
    private boolean onde = false;

    /** Kumandadan (EvTusu) "ekran=ev" ile gelinirse Akilli Ev menusunu ac. */
    private void ekranIstegi(Intent i) {
        if (i == null || !"ev".equals(i.getStringExtra("ekran"))) return;
        i.removeExtra("ekran");
        kok.post(new Runnable() { @Override public void run() {
            if (ayarEkrani != null && ayarEkrani.getVisibility() == View.VISIBLE) ayarKapat();
            if (acikAlt != null && acikAlt == ev) return;
            altKapat();
            if (ev == null) ev = new EvEkrani(Ana.this);
            altAc(ev);
        } });
    }

    // ------------------------------------------------------------------ alt ekranlar (Akilli Ev, Senaryolar)
    private EvEkrani ev;
    private SahneEkrani sahne;
    private KameraEkrani kamera;

    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        if (acikAlt == kamera && kamera != null && kamera.tus(e)) return true;
        return super.dispatchKeyEvent(e);
    }
    private AltEkran acikAlt;
    private View altOncesi;

    void altAc(AltEkran e) {
        altOncesi = getCurrentFocus();
        disCanliDurdur();
        if (e.getParent() == null) kok.addView(e, kok.indexOfChild(geceKatman), new FrameLayout.LayoutParams(-1, -1));
        ana.setVisibility(View.GONE);
        acikAlt = e;
        e.ac();
    }

    void altKapat() {
        if (acikAlt == null) return;
        acikAlt.kapat();
        acikAlt = null;
        ana.setVisibility(View.VISIBLE);
        if (altOncesi != null) altOncesi.requestFocus();
        h.removeCallbacks(evDongu);
        h.post(evDongu); // ana ekrandaki ev ozetini hemen tazele
        disCanliBaslat();
    }

    // ------------------------------------------------------------------ yardimcilar
    float o() { return o; }

    int px(float v) { return Math.round(v * o); }

    FrameLayout.LayoutParams yer(int x, int y, int en, int boy) {
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(en < 0 ? en : px(en), boy < 0 ? boy : px(boy));
        lp.leftMargin = px(x); lp.topMargin = px(y);
        return lp;
    }

    FrameLayout.LayoutParams sagdan(int sag, int y, int en, int boy) {
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(en < 0 ? en : px(en), boy < 0 ? boy : px(boy));
        lp.gravity = Gravity.TOP | Gravity.RIGHT; lp.rightMargin = px(sag); lp.topMargin = px(y);
        return lp;
    }

    TextView yazi(CharSequence s, float boyut, int renk, Typeface tip) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextColor(renk);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, boyut * o);
        t.setTypeface(tip); t.setIncludeFontPadding(false); t.setSingleLine(true);
        return t;
    }

    GradientDrawable kutu(int renk, float kose, int cizgiRenk) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(renk); g.setCornerRadius(kose * o);
        if (cizgiRenk != 0) g.setStroke(Math.max(1, px(1)), cizgiRenk);
        return g;
    }

    void baslat(Intent i) {
        try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (Exception e) { Toast.makeText(this, "Açılamadı", Toast.LENGTH_SHORT).show(); }
    }

    void yakinda(String ne) { Toast.makeText(this, ne + " sonraki aşamada eklenecek", Toast.LENGTH_SHORT).show(); }

    /** Odaklaninca beyaz cerceve + buyume. */
    void odakCerceve(final View v, final float kose, final float olcek) {
        final GradientDrawable c = new GradientDrawable();
        c.setColor(Color.TRANSPARENT); c.setCornerRadius(kose * o);
        c.setStroke(px(5), Color.WHITE);
        v.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override public void onFocusChange(View x, boolean f) {
                x.setForeground(f ? c : null);
                x.animate().scaleX(f ? olcek : 1f).scaleY(f ? olcek : 1f).translationZ(f ? 20 * o : 0).setDuration(140).start();
            }
        });
    }

    // ------------------------------------------------------------------ ana ekran
    private void anaEkraniKur() {
        // Logo
        ana.addView(new Logo(this), yer(SOL, 58, 64, 64));
        TextView ad = yazi("", 30, YAZI, KALIN);
        android.text.SpannableStringBuilder sb = new android.text.SpannableStringBuilder("SONER  AKILLI TV");
        sb.setSpan(new android.text.style.ForegroundColorSpan(SOLUK), 7, 16, 0);
        sb.setSpan(new android.text.style.StyleSpan(Typeface.NORMAL), 7, 16, 0);
        ad.setText(sb);
        ad.setLetterSpacing(0.2f);
        ana.addView(ad, yer(SOL + 84, 64, -2, -2));
        TextView alt = yazi("OTURMA ODASI", 15, COK_SOLUK, NORMAL);
        alt.setLetterSpacing(0.2f);
        ana.addView(alt, yer(SOL + 85, 104, -2, -2));

        // Sag ust: [internet] [sistem] [disli]   saat/tarih
        TextClock saat = new TextClock(this);
        saat.setFormat24Hour("HH:mm"); saat.setFormat12Hour("HH:mm");
        saat.setTextColor(YAZI); saat.setTextSize(TypedValue.COMPLEX_UNIT_PX, 54 * o);
        saat.setTypeface(INCE); saat.setIncludeFontPadding(false); saat.setGravity(Gravity.RIGHT);
        ana.addView(saat, sagdan(SOL, 52, 220, -2));
        TextClock tarih = new TextClock(this);
        tarih.setFormat24Hour("EEEE, d MMMM"); tarih.setFormat12Hour("EEEE, d MMMM");
        tarih.setTextColor(SOLUK); tarih.setTextSize(TypedValue.COMPLEX_UNIT_PX, 18 * o);
        tarih.setTypeface(NORMAL); tarih.setIncludeFontPadding(false); tarih.setGravity(Gravity.CENTER_HORIZONTAL);
        ana.addView(tarih, sagdan(SOL + 64 - 150, 116, 300, -2)); // saat yaziyla (~128 px) ayni orta cizgide

        // Saatin solunda Wi-Fi simgesi (2026-12-06)
        wifiSimge = new WifiSimge(this);
        ana.addView(wifiSimge, sagdan(SOL + 128 + 16, 50, 58, 58)); // gorunen yukseklik = saat rakamlari (~62-104)

        LinearLayout sag = new LinearLayout(this);
        sag.setOrientation(LinearLayout.HORIZONTAL);
        sag.setGravity(Gravity.CENTER_VERTICAL);
        sag.setClipChildren(false);
        ana.addView(sag, sagdan(SOL + 220 + 22, 66, -2, 52));

        LinearLayout ih = hap();
        internetNokta = new Nokta(this);
        ih.addView(internetNokta, new LinearLayout.LayoutParams(px(10), px(10)));
        internetYazi = yazi("İnternet …", 20, SOLUK, NORMAL);
        LinearLayout.LayoutParams il = new LinearLayout.LayoutParams(-2, -2); il.leftMargin = px(12);
        ih.addView(internetYazi, il);
        sag.addView(ih, new LinearLayout.LayoutParams(-2, px(52)));

        LinearLayout sh = hap();
        sistemYazi = yazi("Sistem …", 20, SOLUK, NORMAL);
        sh.addView(sistemYazi);
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(-2, px(52)); sl.leftMargin = px(22);
        sag.addView(sh, sl);

        disli = new Disli(this);
        disli.setFocusable(true);
        disli.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { ayarAc(); } });
        odakCerceve(disli, 26, 1.12f);
        LinearLayout.LayoutParams dl = new LinearLayout.LayoutParams(px(52), px(52)); dl.leftMargin = px(22);
        sag.addView(disli, dl);

        // Karsilama + ev ozeti
        selam = yazi("", 58, YAZI, INCE);
        ana.addView(selam, yer(SOL - 3, 160, -2, -2));
        evOzet = yazi("Ev bilgisi alınıyor…", 23, SOLUK, NORMAL);
        ana.addView(evOzet, yer(SOL, 238, -2, -2));

        // Hava (sagda)
        LinearLayout hv = new LinearLayout(this);
        hv.setGravity(Gravity.CENTER_VERTICAL);
        havaSimge = yazi("", 46, YAZI, NORMAL);
        hv.addView(havaSimge);
        havaDerece = yazi("--°", 56, YAZI, INCE);
        LinearLayout.LayoutParams hl = new LinearLayout.LayoutParams(-2, -2); hl.leftMargin = px(18);
        hv.addView(havaDerece, hl);
        havaYazi = yazi("", 22, SOLUK, NORMAL);
        havaYazi.setSingleLine(false); havaYazi.setMaxLines(2); havaYazi.setLineSpacing(px(4), 1f);
        LinearLayout.LayoutParams hy = new LinearLayout.LayoutParams(-2, -2); hy.leftMargin = px(20);
        hv.addView(havaYazi, hy);
        ana.addView(hv, sagdan(SOL, 170, -2, 80));

        // TV kanallari (uygulamalarin ustunde)
        ana.addView(bolum("TV KANALLARI"), yer(SOL, 296, -2, -2));
        TextView kipucu = yazi("OK = Canlı TV  ·  OK'a basılı tut = sırala", 18, COK_SOLUK, NORMAL);
        ana.addView(kipucu, yer(SOL + 290, 298, -2, -2));
        kanalSatir = yatayKaydirici(126, 330);

        // Uygulamalar
        ana.addView(bolum("UYGULAMALAR"), yer(SOL, 496, -2, -2));
        TextView ipucu = yazi("◀ ▶ ile kayar  ·  OK'a basılı tut = sırala", 18, COK_SOLUK, NORMAL);
        ana.addView(ipucu, yer(SOL + 290, 498, -2, -2));
        uygSatir = yatayKaydirici(148, 530);

        sonYazi = yazi("", 19, COK_SOLUK, NORMAL);
        sonYazi.setGravity(Gravity.RIGHT);
        ana.addView(sonYazi, sagdan(SOL, 500, 900, -2));

        // Kontrol merkezi
        ana.addView(bolum("KONTROL MERKEZİ"), yer(SOL, 724, -2, -2));
        String[][] kartlar = {
            { "Akıllı Ev", "Işıklar · prizler · sensörler" },
            { "Kameralar", "Canlı görüntü" },
            { "Senaryolar", "Tek tuşla" },
            { "Hızlı Ayarlar", "Uyku · Gece görünümü" },
            { "Sistem", "RAM · Ağ · Sürüm" },
            { "Dış Kamera", "Kapı · canlı görüntü" } };
        int[] renk = { VURGU, MAVI, MOR, YESIL, Color.rgb(220, 220, 220), KIRMIZI };
        int[] tur = { 0, 1, 2, 3, 4, 1 };
        int en = (1920 - 2 * SOL - 5 * 28) / 6;
        for (int i = 0; i < 6; i++) {
            final int no = i;
            View k = i == 5 ? disKartKur() : kontrolKart(tur[i], renk[i], kartlar[i][0], kartlar[i][1]);
            k.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    if (no == 0) { if (ev == null) ev = new EvEkrani(Ana.this); altAc(ev); }
                    else if (no == 1) { if (kamera == null) kamera = new KameraEkrani(Ana.this); altAc(kamera); }
                    else if (no == 5) { if (kamera == null) kamera = new KameraEkrani(Ana.this); kamera.dogrudanDis = true; altAc(kamera); }
                    else if (no == 2) { if (sahne == null) sahne = new SahneEkrani(Ana.this); altAc(sahne); }
                    else ayarAc();
                }
            });
            ana.addView(k, yer(SOL + i * (en + 28), 764, en, 160));
            kontrolKartlari.add(k);
        }
        kanallariCiz(null);
    }

    /** Sola dayali, saga kayan kart satiri (ustu 'y'de, kart boyu 'boy'). */
    LinearLayout yatayKaydirici(int boy, int y) {
        HorizontalScrollView kay = new HorizontalScrollView(this);
        kay.setHorizontalScrollBarEnabled(false);
        kay.setOverScrollMode(View.OVER_SCROLL_NEVER);
        kay.setClipChildren(false); kay.setClipToPadding(false);
        kay.setFocusable(false);
        kay.setPadding(px(SOL), px(22), px(SOL), px(22));
        kay.setSmoothScrollingEnabled(true);
        LinearLayout satir = new LinearLayout(this);
        satir.setOrientation(LinearLayout.HORIZONTAL);
        satir.setClipChildren(false);
        kay.addView(satir, new FrameLayout.LayoutParams(-2, px(boy)));
        ana.addView(kay, yer(0, y - 22, -1, boy + 44));
        return satir;
    }

    // ------------------------------------------------------------------ TV kanallari
    // Uydu/anten kanallari TCL'nin kapali veritabaninda; okunamadigi icin sabit liste.
    // OK -> Canli TV (TCL TV uygulamasi). Belirli kanala dogrudan gecis TCL'de desteklenmiyor.
    // id, ad, logo dosyasi (assets/kanal, yoksa yazili logo), zemin, yazi rengi
    static final String[][] KANALLAR = {
        { "trt1", "TRT 1", "trt1.png", "#ffffff", "" },
        { "atv", "ATV", "atv.png", "#ffffff", "" },
        { "show", "Show TV", "show.png", "#ffffff", "" },
        { "star", "Star TV", "star.png", "#ffffff", "" },
        { "kanald", "Kanal D", null, "#ffffff", "#1d3f8f" },
        { "now", "NOW", null, "#ffffff", "#111111" },
        { "tv8", "TV8", "tv8.png", "#ffffff", "" },
        { "trthaber", "TRT HABER", null, "#c8102e", "#ffffff" },
        { "haberturk", "Habertürk", "haberturk.png", "#ffffff", "" },
        { "trtspor", "TRT SPOR", null, "#0d6b3b", "#ffffff" } };

    private LinearLayout kanalSatir;

    void kanallariCiz(String odakId) {
        kanalSatir.removeAllViews();
        List<String[]> l = new ArrayList<>(Arrays.asList(KANALLAR));
        final List<String> ozel = new ArrayList<>(Arrays.asList(ayar.getString("kanalSira", "").split(",")));
        java.util.Collections.sort(l, new java.util.Comparator<String[]>() {
            int s(String id) { int i = ozel.indexOf(id); return i < 0 ? 1000 + indexOf(id) : i; }
            int indexOf(String id) { for (int i = 0; i < KANALLAR.length; i++) if (KANALLAR[i][0].equals(id)) return i; return 999; }
            @Override public int compare(String[] a, String[] b) { return s(a[0]) - s(b[0]); }
        });
        View hedef = null;
        for (int i = 0; i < l.size(); i++) {
            View k = kanalKart(l.get(i));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(px(224), px(126));
            if (i > 0) lp.leftMargin = px(24);
            kanalSatir.addView(k, lp);
            if (l.get(i)[0].equals(odakId)) hedef = k;
        }
        if (hedef != null) hedef.requestFocus();
    }

    View kanalKart(final String[] kn) {
        final FrameLayout k = new FrameLayout(this);
        k.setTag("kanal:" + kn[0]);
        k.setFocusable(true);
        final float kose = 18 * o;
        k.setClipToOutline(true);
        k.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline ol) { ol.setRoundRect(0, 0, v.getWidth(), v.getHeight(), kose); }
        });
        k.setBackground(kutu(Color.parseColor(kn[3]), 18, 0));
        Bitmap logo = null;
        if (kn[2] != null) {
            try {
                android.graphics.BitmapFactory.Options op = new android.graphics.BitmapFactory.Options();
                op.inSampleSize = 2; // 500 px -> 250 px yeter (bellek)
                // assets/kanal_<ad>.png (Windows aapt2 alt klasor yolunu '\' ile yaziyor, bu yuzden alt klasor yok)
                logo = android.graphics.BitmapFactory.decodeStream(getAssets().open("kanal_" + kn[2]), null, op);
            } catch (Exception e) { }
        }
        if (logo != null) {
            ImageView res = new ImageView(this);
            res.setScaleType(ImageView.ScaleType.FIT_CENTER);
            res.setImageBitmap(logo);
            FrameLayout.LayoutParams il = new FrameLayout.LayoutParams(-1, -1);
            il.setMargins(px(26), px(18), px(26), px(18));
            k.addView(res, il);
        } else {
            TextView t = yazi(kn[1], 34, kn[4].isEmpty() ? Color.rgb(17, 17, 17) : Color.parseColor(kn[4]), KALIN);
            t.setLetterSpacing(-0.01f);
            FrameLayout.LayoutParams tl = new FrameLayout.LayoutParams(-2, -2);
            tl.gravity = Gravity.CENTER;
            k.addView(t, tl);
        }
        odakCerceve(k, 18, 1.08f);
        k.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { kanalAc(kn[1]); }
        });
        k.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) { kanalSiralaMenu(kn[0], kn[1]); return true; }
        });
        return k;
    }

    /**
     * Kanali dogrudan acar: TCL Canli TV'nin arama saglayicisina (Google aramasinin kanal acmak icin kullandigi yol)
     * kanal adini sorar, donen kanal adresini (suggest_intent_data) acar. Bulamazsa Canli TV'yi acar.
     */
    void kanalAc(final String tamAd) {
        new Thread(new Runnable() {
            @Override public void run() {
                // Once tam adla ("Show TV"), bulunamazsa ilk kelimeyle ("Show") ara
                String[] adlar = tamAd.contains(" ") ? new String[] { tamAd, tamAd.substring(0, tamAd.indexOf(' ')) } : new String[] { tamAd };
                final StringBuilder tumKayit = new StringBuilder();
                Intent bulunanIntent = null; String bulunanAd = null;
                for (String ad : adlar) {
                    Object[] r = kanalBul(ad, tumKayit);
                    if (r != null) { bulunanIntent = (Intent) r[0]; bulunanAd = (String) r[1]; break; }
                }
                try {
                    java.io.FileWriter w = new java.io.FileWriter(new java.io.File(getExternalFilesDir(null), "kanal.txt"));
                    w.write(tumKayit.toString()); w.close();
                } catch (Exception e) { }
                final Intent son = bulunanIntent; final String bul = bulunanAd; final String ad = tamAd;
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        if (son != null) {
                            try { startActivity(son.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return; }
                            catch (Exception e) { }
                        }
                        Toast.makeText(Ana.this, ad + " kanal listesinde bulunamadı · Canlı TV açılıyor", Toast.LENGTH_LONG).show();
                        baslat(new Intent(Intent.ACTION_MAIN).setClassName("com.tcl.tv", "com.tcl.player.TVActivity"));
                    }
                });
            }
        }).start();
    }

    /** TCL arama saglayicisinda kanali arar; {Intent, bulunan ad} ya da null. */
    Object[] kanalBul(final String ad, final StringBuilder kayit) {
                Intent hedef = null; String bulunan = null;
                android.database.Cursor c = null;
                try {
                    android.net.Uri u = android.net.Uri.parse("content://com.tcl.tv.SearchContentProvider/search_suggest_query/" + android.net.Uri.encode(ad));
                    c = getContentResolver().query(u, null, null, new String[] { ad }, null);
                    kayit.append("sorgu '").append(ad).append("' -> ").append(c == null ? "null" : c.getCount() + " satir").append('\n');
                    String aranan = sade(ad);
                    int enIyi = Integer.MAX_VALUE;
                    for (int satir = 0; c != null && c.moveToNext() && satir < 40; satir++) {
                        StringBuilder log = new StringBuilder();
                        for (int i = 0; i < c.getColumnCount(); i++) log.append(c.getColumnName(i)).append('=').append(c.getType(i) == android.database.Cursor.FIELD_TYPE_STRING ? c.getString(i) : String.valueOf(c.getType(i))).append(" | ");
                        if (satir < 6) kayit.append(log).append('\n');
                        String baslik = deger(c, "suggest_text_1"), veri = deger(c, "suggest_intent_data"), eylem = deger(c, "suggest_intent_action"), vid = deger(c, "suggest_intent_data_id");
                        if (baslik == null || veri == null) continue;
                        String s = sade(baslik);
                        // "<ad> HD" > tam ad > baska ekli ad > icinde gecen (listede ayni kanalin SD/HD ve uydu/anten kopyalari var)
                        int puan = s.equals(aranan + "hd") ? 0 : s.equals(aranan) ? 1 : s.startsWith(aranan) ? 2 + (s.length() - aranan.length()) : s.contains(aranan) ? 50 : Integer.MAX_VALUE;
                        if (puan < enIyi) {
                            enIyi = puan; bulunan = baslik;
                            if (vid != null && !veri.endsWith("/" + vid)) veri = veri + (veri.endsWith("/") ? "" : "/") + vid;
                            hedef = new Intent(eylem != null ? eylem : Intent.ACTION_VIEW, android.net.Uri.parse(veri));
                        }
                    }
                } catch (Exception e) { kayit.append("hata: ").append(e).append('\n'); }
                finally { if (c != null) c.close(); }
                kayit.append("secilen: ").append(bulunan).append(" ").append(hedef).append('\n');
                return hedef == null ? null : new Object[] { hedef, bulunan };
    }

    static String sade(String s) { return s.toLowerCase(new java.util.Locale("tr")).replaceAll("[^a-z0-9çğıöşü]", ""); }

    static String deger(android.database.Cursor c, String kol) {
        int i = c.getColumnIndex(kol);
        return i < 0 || c.isNull(i) ? null : c.getString(i);
    }

    void kanalSiralaMenu(final String id, String ad) {
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert).setTitle(ad)
            .setItems(new String[] { "En başa taşı", "Bir sola taşı", "Bir sağa taşı", "Varsayılan sıraya dön" }, new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) {
                    if (w == 3) { ayar.edit().remove("kanalSira").apply(); kanallariCiz(id); return; }
                    List<String> s = new ArrayList<>();
                    for (int i = 0; i < kanalSatir.getChildCount(); i++) s.add(((String) kanalSatir.getChildAt(i).getTag()).substring(6));
                    int i = s.indexOf(id);
                    s.remove(i);
                    s.add(w == 0 ? 0 : w == 1 ? Math.max(0, i - 1) : Math.min(s.size(), i + 1), id);
                    ayar.edit().putString("kanalSira", android.text.TextUtils.join(",", s)).apply();
                    kanallariCiz(id);
                }
            }).show();
    }

    TextView bolum(String s) {
        TextView t = yazi(s, 22, SOLUK, ORTA);
        t.setLetterSpacing(0.14f);
        return t;
    }

    LinearLayout hap() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setPadding(px(22), 0, px(22), 0);
        l.setBackground(kutu(CAM1, 26, CIZGI));
        return l;
    }

    // ------------------------------------------------------------------ Dis Kamera karti (canli)
    // Kart icinde kapi kamerasi surekli canli (Node-RED /kapi sayfasi, WebRTC; iHost yalniz aktarir).
    // Yalniz ana ekran gorunurken calisir; alt ekran, baska uygulama ya da ekran koruyucuda kapanir.
    private FrameLayout disKart;
    private android.webkit.WebView disWeb;

    View disKartKur() {
        final FrameLayout k = new FrameLayout(this);
        k.setFocusable(true);
        final float kose = 22 * o;
        k.setClipToOutline(true);
        k.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline ol) { ol.setRoundRect(0, 0, v.getWidth(), v.getHeight(), kose); }
        });
        k.setBackground(kutu(Color.rgb(12, 12, 16), 22, CIZGI));
        // alt kisimda koyu gecis + yazi
        View golge = new View(this);
        golge.setBackground(new GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP,
            new int[] { Color.argb(190, 0, 0, 0), Color.TRANSPARENT }));
        FrameLayout.LayoutParams gl = new FrameLayout.LayoutParams(-1, px(80)); gl.gravity = Gravity.BOTTOM;
        k.addView(golge, gl);
        TextView ad = yazi("Dış Kamera", 22, YAZI, ORTA);
        FrameLayout.LayoutParams al = new FrameLayout.LayoutParams(-2, -2); al.gravity = Gravity.BOTTOM | Gravity.LEFT;
        al.leftMargin = px(18); al.bottomMargin = px(14);
        k.addView(ad, al);
        TextView canli = yazi("● CANLI", 14, Color.WHITE, KALIN);
        canli.setPadding(px(10), px(4), px(10), px(4));
        canli.setBackground(kutu(Color.argb(200, 220, 40, 40), 8, 0));
        FrameLayout.LayoutParams cl = new FrameLayout.LayoutParams(-2, -2); cl.gravity = Gravity.TOP | Gravity.RIGHT;
        cl.rightMargin = px(12); cl.topMargin = px(12);
        k.addView(canli, cl);
        odakCerceve(k, 22, 1.05f);
        disKart = k;
        return k;
    }

    void disCanliBaslat() {
        if (!onde || acikAlt != null || disKart == null || disWeb != null) return;
        disWeb = new android.webkit.WebView(this);
        disWeb.setFocusable(false);
        disWeb.setBackgroundColor(Color.BLACK);
        android.webkit.WebSettings ws = disWeb.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        disWeb.setWebChromeClient(new android.webkit.WebChromeClient());
        disWeb.setWebViewClient(new android.webkit.WebViewClient());
        disKart.addView(disWeb, 0, new FrameLayout.LayoutParams(-1, -1));
        disWeb.loadUrl("http://192.168.1.112:1880/kapi?src=kapi");
    }

    void disCanliDurdur() {
        if (disWeb == null) return;
        try { disKart.removeView(disWeb); disWeb.loadUrl("about:blank"); disWeb.destroy(); } catch (Exception e) { }
        disWeb = null;
    }

    View kontrolKart(int tur, int renk, String baslik, String alt) {
        FrameLayout k = new FrameLayout(this);
        k.setFocusable(true);
        k.setBackground(kutu(CAM1, 22, CIZGI));
        Simge s = new Simge(this, tur, renk);
        s.setBackground(kutu(CAM3, 18, 0));
        k.addView(s, yer(28, 18, 70, 70));
        k.addView(yazi(baslik, 27, YAZI, ORTA), yer(28, 100, -2, -2));
        k.addView(yazi(alt, 18, SOLUK, NORMAL), yer(28, 134, -2, -2));
        odakCerceve(k, 22, 1.05f);
        return k;
    }

    void selamYaz() {
        int s = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        String g = s < 5 ? "İyi geceler" : s < 11 ? "Günaydın" : s < 17 ? "İyi günler" : s < 22 ? "İyi akşamlar" : "İyi geceler";
        android.text.SpannableStringBuilder sb = new android.text.SpannableStringBuilder(g + ", Soner");
        sb.setSpan(new android.text.style.TypefaceSpan("sans-serif-medium"), g.length() + 2, sb.length(), 0);
        selam.setText(sb);
        geceUygula();
    }

    // ------------------------------------------------------------------ uygulamalar
    String odaktakiPaket() {
        View f = getCurrentFocus();
        return f != null && f.getTag() instanceof String ? (String) f.getTag() : null;
    }

    List<String> ozelSira() {
        String s = ayar.getString("sira", "");
        return s.isEmpty() ? new ArrayList<String>() : new ArrayList<>(Arrays.asList(s.split(",")));
    }

    private void uygulamalariCiz(String odakPaket) {
        uygSatir.removeAllViews();
        etiketler.clear();
        final PackageManager pm = getPackageManager();
        Intent sorgu = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER);
        List<ResolveInfo> liste = new ArrayList<>(pm.queryIntentActivities(sorgu, 0));
        final List<String> ozel = ozelSira();
        final Map<String, String> ad = new HashMap<>();
        for (ResolveInfo r : liste) ad.put(r.activityInfo.packageName, String.valueOf(r.loadLabel(pm)));
        java.util.Collections.sort(liste, new java.util.Comparator<ResolveInfo>() {
            int sira(String p) {
                int i = ozel.indexOf(p);
                if (i >= 0) return i;
                i = SIRA.indexOf(p);
                return i >= 0 ? 1000 + i : 5000;
            }
            @Override public int compare(ResolveInfo a, ResolveInfo b) {
                String pa = a.activityInfo.packageName, pb = b.activityInfo.packageName;
                int d = sira(pa) - sira(pb);
                return d != 0 ? d : ad.get(pa).compareToIgnoreCase(ad.get(pb));
            }
        });
        View hedef = null, ilk = null;
        int n = 0;
        for (ResolveInfo r : liste) {
            String p = r.activityInfo.packageName;
            if (GIZLI.contains(p) || etiketler.containsKey(p)) continue;
            etiketler.put(p, ad.get(p));
            View k = uygKart(pm, r);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(px(262), px(148));
            if (n > 0) lp.leftMargin = px(28);
            uygSatir.addView(k, lp);
            if (ilk == null) ilk = k;
            if (p.equals(odakPaket)) hedef = k;
            n++;
        }
        View odak = hedef != null ? hedef : ilk;
        if (odak != null && (hedef != null || getCurrentFocus() == null)) odak.requestFocus();
        sonKullanilanYaz();
    }

    private View uygKart(PackageManager pm, final ResolveInfo r) {
        final String paket = r.activityInfo.packageName;
        FrameLayout k = new FrameLayout(this);
        k.setTag(paket);
        k.setFocusable(true);
        final float kose = 20 * o;
        k.setClipToOutline(true);
        k.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline ol) { ol.setRoundRect(0, 0, v.getWidth(), v.getHeight(), kose); }
        });
        k.setBackground(kutu(KAT2, 20, CIZGI));
        Drawable banner = r.activityInfo.loadBanner(pm);
        if (banner == null) banner = r.activityInfo.applicationInfo.loadBanner(pm);
        ImageView res = new ImageView(this);
        if (banner != null) {
            res.setScaleType(ImageView.ScaleType.FIT_XY);
            res.setImageDrawable(banner);
            k.addView(res, new FrameLayout.LayoutParams(-1, -1));
        } else {
            res.setScaleType(ImageView.ScaleType.FIT_CENTER);
            res.setImageDrawable(r.loadIcon(pm));
            FrameLayout.LayoutParams il = new FrameLayout.LayoutParams(px(64), px(64));
            il.gravity = Gravity.CENTER_HORIZONTAL; il.topMargin = px(22);
            k.addView(res, il);
            TextView t = yazi(String.valueOf(r.loadLabel(pm)), 21, YAZI, NORMAL);
            FrameLayout.LayoutParams al = new FrameLayout.LayoutParams(-2, -2);
            al.gravity = Gravity.CENTER_HORIZONTAL | Gravity.BOTTOM; al.bottomMargin = px(16);
            k.addView(t, al);
        }
        odakCerceve(k, 20, 1.08f);
        k.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                sonaEkle(paket);
                baslat(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
                    .setClassName(paket, r.activityInfo.name)
                    .addFlags(Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
            }
        });
        k.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) { siralaMenu(paket); return true; }
        });
        return k;
    }

    /** Uzun OK: sirala / uygulama bilgisi. */
    void siralaMenu(final String paket) {
        String[] secenek = { "En başa taşı", "Bir sola taşı", "Bir sağa taşı", "Uygulama bilgisi" };
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(etiketler.get(paket))
            .setItems(secenek, new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) {
                    if (w == 3) {
                        baslat(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + paket)));
                        return;
                    }
                    List<String> s = new ArrayList<>();
                    for (int i = 0; i < uygSatir.getChildCount(); i++) s.add((String) uygSatir.getChildAt(i).getTag());
                    int i = s.indexOf(paket);
                    s.remove(i);
                    int yeni = w == 0 ? 0 : w == 1 ? Math.max(0, i - 1) : Math.min(s.size(), i + 1);
                    s.add(yeni, paket);
                    ayar.edit().putString("sira", android.text.TextUtils.join(",", s)).apply();
                    uygulamalariCiz(paket);
                }
            }).show();
    }

    void sonaEkle(String paket) {
        List<String> s = new ArrayList<>(Arrays.asList(ayar.getString("son", "").split(",")));
        s.remove(""); s.remove(paket); s.add(0, paket);
        while (s.size() > 3) s.remove(3);
        ayar.edit().putString("son", android.text.TextUtils.join(",", s)).apply();
    }

    void sonKullanilanYaz() {
        if (sonYazi == null) return;
        StringBuilder b = new StringBuilder();
        for (String p : ayar.getString("son", "").split(",")) {
            String a = etiketler.get(p);
            if (a == null) continue;
            b.append(b.length() == 0 ? "Son kullanılan:  " : "  ·  ").append(a);
        }
        sonYazi.setText(b);
    }

    // ------------------------------------------------------------------ durum (internet + sistem)
    private final Runnable durumDongu = new Runnable() {
        @Override public void run() { durumGuncelle(); h.postDelayed(this, 10000); }
    };

    private static final String[] WIFI = { "çok zayıf", "zayıf", "orta", "iyi", "çok iyi" };

    void durumGuncelle() {
        boolean bagli = false, dogru = false;
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            Network n = cm.getActiveNetwork();
            NetworkCapabilities nc = n == null ? null : cm.getNetworkCapabilities(n);
            bagli = nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            dogru = nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        } catch (Exception e) { }
        String ek = "";
        try {
            WifiManager w = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
            WifiInfo wi = w.getConnectionInfo();
            if (w.isWifiEnabled() && wi != null && wi.getRssi() > -127 && wi.getSupplicantState() == android.net.wifi.SupplicantState.COMPLETED)
            {
                int sv = WifiManager.calculateSignalLevel(wi.getRssi(), 5);
                ek = "  " + WIFI[sv];
                wifiSimge.seviye(sv);
            } else wifiSimge.seviye(-1);
        } catch (Exception e) { }
        int renk = !bagli ? KIRMIZI : dogru ? YESIL : VURGU;
        internetNokta.renk(renk);
        internetYazi.setText(vurgulu(!bagli ? "Bağlantı yok" : dogru ? "İnternet" : "İnternet yok", ek));

        ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        long bos = mi.availMem / (1024 * 1024);
        sistemYazi.setText(vurgulu("Sistem ", (mi.lowMemory || bos < 250 ? "Yoğun" : "Normal") + "  ·  " + bos + " MB boş", true));
        geceUygula();
    }

    CharSequence vurgulu(String kalin, String ince) { return vurgulu(kalin, ince, false); }

    CharSequence vurgulu(String a, String b, boolean ikinciKalin) {
        android.text.SpannableStringBuilder sb = new android.text.SpannableStringBuilder(a + b);
        if (!ikinciKalin) {
            sb.setSpan(new android.text.style.ForegroundColorSpan(YAZI), 0, a.length(), 0);
            sb.setSpan(new android.text.style.TypefaceSpan("sans-serif-medium"), 0, a.length(), 0);
        } else {
            int bit = b.indexOf("  ·");
            if (bit < 0) bit = b.length();
            sb.setSpan(new android.text.style.ForegroundColorSpan(YAZI), a.length(), a.length() + bit, 0);
            sb.setSpan(new android.text.style.TypefaceSpan("sans-serif-medium"), a.length(), a.length() + bit, 0);
        }
        return sb;
    }

    // ------------------------------------------------------------------ gece gorunumu
    boolean geceAcik() { return ayar.getBoolean("gece", true); }

    void geceUygula() {
        int s = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        boolean gece = geceAcik() && (s >= 22 || s < 7);
        geceKatman.setVisibility(gece ? View.VISIBLE : View.GONE);
    }

    // ------------------------------------------------------------------ ev ozeti (salt okunur)
    private final Runnable evDongu = new Runnable() {
        @Override public void run() { evGetir(); h.postDelayed(this, 60000); }
    };

    void evGetir() {
        new Thread(new Runnable() {
            @Override public void run() {
                String sonuc;
                try {
                    JSONObject j = new JSONObject(getir(EV_API, 6000));
                    JSONArray l = j.getJSONObject("data").getJSONArray("device_list");
                    int isik = 0; double derece = Double.NaN; int nem = -1; Boolean kombi = null;
                    for (int i = 0; i < l.length(); i++) {
                        JSONObject d = l.getJSONObject(i);
                        String ad = d.optString("name", "");
                        JSONObject st = d.optJSONObject("state");
                        if (st == null || !d.optBoolean("online", true)) continue;
                        if (ad.startsWith("💡")) {
                            JSONObject tg = st.optJSONObject("toggle");
                            if (tg != null) {
                                JSONArray ks = tg.names();
                                for (int k = 0; ks != null && k < ks.length(); k++)
                                    if ("on".equals(tg.getJSONObject(ks.getString(k)).optString("toggleState"))) isik++;
                            } else if (st.optJSONObject("power") != null && "on".equals(st.getJSONObject("power").optString("powerState"))) isik++;
                        }
                        if (ad.contains("ODA SICAKLI")) {
                            JSONObject t = st.optJSONObject("temperature"), n = st.optJSONObject("humidity");
                            if (t != null) derece = t.optDouble("temperature");
                            if (n != null) nem = n.optInt("humidity", -1);
                        }
                        if (ad.contains("KOMBİ ÇALIŞIYOR") && st.optJSONObject("detect") != null)
                            kombi = st.getJSONObject("detect").optBoolean("detected");
                    }
                    StringBuilder b = new StringBuilder();
                    b.append(isik == 0 ? "Evde tüm ışıklar kapalı" : "Evde " + isik + " ışık açık");
                    if (kombi != null) b.append("  ·  Kombi ").append(kombi ? "yanıyor" : "beklemede");
                    if (!Double.isNaN(derece)) b.append("  ·  ").append(String.format(new java.util.Locale("tr"), "%.1f°", derece));
                    if (nem >= 0) b.append("  ·  Nem %").append(nem);
                    sonuc = b.toString();
                } catch (Exception e) { sonuc = "Akıllı ev bağlantısı yok"; }
                final String s = sonuc;
                runOnUiThread(new Runnable() { @Override public void run() { evOzet.setText(s); } });
            }
        }).start();
    }

    static String getir(String adres, int sure) throws Exception {
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(adres).openConnection();
        c.setConnectTimeout(sure); c.setReadTimeout(sure);
        try {
            java.io.InputStream in = c.getInputStream();
            java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192]; int n;
            while ((n = in.read(b)) > 0) bo.write(b, 0, n);
            in.close();
            return bo.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    // ------------------------------------------------------------------ hava (Open-Meteo)
    private long havaZaman = 0;
    private final Runnable havaDongu = new Runnable() {
        @Override public void run() { havaGetir(); h.postDelayed(this, 15 * 60000); }
    };

    void havaGetir() {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    JSONObject j = new JSONObject(getir(
                        "https://api.open-meteo.com/v1/forecast?latitude=40.9&longitude=29.3&current=temperature_2m,weather_code,is_day"
                        + "&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FIstanbul&forecast_days=1", 8000));
                    JSONObject cur = j.getJSONObject("current");
                    final int t = (int) Math.round(cur.getDouble("temperature_2m"));
                    final int kod = cur.getInt("weather_code");
                    final boolean gunduz = cur.optInt("is_day", 1) == 1;
                    JSONObject d = j.getJSONObject("daily");
                    final int mx = (int) Math.round(d.getJSONArray("temperature_2m_max").getDouble(0));
                    final int mn = (int) Math.round(d.getJSONArray("temperature_2m_min").getDouble(0));
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            havaSimge.setText(havaIkon(kod, gunduz));
                            havaDerece.setText(t + "°");
                            havaYazi.setText(havaDurum(kod) + "\n↑" + mx + "°  ↓" + mn + "°");
                            havaZaman = System.currentTimeMillis();
                        }
                    });
                } catch (Exception e) { }
            }
        }).start();
    }

    static String havaIkon(int k, boolean gunduz) {
        if (k == 0) return gunduz ? "☀️" : "🌙";
        if (k <= 2) return gunduz ? "⛅" : "☁️";
        if (k == 3) return "☁️";
        if (k == 45 || k == 48) return "🌫️";
        if (k >= 95) return "⛈️";
        if ((k >= 71 && k <= 77) || k == 85 || k == 86) return "❄️";
        return "🌧️";
    }

    static String havaDurum(int k) {
        if (k == 0) return "Açık";
        if (k <= 2) return "Parçalı bulutlu";
        if (k == 3) return "Kapalı";
        if (k == 45 || k == 48) return "Sisli";
        if (k >= 51 && k <= 57) return "Çisenti";
        if (k >= 61 && k <= 67) return "Yağmurlu";
        if (k >= 71 && k <= 77) return "Karlı";
        if (k >= 80 && k <= 82) return "Sağanak";
        if (k == 85 || k == 86) return "Kar sağanağı";
        if (k >= 95) return "Gök gürültülü";
        return "";
    }

    // ------------------------------------------------------------------ hizli ayarlar + sistem
    private TextView geceDeger;
    private TextView[] sistemSatir;

    private View ayardanOnce;

    void ayarAc() {
        ayardanOnce = getCurrentFocus();
        if (ayarEkrani == null) ayarEkraniKur();
        sistemDoldur();
        geceDeger.setText(geceAcik() ? "22:00 – 07:00  ·  Açık" : "Kapalı");
        ana.setVisibility(View.GONE);
        ayarEkrani.setVisibility(View.VISIBLE);
        ayarEkrani.setAlpha(0f);
        ayarEkrani.animate().alpha(1f).setDuration(150).start();
        ((ViewGroup) ayarEkrani.findViewWithTag("liste")).getChildAt(0).requestFocus();
    }

    void ayarKapat() {
        ayarEkrani.setVisibility(View.GONE);
        ana.setVisibility(View.VISIBLE);
        if (ayardanOnce == null || !ayardanOnce.requestFocus()) disli.requestFocus();
    }

    private void ayarEkraniKur() {
        ayarEkrani = new FrameLayout(this);
        ayarEkrani.setClipChildren(false);
        kok.addView(ayarEkrani, kok.indexOfChild(geceKatman), new FrameLayout.LayoutParams(-1, -1));

        Simge s = new Simge(this, 3, YESIL);
        s.setBackground(kutu(KAT2, 18, Color.argb(30, 255, 255, 255)));
        ayarEkrani.addView(s, yer(SOL, 58, 64, 64));
        TextView b = yazi("Hızlı Ayarlar", 30, YAZI, KALIN);
        b.setLetterSpacing(0.08f);
        ayarEkrani.addView(b, yer(SOL + 84, 64, -2, -2));
        TextView v = yazi("SONER AKILLI TV " + surum() + "  ·  GERİ = ana ekran", 15, COK_SOLUK, NORMAL);
        v.setLetterSpacing(0.15f);
        ayarEkrani.addView(v, yer(SOL + 85, 104, -2, -2));
        TextClock saat = new TextClock(this);
        saat.setFormat24Hour("HH:mm"); saat.setFormat12Hour("HH:mm");
        saat.setTextColor(YAZI); saat.setTextSize(TypedValue.COMPLEX_UNIT_PX, 44 * o);
        saat.setTypeface(INCE); saat.setGravity(Gravity.RIGHT);
        ayarEkrani.addView(saat, sagdan(SOL, 66, 200, -2));

        LinearLayout liste = new LinearLayout(this);
        liste.setTag("liste");
        liste.setOrientation(LinearLayout.VERTICAL);
        liste.setClipChildren(false);
        ayarEkrani.addView(liste, yer(SOL, 200, 900, -2));

        satir(liste, "Uyku zamanlayıcı", "TV ayarlarını açar  ›", 0, new Runnable() {
            @Override public void run() { baslat(new Intent(Settings.ACTION_SETTINGS)); } });
        geceDeger = satir(liste, "Gece görünümü", "", 0, new Runnable() {
            @Override public void run() {
                ayar.edit().putBoolean("gece", !geceAcik()).apply();
                geceDeger.setText(geceAcik() ? "22:00 – 07:00  ·  Açık" : "Kapalı");
                geceUygula();
            } });
        satir(liste, "Ekran koruyucuyu başlat", "Saat · hava · namaz", 0, new Runnable() {
            @Override public void run() { ekranKoruyucu(); } });
        satir(liste, "Uygulama sırasını sıfırla", "Varsayılan sıra", 0, new Runnable() {
            @Override public void run() {
                ayar.edit().remove("sira").apply();
                uygulamalariCiz(null);
                Toast.makeText(Ana.this, "Sıra sıfırlandı", Toast.LENGTH_SHORT).show();
            } });
        satir(liste, "Ağ ve internet", "›", 0, new Runnable() {
            @Override public void run() {
                try { startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                catch (Exception e) { baslat(new Intent(Settings.ACTION_SETTINGS)); }
            } });
        satir(liste, "Android TV ayarları", "›", 0, new Runnable() {
            @Override public void run() { baslat(new Intent(Settings.ACTION_SETTINGS)); } });
        satir(liste, "Eski ana ekranı aç", "Önceki tasarım", Color.rgb(255, 159, 159), new Runnable() {
            @Override public void run() {
                baslat(new Intent(Intent.ACTION_MAIN).setClassName("com.karademir.anaekran", "com.karademir.anaekran.Ana"));
            } });

        // Sistem paneli
        FrameLayout p = new FrameLayout(this);
        p.setBackground(kutu(KAT1, 24, CIZGI));
        ayarEkrani.addView(p, sagdan(SOL, 200, 700, 660));
        TextView sb = bolum("SİSTEM");
        p.addView(sb, yer(40, 40, -2, -2));
        sistemSatir = new TextView[6];
        for (int i = 0; i < 3; i++) {
            TextView ad = yazi("", 22, YAZI, NORMAL);
            p.addView(ad, yer(40, 96 + i * 84, -2, -2));
            TextView deger = yazi("", 22, SOLUK, NORMAL);
            deger.setGravity(Gravity.RIGHT);
            p.addView(deger, yer(40, 96 + i * 84, 620, -2));
            sistemSatir[i] = ad;
            sistemSatir[3 + i] = deger;
            Cubuk c = new Cubuk(this, i == 2 ? YESIL : YAZI);
            c.setTag("cubuk" + i);
            p.addView(c, yer(40, 132 + i * 84, 620, 10));
        }
        TextView bilgi = yazi("", 20, SOLUK, NORMAL);
        bilgi.setTag("bilgi");
        bilgi.setSingleLine(false);
        bilgi.setLineSpacing(px(14), 1f);
        p.addView(bilgi, yer(40, 370, 620, -2));
    }

    TextView satir(LinearLayout liste, String ad, String deger, int adRenk, final Runnable is) {
        final FrameLayout s = new FrameLayout(this);
        s.setFocusable(true);
        final GradientDrawable normal = kutu(KAT1, 20, CIZGI), secili = kutu(Color.WHITE, 20, 0);
        s.setBackground(normal);
        final TextView a = yazi(ad, 26, adRenk != 0 ? adRenk : YAZI, NORMAL);
        FrameLayout.LayoutParams al = new FrameLayout.LayoutParams(-2, -2);
        al.gravity = Gravity.CENTER_VERTICAL; al.leftMargin = px(32);
        s.addView(a, al);
        final TextView d = yazi(deger, 21, SOLUK, NORMAL);
        FrameLayout.LayoutParams dl = new FrameLayout.LayoutParams(-2, -2);
        dl.gravity = Gravity.CENTER_VERTICAL | Gravity.RIGHT; dl.rightMargin = px(32);
        s.addView(d, dl);
        final int adR = adRenk != 0 ? adRenk : YAZI;
        s.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override public void onFocusChange(View v, boolean f) {
                s.setBackground(f ? secili : normal);
                a.setTextColor(f ? Color.rgb(17, 17, 17) : adR);
                d.setTextColor(f ? Color.rgb(85, 85, 85) : SOLUK);
            }
        });
        s.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { is.run(); } });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, px(92));
        lp.bottomMargin = px(14);
        liste.addView(s, lp);
        return d;
    }

    String surum() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    void sistemDoldur() {
        ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        float top = mi.totalMem / 1073741824f, kul = (mi.totalMem - mi.availMem) / 1073741824f;
        StatFs fs = new StatFs(Environment.getDataDirectory().getPath());
        float dt = fs.getTotalBytes() / 1073741824f, dk = (fs.getTotalBytes() - fs.getAvailableBytes()) / 1073741824f;
        Debug.MemoryInfo dm = new Debug.MemoryInfo();
        Debug.getMemoryInfo(dm);
        int bu = dm.getTotalPss() / 1024;
        java.util.Locale tr = new java.util.Locale("tr");
        String[] ad = { "Bellek (RAM)", "Depolama", "Bu uygulama" };
        String[] deger = { String.format(tr, "%.2f / %.1f GB", kul, top), String.format(tr, "%.1f / %.1f GB", dk, dt), bu + " MB" };
        float[] oran = { kul / top, dk / dt, bu / (top * 1024) };
        for (int i = 0; i < 3; i++) {
            sistemSatir[i].setText(ad[i]);
            sistemSatir[3 + i].setText(deger[i]);
            ((Cubuk) ayarEkrani.findViewWithTag("cubuk" + i)).oran(Math.max(0.02f, oran[i]));
        }
        long acik = SystemClock.elapsedRealtime() / 60000;
        String ip = "-";
        try {
            int a = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).getConnectionInfo().getIpAddress();
            if (a != 0) ip = (a & 255) + "." + (a >> 8 & 255) + "." + (a >> 16 & 255) + "." + (a >> 24 & 255);
        } catch (Exception e) { }
        ((TextView) ayarEkrani.findViewWithTag("bilgi")).setText(
            "Android TV " + android.os.Build.VERSION.RELEASE + "  ·  " + android.os.Build.MODEL
            + "\nIP " + ip
            + "\nAçık kalma: " + (acik / 60) + " sa " + (acik % 60) + " dk"
            + "\nSONER AKILLI TV " + surum());
    }

    void ekranKoruyucu() {
        try {
            startActivity(new Intent(Intent.ACTION_MAIN).setClassName("com.android.systemui", "com.android.systemui.Somnambulator")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) { }
    }

    // ------------------------------------------------------------------ tuslar
    @Override public void onBackPressed() {
        if (acikAlt != null) { if (!acikAlt.geri()) altKapat(); return; }
        if (ayarEkrani != null && ayarEkrani.getVisibility() == View.VISIBLE) { ayarKapat(); return; }
        ekranKoruyucu(); // eski ana ekrandaki gibi: Geri = ekran koruyucu
    }

    @Override public boolean onKeyDown(int kod, KeyEvent e) {
        if (kod == KeyEvent.KEYCODE_MENU) { ayarAc(); return true; }
        return super.onKeyDown(kod, e);
    }

    // ================================================================== cizimler
    /** Tatli gecisli zemin: sol ustte gece mavisi -> morumsu -> sag altta gul kurusu; hafif isiltilar. Bir kez cizilir. */
    static class ArkaPlan extends View {
        private Bitmap resim;
        ArkaPlan(Context c) { super(c); }
        @Override protected void onSizeChanged(int w, int h, int ew, int eh) {
            if (w <= 0 || h <= 0) return;
            resim = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(resim);
            Paint p = new Paint(Paint.DITHER_FLAG);
            p.setShader(new android.graphics.LinearGradient(0, 0, w, h,
                new int[] { Color.rgb(24, 28, 58), Color.rgb(44, 34, 78), Color.rgb(74, 40, 86), Color.rgb(98, 48, 80) },
                new float[] { 0f, 0.38f, 0.72f, 1f }, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, h, p);
            p.setShader(new RadialGradient(w * 0.88f, -h * 0.1f, w * 0.55f, Color.argb(40, 255, 170, 120), Color.TRANSPARENT, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, h, p);
            p.setShader(new RadialGradient(-w * 0.05f, h * 1.05f, w * 0.5f, Color.argb(46, 70, 170, 200), Color.TRANSPARENT, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, h, p);
        }
        @Override protected void onDraw(Canvas c) { if (resim != null) c.drawBitmap(resim, 0, 0, null); }
    }

    /** Logo: koyu kutu icinde TV cercevesi + turuncu S. */
    static class Logo extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Logo(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), s = w / 64f;
            p.setStyle(Paint.Style.FILL);
            // 2026-12-06: zeminle uyumlu mor -> gul gecisli kutu
            p.setShader(new android.graphics.LinearGradient(0, 0, w, w, Color.rgb(91, 60, 143), Color.rgb(165, 77, 124), Shader.TileMode.CLAMP));
            c.drawRoundRect(new RectF(0, 0, w, w), 18 * s, 18 * s, p);
            p.setShader(null);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(1 * s);
            p.setColor(Color.argb(46, 255, 255, 255));
            c.drawRoundRect(new RectF(0.5f * s, 0.5f * s, w - 0.5f * s, w - 0.5f * s), 18 * s, 18 * s, p);
            // TV (36'lik cizim, 14 bosluk)
            float k = s * 36f / 36f, ox = 14 * s, oy = 14 * s;
            p.setStrokeWidth(2.4f * k);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setColor(Color.WHITE);
            c.drawRoundRect(new RectF(ox + 3 * k, oy + 7 * k, ox + 33 * k, oy + 26 * k), 4 * k, 4 * k, p);
            c.drawLine(ox + 13 * k, oy + 31 * k, ox + 23 * k, oy + 31 * k, p);
            Path sp = new Path();
            sp.moveTo(ox + 21.5f * k, oy + 12.5f * k);
            sp.rCubicTo(-1 * k, -1 * k, -2.2f * k, -1.4f * k, -3.6f * k, -1.4f * k);
            sp.rCubicTo(-2 * k, 0, -3.4f * k, 1 * k, -3.4f * k, 2.6f * k);
            sp.rCubicTo(0, 3.4f * k, 7.4f * k, 1.7f * k, 7.4f * k, 5.2f * k);
            sp.rCubicTo(0, 1.6f * k, -1.5f * k, 2.7f * k, -3.7f * k, 2.7f * k);
            sp.rCubicTo(-1.6f * k, 0, -3 * k, -0.6f * k, -3.9f * k, -1.6f * k);
            p.setColor(Color.rgb(255, 202, 166)); // seftali
            c.drawPath(sp, p);
        }
    }

    /** Ayarlar dugmesi: koyu daire icinde disli; odakta beyaz daire. */
    class Disli extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        Disli(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), cx = w / 2, s = w / 52f;
            boolean f = isFocused();
            p.setStyle(Paint.Style.FILL);
            p.setColor(f ? Color.WHITE : CAM1);
            c.drawCircle(cx, cx, cx - s, p);
            if (!f) { p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(s); p.setColor(CIZGI); c.drawCircle(cx, cx, cx - s, p); }
            int r = f ? Color.rgb(17, 17, 17) : Color.rgb(210, 210, 214);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.2f * s); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(r);
            c.drawCircle(cx, cx, 4.2f * s, p);
            for (int i = 0; i < 8; i++) {
                double a = Math.PI / 4 * i;
                c.drawLine(cx + (float) Math.cos(a) * 8 * s, cx + (float) Math.sin(a) * 8 * s,
                           cx + (float) Math.cos(a) * 11.5f * s, cx + (float) Math.sin(a) * 11.5f * s, p);
            }
        }
        @Override protected void onFocusChanged(boolean f, int d, android.graphics.Rect r) { super.onFocusChanged(f, d, r); invalidate(); }
    }

    /** Parlayan durum noktasi. */
    static class Nokta extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int renk = Color.GRAY;
        Nokta(Context c) { super(c); }
        void renk(int r) { if (r != renk) { renk = r; invalidate(); } }
        @Override protected void onDraw(Canvas c) {
            p.setColor(renk);
            c.drawCircle(getWidth() / 2f, getHeight() / 2f, getWidth() / 2f, p);
        }
    }

    /** Wi-Fi simgesi: 3 yay + nokta; seviye 0-4, -1 = bagli degil (kirmizi). */
    static class WifiSimge extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int seviye = 4;
        WifiSimge(Context c) { super(c); }
        void seviye(int s) { if (s != seviye) { seviye = s; invalidate(); } }
        @Override protected void onDraw(Canvas c) {
            float k = getWidth() / 24f;
            c.save(); c.scale(k, k);
            boolean yok = seviye < 0;
            int acik = yok ? KIRMIZI : Color.WHITE, sonuk = yok ? KIRMIZI : Color.argb(60, 255, 255, 255);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2.2f); p.setStrokeCap(Paint.Cap.ROUND);
            for (int i = 0; i < 3; i++) { // ayni merkezli yaylar (nokta merkez)
                p.setColor(seviye - 1 > i ? acik : sonuk);
                float r = 5.5f + i * 5f, cx = 12, cy = 20.5f;
                c.drawArc(new RectF(cx - r, cy - r, cx + r, cy + r), 225, 90, false, p);
            }
            p.setStyle(Paint.Style.FILL); p.setColor(acik);
            c.drawCircle(12, 20.5f, 1.8f, p);
            c.restore();
        }
    }

    /** Ilerleme cubugu. */
    static class Cubuk extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int renk;
        private float oran;
        Cubuk(Context c, int renk) { super(c); this.renk = renk; }
        void oran(float o) { oran = Math.min(1f, o); invalidate(); }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight();
            p.setColor(KAT3); c.drawRoundRect(new RectF(0, 0, w, h), h / 2, h / 2, p);
            p.setColor(renk); c.drawRoundRect(new RectF(0, 0, w * oran, h), h / 2, h / 2, p);
        }
    }

    /** Kontrol merkezi simgeleri: 0 ev, 1 kamera, 2 yildiz, 3 ayar, 4 sistem. 24'luk cizim. */
    static class Simge extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int tur;
        private int renk;
        Simge(Context c, int tur, int renk) { super(c); this.tur = tur; this.renk = renk; }
        void renk(int r) { if (r != renk) { renk = r; invalidate(); } }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), k = w * 0.62f / 24f, ox = (w - 24 * k) / 2, oy = (getHeight() - 24 * k) / 2;
            c.save(); c.translate(ox, oy); c.scale(k, k);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2f); p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND); p.setColor(renk);
            Path a = new Path();
            switch (tur) {
                case 0:
                    a.moveTo(3, 11); a.lineTo(12, 3); a.lineTo(21, 11); a.lineTo(21, 21); a.lineTo(15, 21); a.lineTo(15, 15);
                    a.lineTo(9, 15); a.lineTo(9, 21); a.lineTo(3, 21); a.close(); c.drawPath(a, p); break;
                case 1:
                    c.drawRoundRect(new RectF(2, 6, 16, 18), 3, 3, p);
                    a.moveTo(16, 10); a.lineTo(22, 7); a.lineTo(22, 17); a.lineTo(16, 14); c.drawPath(a, p); break;
                case 2:
                    float[] y = { 12, 3, 14.7f, 8.6f, 20.8f, 9.4f, 16.3f, 13.6f, 17.4f, 19.6f, 12, 16.7f, 6.6f, 19.6f, 7.7f, 13.6f, 3.2f, 9.4f, 9.3f, 8.6f };
                    a.moveTo(y[0], y[1]);
                    for (int i = 2; i < y.length; i += 2) a.lineTo(y[i], y[i + 1]);
                    a.close(); c.drawPath(a, p); break;
                case 3:
                    c.drawLine(4, 6, 14, 6, p); c.drawLine(18, 6, 20, 6, p);
                    c.drawLine(4, 12, 8, 12, p); c.drawLine(12, 12, 20, 12, p);
                    c.drawLine(4, 18, 16, 18, p);
                    c.drawCircle(16, 6, 2, p); c.drawCircle(10, 12, 2, p); c.drawCircle(18, 18, 2, p); break;
                default:
                    c.drawRoundRect(new RectF(4, 4, 20, 20), 3, 3, p);
                    c.drawLine(8, 15, 8, 12, p); c.drawLine(12, 15, 12, 9, p); c.drawLine(16, 15, 16, 10, p);
            }
            c.restore();
        }
    }
}
