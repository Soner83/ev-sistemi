package com.karademir.anaekran;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.BroadcastReceiver;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.os.Handler;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextClock;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Karademir Evi TV ana ekrani.
 * Ustte: logo, Wi-Fi + ayarlar + saat. Altinda karsilama yazisi, en altta uygulamalar.
 * Tum olculer 1920x1080 ekrana gore yazildi, ekran boyutuna gore olceklenir.
 */
public class Ana extends Activity {
    /** Ana ekrandaki sira. Listede olmayan yeni uygulamalar sona eklenir. */
    private static final List<String> SIRA = Arrays.asList(
        "com.ottplay.ottplay",               // Televizo
        "com.devcoder.iptvxtreamplayer",     // Xtream Player
        "com.google.android.youtube.tv",
        "com.google.android.youtube.tvmusic",
        "com.android.vending");              // Google Play
    /** Gosterilmeyecekler. */
    private static final List<String> GIZLI = Arrays.asList(
        "me.efesser.flauncher", "com.karademir.anaekran");

    private static final int KART_EN = 272, KART_BOY = 153, KART_ARA = 32, SOL = 64;
    private static final int UYG_UST = 640;   // uygulama satirinin ust kenari

    private float o = 1f;
    private FrameLayout kok;
    private final List<View> kartlar = new ArrayList<>();
    private WifiGosterge wifi;
    private TextView wifiYazi;
    private View disli;
    private final Handler zamanlayici = new Handler();
    private final Runnable wifiYenile = new Runnable() {
        @Override public void run() {
            wifiGuncelle();
            zamanlayici.postDelayed(this, 5000);
        }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        o = getResources().getDisplayMetrics().widthPixels / 1920f;
        kok = new FrameLayout(this);
        kok.setBackground(null);
        kok.addView(new ArkaPlan(this), new FrameLayout.LayoutParams(-1, -1));
        ustSerit();
        karsilama();
        setContentView(kok);
        uygulamalariCiz();
        // Uygulama yuklenince/kaldirilinca liste bir sonraki donuste yenilenir.
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_PACKAGE_ADDED);
        f.addAction(Intent.ACTION_PACKAGE_REMOVED);
        f.addAction(Intent.ACTION_PACKAGE_CHANGED);
        f.addDataScheme("package");
        registerReceiver(paketDinleyici, f);
    }

    private boolean listeEskidi = false;
    private final BroadcastReceiver paketDinleyici = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { listeEskidi = true; }
    };

    @Override
    protected void onResume() {
        super.onResume();
        // Liste her donuste bastan kurulmaz (yavasti); sadece uygulama degistiyse.
        if (listeEskidi) { listeEskidi = false; uygulamalariCiz(); }
        zamanlayici.removeCallbacks(wifiYenile);
        zamanlayici.post(wifiYenile);
        zamanlayici.removeCallbacks(havaYenile);
        if (havaZaman == 0) havaOnbellekGoster();
        if (System.currentTimeMillis() - havaZaman > 15 * 60 * 1000) zamanlayici.post(havaYenile);
        else zamanlayici.postDelayed(havaYenile, 15 * 60 * 1000 - (System.currentTimeMillis() - havaZaman));
    }

    @Override
    protected void onPause() {
        zamanlayici.removeCallbacks(wifiYenile);
        zamanlayici.removeCallbacks(havaYenile);
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        try { unregisterReceiver(paketDinleyici); } catch (Exception e) { }
        super.onDestroy();
    }

    @Override public void onBackPressed() { /* ana ekranda geri tusu bir sey yapmaz */ }

    // ---------------------------------------------------------------- yardimcilar
    private int px(float v) { return Math.round(v * o); }

    private FrameLayout.LayoutParams yer(int x, int y, int en, int boy) {
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(en < 0 ? en : px(en), boy < 0 ? boy : px(boy));
        lp.leftMargin = px(x);
        lp.topMargin = px(y);
        return lp;
    }

    private TextView yazi(String s, float boyut, int renk, Typeface tip) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextColor(renk);
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, boyut * o);
        t.setTypeface(tip);
        t.setIncludeFontPadding(false);
        t.setSingleLine(true);
        return t;
    }

    private static final Typeface INCE = Typeface.create("sans-serif-light", Typeface.NORMAL);
    private static final Typeface NORMAL = Typeface.create("sans-serif", Typeface.NORMAL);
    private static final Typeface ORTA = Typeface.create("sans-serif-medium", Typeface.NORMAL);
    private static final Typeface KALIN = Typeface.create("sans-serif", Typeface.BOLD);

    // ---------------------------------------------------------------- ust serit
    private void ustSerit() {
        // Logo kutusu + "KARADEMIR EVI / Akilli Ev"
        LogoKutu logo = new LogoKutu(this);
        kok.addView(logo, yer(SOL, 26, 68, 68));
        View cizgi = new View(this);
        cizgi.setBackgroundColor(Color.argb(90, 255, 255, 255));
        kok.addView(cizgi, yer(SOL + 92, 28, 2, 64));
        kok.addView(yazi("YATAK ODASI TV'Sİ", 30, Color.WHITE, NORMAL), yer(SOL + 118, 30, -2, -2));
        kok.addView(yazi("Akıllı Ev", 23, Color.argb(170, 255, 255, 255), INCE), yer(SOL + 118, 70, -2, -2));

        // Sagda: [Wi-Fi + yazi] [disli] [saat]
        TextClock saat = new TextClock(this);
        saat.setFormat24Hour("HH:mm");
        saat.setFormat12Hour("HH:mm");
        saat.setTextColor(Color.WHITE);
        saat.setTextSize(TypedValue.COMPLEX_UNIT_PX, 46 * o);
        saat.setTypeface(ORTA);
        saat.setIncludeFontPadding(false);
        saat.setGravity(Gravity.RIGHT);
        FrameLayout.LayoutParams sl = yer(0, 34, 130, -2);
        sl.gravity = Gravity.TOP | Gravity.RIGHT;
        sl.leftMargin = 0;
        sl.rightMargin = px(64);
        kok.addView(saat, sl);

        disli = new DisliDugme(this);
        disli.setFocusable(true);
        disli.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { baslat(new Intent(Settings.ACTION_SETTINGS)); }
        });
        odakEfekti(disli, 1.12f);
        FrameLayout.LayoutParams dl = yer(0, 16, 80, 80);
        dl.gravity = Gravity.TOP | Gravity.RIGHT;
        dl.leftMargin = 0;
        dl.rightMargin = px(64 + 130 + 20);
        kok.addView(disli, dl);

        wifi = new WifiGosterge(this);
        FrameLayout.LayoutParams wl = yer(0, 16, 80, 80);
        wl.gravity = Gravity.TOP | Gravity.RIGHT;
        wl.leftMargin = 0;
        wl.rightMargin = px(64 + 130 + 20 + 80 + 16);
        kok.addView(wifi, wl);

        wifiYazi = yazi("", 26, Color.argb(220, 255, 255, 255), NORMAL);
        wifiYazi.setGravity(Gravity.RIGHT);
        FrameLayout.LayoutParams yl = yer(0, 42, 200, -2);
        yl.gravity = Gravity.TOP | Gravity.RIGHT;
        yl.leftMargin = 0;
        yl.rightMargin = px(64 + 130 + 20 + 80 + 16 + 80 + 14);
        kok.addView(wifiYazi, yl);

        // Hava kutusu: Wi-Fi yazisinin basindan saatin sonuna kadar, ust seridin altinda
        int havaSag = 64, havaSol = 64 + 130 + 20 + 80 + 16 + 80 + 14 + 200;
        GradientDrawable hz = new GradientDrawable();
        hz.setColor(Color.argb(40, 255, 255, 255));
        hz.setCornerRadius(16 * o);
        hz.setStroke(Math.max(1, px(1.5f)), Color.argb(60, 255, 255, 255));
        FrameLayout hava = new FrameLayout(this);
        hava.setBackground(hz);
        FrameLayout.LayoutParams hl = yer(0, 116, havaSol - havaSag, 96);
        hl.gravity = Gravity.TOP | Gravity.RIGHT;
        hl.leftMargin = 0;
        hl.rightMargin = px(havaSag);
        kok.addView(hava, hl);
        havaKutu = hava;
        havaSimge = yazi("", 54, Color.WHITE, NORMAL);
        FrameLayout.LayoutParams il = new FrameLayout.LayoutParams(-2, -2);
        il.gravity = Gravity.CENTER_VERTICAL | Gravity.LEFT; il.leftMargin = px(22);
        hava.addView(havaSimge, il);
        havaDerece = yazi("--°", 50, Color.WHITE, ORTA);
        FrameLayout.LayoutParams dl2 = new FrameLayout.LayoutParams(-2, -2);
        dl2.gravity = Gravity.CENTER_VERTICAL | Gravity.LEFT; dl2.leftMargin = px(108);
        hava.addView(havaDerece, dl2);
        // Durum ust satirda, en yuksek/dusuk alt satirda: uzun durum ("Parçalı bulutlu") dereceyle cakismasin
        havaYazi = yazi("Hava durumu", 24, Color.argb(230, 255, 255, 255), NORMAL);
        havaYazi.setSingleLine(false);
        havaYazi.setMaxLines(2);
        havaYazi.setLineSpacing(0, 1.05f);
        havaYazi.setGravity(Gravity.RIGHT);
        FrameLayout.LayoutParams yl2 = new FrameLayout.LayoutParams(-2, -2);
        yl2.gravity = Gravity.CENTER_VERTICAL | Gravity.RIGHT; yl2.rightMargin = px(24);
        hava.addView(havaYazi, yl2);
    }

    // ---------------------------------------------------------------- hava (Open-Meteo, 40.9/29.3)
    private TextView havaSimge, havaDerece, havaYazi;
    private View havaKutu;
    private long havaZaman = 0;
    private final Runnable havaYenile = new Runnable() {
        @Override public void run() {
            havaGetir();
            zamanlayici.postDelayed(this, 15 * 60 * 1000);
        }
    };

    /** Son bilinen hava hemen gosterilir (internetten yenisi gelene kadar bos kalmasin). */
    private void havaOnbellekGoster() {
        android.content.SharedPreferences sp = getSharedPreferences("hava", MODE_PRIVATE);
        if (!sp.getBoolean("var", false) || havaDerece == null) return;
        int kod = sp.getInt("k", 0);
        havaSimge.setText(simge(kod, sp.getBoolean("g", true)));
        havaDerece.setText(sp.getInt("t", 0) + "°");
        havaYazi.setText(durum(kod) + "\n↑" + sp.getInt("mx", 0) + "°  ↓" + sp.getInt("mn", 0) + "°");
    }

    private void havaGetir() {
        new Thread(new Runnable() {
            @Override public void run() {
                try {
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(
                        "https://api.open-meteo.com/v1/forecast?latitude=40.9&longitude=29.3&current=temperature_2m,weather_code,is_day"
                        + "&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FIstanbul&forecast_days=1").openConnection();
                    c.setConnectTimeout(8000); c.setReadTimeout(8000);
                    java.io.InputStream in = c.getInputStream();
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    byte[] b = new byte[4096]; int n;
                    while ((n = in.read(b)) > 0) bo.write(b, 0, n);
                    in.close();
                    org.json.JSONObject j = new org.json.JSONObject(bo.toString("UTF-8"));
                    org.json.JSONObject cur = j.getJSONObject("current");
                    final int t = (int) Math.round(cur.getDouble("temperature_2m"));
                    final int kod = cur.getInt("weather_code");
                    final boolean gunduz = cur.optInt("is_day", 1) == 1;
                    org.json.JSONObject d = j.getJSONObject("daily");
                    final int mx = (int) Math.round(d.getJSONArray("temperature_2m_max").getDouble(0));
                    final int mn = (int) Math.round(d.getJSONArray("temperature_2m_min").getDouble(0));
                    getSharedPreferences("hava", MODE_PRIVATE).edit().putInt("t", t).putInt("k", kod)
                        .putBoolean("g", gunduz).putInt("mx", mx).putInt("mn", mn).putBoolean("var", true).apply();
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            havaSimge.setText(simge(kod, gunduz));
                            havaDerece.setText(t + "°");
                            havaYazi.setText(durum(kod) + "\n↑" + mx + "°  ↓" + mn + "°");
                            havaZaman = System.currentTimeMillis();
                        }
                    });
                } catch (Exception e) { /* internet yoksa eski deger kalir, 15 dk sonra yeniden dener */ }
            }
        }).start();
    }

    private static String simge(int k, boolean gunduz) {
        if (k == 0) return gunduz ? "☀️" : "🌙";
        if (k <= 2) return gunduz ? "⛅" : "☁️";
        if (k == 3) return "☁️";
        if (k == 45 || k == 48) return "🌫️";
        if (k >= 95) return "⛈️";
        if ((k >= 71 && k <= 77) || k == 85 || k == 86) return "❄️";
        return "🌧️";
    }

    private static String durum(int k) {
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

    // ---------------------------------------------------------------- karsilama
    private void karsilama() {
        kok.addView(yazi("Hoş geldiniz,", 70, Color.argb(235, 255, 255, 255), INCE), yer(SOL, 190, -2, -2));
        TextView ad = yazi("SONER KARADEMİR", 62, Color.WHITE, KALIN);
        ad.setShadowLayer(16 * o, 0, 4 * o, Color.argb(110, 0, 0, 0));
        ad.setLetterSpacing(0.03f);
        kok.addView(ad, yer(SOL - 3, 285, -2, -2));
    }

    // ---------------------------------------------------------------- uygulamalar
    private View baslik;
    private boolean ilkKez = true;

    private void uygulamalariCiz() {
        View odakli = getCurrentFocus();
        String odakPaket = odakli != null && odakli.getTag() instanceof String ? (String) odakli.getTag() : null;
        for (View k : kartlar) kok.removeView(k);
        kartlar.clear();
        if (baslik == null) {
            baslik = yazi("Uygulamalar", 50, Color.WHITE, ORTA);
            ((TextView) baslik).setShadowLayer(10 * o, 0, 2 * o, Color.argb(90, 0, 0, 0));
            kok.addView(baslik, yer(SOL, UYG_UST - 84, -2, -2));
        }

        PackageManager pm = getPackageManager();
        Intent sorgu = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER);
        List<ResolveInfo> liste = new ArrayList<>(pm.queryIntentActivities(sorgu, 0));
        final PackageManager fpm = pm;
        Collections.sort(liste, new Comparator<ResolveInfo>() {
            @Override public int compare(ResolveInfo a, ResolveInfo b) {
                int ia = SIRA.indexOf(a.activityInfo.packageName), ib = SIRA.indexOf(b.activityInfo.packageName);
                if (ia < 0) ia = 1000; if (ib < 0) ib = 1000;
                if (ia != ib) return ia - ib;
                return String.valueOf(a.loadLabel(fpm)).compareToIgnoreCase(String.valueOf(b.loadLabel(fpm)));
            }
        });

        int i = 0;
        View ilk = null, hedef = null;
        for (ResolveInfo r : liste) {
            final String paket = r.activityInfo.packageName;
            if (GIZLI.contains(paket)) continue;
            int sutun = i % 6, satir = i / 6;
            View kart = kart(pm, r);
            kart.setTag(paket);
            kok.addView(kart, yer(SOL + sutun * (KART_EN + KART_ARA), UYG_UST + satir * (KART_BOY + 40), KART_EN, KART_BOY));
            kartlar.add(kart);
            if (ilk == null) ilk = kart;
            if (paket.equals(odakPaket)) hedef = kart;
            i++;
        }
        // Ilk acilista ilk uygulama; uygulamadan donuste en son secilen uygulama secili olur.
        View odak = hedef != null ? hedef : ilk;
        if (odak != null && (ilkKez || hedef != null || odakli == null || !odakli.isAttachedToWindow())) odak.requestFocus();
        ilkKez = false;
    }

    private View kart(PackageManager pm, final ResolveInfo r) {
        FrameLayout k = new FrameLayout(this);
        k.setFocusable(true);
        k.setClipToOutline(true);
        final float yc = 12 * o;
        k.setOutlineProvider(new ViewOutlineProvider() {
            @Override public void getOutline(View v, Outline ol) { ol.setRoundRect(0, 0, v.getWidth(), v.getHeight(), yc); }
        });
        GradientDrawable zemin = new GradientDrawable();
        zemin.setColor(Color.rgb(28, 30, 48));
        zemin.setCornerRadius(yc);
        k.setBackground(zemin);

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
            FrameLayout.LayoutParams il = new FrameLayout.LayoutParams(px(76), px(76));
            il.gravity = Gravity.CENTER_HORIZONTAL; il.topMargin = px(22);
            k.addView(res, il);
            TextView ad = yazi(String.valueOf(r.loadLabel(pm)), 24, Color.WHITE, NORMAL);
            FrameLayout.LayoutParams al = new FrameLayout.LayoutParams(-2, -2);
            al.gravity = Gravity.CENTER_HORIZONTAL | Gravity.BOTTOM; al.bottomMargin = px(16);
            k.addView(ad, al);
        }

        // odaklaninca beyaz cerceve
        GradientDrawable cerceve = new GradientDrawable();
        cerceve.setCornerRadius(yc);
        cerceve.setColor(Color.TRANSPARENT);
        cerceve.setStroke(Math.max(2, px(5)), Color.WHITE);
        final View cer = new View(this);
        cer.setBackground(cerceve);
        cer.setVisibility(View.INVISIBLE);
        k.addView(cer, new FrameLayout.LayoutParams(-1, -1));
        k.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override public void onFocusChange(View v, boolean f) {
                cer.setVisibility(f ? View.VISIBLE : View.INVISIBLE);
                v.animate().scaleX(f ? 1.1f : 1f).scaleY(f ? 1.1f : 1f).translationZ(f ? 24 * o : 0).setDuration(150).start();
            }
        });

        k.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
                    .setClassName(r.activityInfo.packageName, r.activityInfo.name)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
                baslat(i);
            }
        });
        // uzun basinca uygulama bilgisi (kaldirma/izinler icin)
        k.setOnLongClickListener(new View.OnLongClickListener() {
            @Override public boolean onLongClick(View v) {
                baslat(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    android.net.Uri.parse("package:" + r.activityInfo.packageName)));
                return true;
            }
        });
        return k;
    }

    private void odakEfekti(View v, final float olcek) {
        v.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override public void onFocusChange(View x, boolean f) {
                x.animate().scaleX(f ? olcek : 1f).scaleY(f ? olcek : 1f).setDuration(150).start();
                x.invalidate();
            }
        });
    }

    private void baslat(Intent i) {
        try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (ActivityNotFoundException e) { }
    }

    @Override
    public boolean onKeyDown(int kod, KeyEvent e) {
        // Menu tusu ayarlari acar
        if (kod == KeyEvent.KEYCODE_MENU) { baslat(new Intent(Settings.ACTION_SETTINGS)); return true; }
        return super.onKeyDown(kod, e);
    }

    // ---------------------------------------------------------------- Wi-Fi
    private static final String[] WIFI_YAZI = { "Çok zayıf", "Zayıf", "Orta", "İyi", "Çok iyi" };

    private void wifiGuncelle() {
        int s = -1;
        try {
            WifiManager w = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (w != null && w.isWifiEnabled()) {
                WifiInfo bi = w.getConnectionInfo();
                if (bi != null && bi.getNetworkId() != -1) s = WifiManager.calculateSignalLevel(bi.getRssi(), 5);
            }
        } catch (Exception e) { s = -1; }
        wifi.seviye(s);
        String wy = s < 0 ? "Bağlantı yok" : WIFI_YAZI[s];
        wifiYazi.setText(wy);
        // Hava kutusu Wi-Fi yazisinin ilk harfinden baslar, saatin sonunda biter
        if (havaKutu != null) {
            float yaziSag = px(1920 - (64 + 130 + 20 + 80 + 16 + 80 + 14));
            int en = Math.round(px(1920 - 64) - (yaziSag - wifiYazi.getPaint().measureText(wy)));
            en = Math.max(en, px(450)); // en az: simge + derece + iki satirlik durum sigsin
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) havaKutu.getLayoutParams();
            if (lp.width != en) { lp.width = en; havaKutu.setLayoutParams(lp); }
        }
    }

    // ---------------------------------------------------------------- cizimler
    /**
     * Sari -> pembe -> mor -> mavi gecisli arka plan (sol alttan sag uste).
     * Bir kez bitmap'e cizilir, sonra sadece kopyalanir (hizli).
     */
    static class ArkaPlan extends View {
        private android.graphics.Bitmap resim;
        ArkaPlan(Context c) { super(c); }
        @Override protected void onSizeChanged(int w, int h, int ew, int eh) {
            if (w <= 0 || h <= 0) return;
            resim = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.RGB_565);
            Canvas c = new Canvas(resim);
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.DITHER_FLAG);
            // sari sol kenardan yukari dogru daha genis yayilir
            p.setShader(new LinearGradient(0, h, w * 0.95f, -h * 0.05f,
                new int[] { Color.rgb(214, 152, 70), Color.rgb(205, 128, 92), Color.rgb(214, 78, 146), Color.rgb(128, 46, 210), Color.rgb(32, 92, 220) },
                new float[] { 0f, 0.12f, 0.40f, 0.70f, 1f }, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, h, p);
            // renkler goz almasin diye genel hafif koyulasma
            p.setShader(null);
            p.setColor(Color.argb(38, 10, 6, 30));
            c.drawRect(0, 0, w, h, p);
            // yazilar okunsun diye ustten hafif koyulasma
            p.setShader(new LinearGradient(0, 0, 0, h * 0.5f,
                Color.argb(45, 10, 6, 40), Color.TRANSPARENT, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, h, p);
            // sag ustte yumusak isik
            p.setShader(new RadialGradient(w * 0.85f, h * 0.1f, w * 0.4f,
                Color.argb(60, 140, 200, 255), Color.TRANSPARENT, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, h, p);
        }
        @Override protected void onDraw(Canvas c) {
            if (resim != null) c.drawBitmap(resim, 0, 0, null);
        }
    }

    /** Krem kutu icinde ev simgesi. */
    static class LogoKutu extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        LogoKutu(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight(), s = w / 68f;
            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.rgb(241, 237, 229));
            c.drawRoundRect(new RectF(0, 0, w, h), 5 * s, 5 * s, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(3.2f * s);
            p.setStrokeJoin(Paint.Join.ROUND);
            p.setColor(Color.rgb(20, 64, 110));
            android.graphics.Path ev = new android.graphics.Path();
            ev.moveTo(19 * s, 33 * s); ev.lineTo(34 * s, 19 * s); ev.lineTo(49 * s, 33 * s);
            ev.lineTo(49 * s, 50 * s); ev.lineTo(19 * s, 50 * s); ev.close();
            c.drawPath(ev, p);
        }
    }

    /** Yari saydam daire icinde disli simgesi; odakta beyaz daire. */
    class DisliDugme extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        DisliDugme(Context c) { super(c); }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), cx = w / 2, s = w / 80f;
            boolean odak = isFocused();
            p.setStyle(Paint.Style.FILL);
            p.setColor(odak ? Color.WHITE : Color.argb(45, 255, 255, 255));
            c.drawCircle(cx, cx, cx, p);
            int renk = odak ? Color.rgb(40, 36, 110) : Color.WHITE;
            p.setColor(renk);
            // 8 dis
            for (int i = 0; i < 8; i++) {
                c.save();
                c.rotate(i * 45, cx, cx);
                c.drawRoundRect(new RectF(cx - 4.5f * s, cx - 20 * s, cx + 4.5f * s, cx - 11 * s), 1.5f * s, 1.5f * s, p);
                c.restore();
            }
            c.drawCircle(cx, cx, 14 * s, p);
            p.setColor(odak ? Color.WHITE : Color.rgb(50, 44, 120));
            c.drawCircle(cx, cx, 6 * s, p);
        }
    }

    /** Daire icinde Wi-Fi yaylari; seviye 0-4, -1 = bagli degil. */
    static class WifiGosterge extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF r = new RectF();
        private int seviye = -1;
        WifiGosterge(Context c) { super(c); }
        void seviye(int s) { if (s != seviye) { seviye = s; invalidate(); } }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), cx = w / 2, s = w / 80f;
            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.argb(45, 255, 255, 255));
            c.drawCircle(cx, cx, cx, p);
            int renk = seviye < 0 ? Color.rgb(255, 138, 138) : Color.WHITE;
            int yanan = seviye < 0 ? 0 : (seviye == 0 ? 1 : seviye);
            float my = cx + 12 * s;
            p.setColor(renk);
            p.setAlpha(yanan >= 1 ? 255 : 70);
            c.drawCircle(cx, my, 4.2f * s, p);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(4.6f * s);
            p.setStrokeCap(Paint.Cap.ROUND);
            float[] yr = { 11f, 19.5f, 28f };
            for (int i = 0; i < 3; i++) {
                float y = yr[i] * s;
                r.set(cx - y, my - y, cx + y, my + y);
                p.setColor(renk);
                p.setAlpha(yanan >= i + 2 ? 255 : 70);
                c.drawArc(r, -135, 90, false, p);
            }
        }
    }
}
