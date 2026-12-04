package com.karademir.sonersmarthome;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * SONER SMART HOME — Android surumu (iPhone uygulamasinin aynisi).
 * Sekmeler: Ana Sayfa, Odalar, Kameralar, Senaryolar, Ayarlar. Tum arayuz kodla kurulur (XML yok).
 */
public class Ana extends Activity {
    // ------------------------------------------------------------------ tema (iPhone ile ayni renkler)
    static final int ZEMIN = 0xFF111319, ZEMIN2 = 0xFF050508;
    static final int YUZEY = 0x10FFFFFF, CIZGI = 0x18FFFFFF;
    static final int ALTIN = 0xFFD9B06B, YAZI = 0xFFFFFFFF, SOLUK = 0x9EFFFFFF;
    static final int YESIL = 0xFF5CD18F, TURUNCU = 0xFFFAB84D, KIRMIZI = 0xFFF56B66, MAVI = 0xFF73ADFA, MOR = 0xFFAD8FFA;

    static final String VARSAYILAN_ADRES = "http://192.168.1.112:1880";
    static final int YOKLAMA_MS = 4000;
    static final int REQ_PAROLA = 41;

    final Handler h = new Handler(Looper.getMainLooper());
    final ExecutorService is = Executors.newFixedThreadPool(3);
    SharedPreferences ayar;
    String taban;

    // veri
    Veri.Durum durum;
    Veri.Termostat termo;
    List<Veri.Oda> odalar;
    Map<String, String> planOda = new HashMap<String, String>();
    List<Veri.Sahne> sahneler = new ArrayList<Veri.Sahne>();
    String hata;
    long sonGuncelleme, sonKomut;
    boolean yukleniyor;
    String sonHam = "", sonTermoHam = "";

    // arayuz durumu
    int sekme = 0;
    String odaSayfa;            // acik oda sayfasi (""= odasi belirsiz), null = oda listesi
    Veri.Kamera kameraSayfa;    // acik canli kamera
    Veri.Sahne duzenSahne;      // acik senaryo duzenleyici
    boolean duzenYeni;
    double bekleyenHedef = Double.NaN;
    boolean onde, kilitli, dogrulaniyor;

    FrameLayout kok;
    ScrollView kaydir;
    LinearLayout icerik, sekmeCubugu;
    View kilitEkrani;
    WebView web;
    float yo;

    // ------------------------------------------------------------------ yasam dongusu
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        yo = getResources().getDisplayMetrics().density;
        ayar = getSharedPreferences("ayar", MODE_PRIVATE);
        taban = ayar.getString("adres", VARSAYILAN_ADRES);
        sahneler = Veri.sahneleriOku(ayar.getString("sahneler.v1", null));
        getWindow().setStatusBarColor(ZEMIN);
        getWindow().setNavigationBarColor(ZEMIN2);

        kok = new FrameLayout(this);
        GradientDrawable zemin = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{ZEMIN, ZEMIN2});
        kok.setBackground(zemin);

        LinearLayout dikey = new LinearLayout(this);
        dikey.setOrientation(LinearLayout.VERTICAL);
        kaydir = new ScrollView(this);
        kaydir.setFillViewport(true);
        kaydir.setVerticalScrollBarEnabled(false);
        icerik = new LinearLayout(this);
        icerik.setOrientation(LinearLayout.VERTICAL);
        icerik.setPadding(dp(16), dp(12), dp(16), dp(24));
        kaydir.addView(icerik, new ViewGroup.LayoutParams(-1, -2));
        dikey.addView(kaydir, new LinearLayout.LayoutParams(-1, 0, 1));
        sekmeCubugu = new LinearLayout(this);
        sekmeCubugu.setBackgroundColor(0xF00A0B10);
        dikey.addView(sekmeCubugu, new LinearLayout.LayoutParams(-1, dp(62)));
        kok.addView(dikey, new FrameLayout.LayoutParams(-1, -1));
        setContentView(kok);

        kilitAyari();
        kilitli = kilitAcik();
        sekmeleriCiz();
        ciz();
    }

    @Override protected void onStart() {
        super.onStart();
        onde = true;
        if (kilitli && kilitAcik()) kilitGoster(true);
        else { kilitli = false; baslat(); }
    }

    @Override protected void onStop() {
        super.onStop();
        onde = false;
        h.removeCallbacks(yoklama);
        if (kilitAcik() && !dogrulaniyor) kilitli = true;
        kameraKapat();
    }

    @Override protected void onDestroy() {
        super.onDestroy();
        is.shutdownNow();
    }

    @Override public void onBackPressed() {
        if (kilitEkrani != null) { moveTaskToBack(true); return; }
        if (kameraSayfa != null) { kameraKapat(); kameraSayfa = null; ciz(); return; }
        if (duzenSahne != null) { duzenSahne = null; ciz(); return; }
        if (odaSayfa != null) { odaSayfa = null; ciz(); return; }
        if (sekme != 0) { sekmeSec(0); return; }
        super.onBackPressed();
    }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        if (kameraSayfa != null) webBoyut(); else ciz();
    }

    void baslat() {
        h.removeCallbacks(yoklama);
        if (kameraSayfa != null && web == null) ciz();
        yenile();
    }

    final Runnable yoklama = new Runnable() {
        @Override public void run() { yenile(); }
    };

    // ------------------------------------------------------------------ veri yenileme
    void yenile() {
        h.removeCallbacks(yoklama);
        if (!onde || kilitli) return;
        if (yukleniyor) { h.postDelayed(yoklama, YOKLAMA_MS); return; }
        yukleniyor = true;
        final long basla = System.currentTimeMillis();
        final String t = taban;
        final boolean planIste = odalar == null;
        final Map<String, String> elle = elleOdalar();
        is.execute(new Runnable() {
            @Override public void run() {
                String h1 = null, h2 = null, hataMetni = null;
                List<Veri.Oda> yeniOdalar = null;
                Map<String, String> yeniPlan = new HashMap<String, String>();
                Veri.Durum d = null;
                try {
                    if (planIste) {
                        try { yeniOdalar = Veri.planOdalar(Veri.istek("GET", t + "/ssh/api/plan", null, 8000), yeniPlan); }
                        catch (Exception e) { yeniOdalar = null; }
                    }
                    h1 = Veri.istek("GET", t + "/panel/api/devices", null, 8000);
                    d = Veri.cozumle(h1, planIste ? yeniPlan : planOda, elle);
                } catch (Exception e) {
                    hataMetni = "Ev Paneli'ne ulaşılamadı (" + kisa(e) + ")";
                }
                try { h2 = Veri.istek("GET", t + "/panel/api/termostat", null, 8000); } catch (Exception e) { h2 = null; }
                final String fh1 = h1, fh2 = h2, fhata = hataMetni;
                final List<Veri.Oda> fod = yeniOdalar;
                final Map<String, String> fplan = yeniPlan;
                final Veri.Durum fd = d;
                h.post(new Runnable() {
                    @Override public void run() {
                        yukleniyor = false;
                        if (fod != null && !fod.isEmpty()) { odalar = fod; planOda = fplan; }
                        else if (planIste && fd != null) { odalar = new ArrayList<Veri.Oda>(); }
                        boolean degisti = false;
                        if (basla >= sonKomut) {   // komuttan once baslayan okuma ekrani geri almasin
                            if (fd != null) {
                                if (!fh1.equals(sonHam) || durum == null) degisti = true;
                                durum = fd; sonHam = fh1; sonGuncelleme = System.currentTimeMillis();
                            }
                            if (fh2 != null && !fh2.equals(sonTermoHam)) {
                                termo = Veri.termostatCoz(fh2); sonTermoHam = fh2; degisti = true;
                            }
                        }
                        String eskiHata = hata;
                        hata = fhata;
                        if (eskiHata == null ? hata != null : !eskiHata.equals(hata)) degisti = true;
                        if (fod != null) degisti = true;
                        if (degisti && kameraSayfa == null && duzenSahne == null) ciz();
                        if (onde && !kilitli) h.postDelayed(yoklama, YOKLAMA_MS);
                    }
                });
            }
        });
    }

    static String kisa(Exception e) {
        String m = e.getMessage();
        if (e instanceof java.net.SocketTimeoutException) return "zaman aşımı";
        if (e instanceof java.net.ConnectException || e instanceof java.net.UnknownHostException) return "ev ağında değil misin?";
        return m == null ? e.getClass().getSimpleName() : m;
    }

    // ------------------------------------------------------------------ komutlar
    void komut(final Veri.Cihaz c, final String govde, final Runnable iyimser) {
        if (iyimser != null) iyimser.run();
        sonKomut = System.currentTimeMillis();
        ciz();
        final String adres = taban + "/panel/api/devices/" + c.seri;
        is.execute(new Runnable() {
            @Override public void run() {
                String sorun = null;
                try {
                    String g = Veri.istek("PUT", adres, govde, 8000);
                    JSONObject o = new JSONObject(g);
                    if (o.optInt("error", 0) != 0) sorun = c.ad + ": iHost hatası " + o.optInt("error");
                } catch (Exception e) { sorun = c.ad + ": " + kisa(e); }
                final String fs = sorun;
                h.post(new Runnable() {
                    @Override public void run() {
                        if (fs != null) { hata = fs; Toast.makeText(Ana.this, fs, Toast.LENGTH_LONG).show(); }
                        sonKomut = System.currentTimeMillis();
                        h.removeCallbacks(yoklama);
                        h.postDelayed(yoklama, 1500);
                    }
                });
            }
        });
    }

    void degistir(final Veri.Cihaz c) {
        if (!c.cevrimici) { toast(c.ad + " çevrimdışı"); return; }
        if (c.saltOkunur) {
            toast(c.ad + ": " + (c.detay == null ? "salt okunur" : c.detay) + (Veri.korumali(c.ad) ? " · değiştirilemez" : ""));
            return;
        }
        if ("perde".equals(c.tur)) { perdeMenu(c); return; }
        final boolean ac = !c.acik;
        Runnable is1 = new Runnable() {
            @Override public void run() {
                try {
                    komut(c, Veri.gucGovde(c, ac), new Runnable() { @Override public void run() { c.acik = ac; } });
                } catch (Exception e) { toast(e.getMessage()); }
            }
        };
        if (c.onayIster) onayla("Emin misin?", c.ad + " güvenlikle ilgili bir cihaz (alarm veya kamera elektriği).", ac ? "Aç" : "Kapat", is1);
        else is1.run();
    }

    void perdeMenu(final Veri.Cihaz c) {
        secim(c.ad + (c.detay == null ? "" : " · " + c.detay), new String[]{"Aç", "Durdur", "Kapat"}, new Secildi() {
            @Override public void sec(int i) {
                try {
                    if (i == 1) komut(c, Veri.durdurGovde(c), null);
                    else {
                        final boolean ac = i == 0;
                        komut(c, Veri.gucGovde(c, ac), new Runnable() {
                            @Override public void run() { c.detay = ac ? "Açılıyor…" : "Kapanıyor…"; }
                        });
                    }
                } catch (Exception e) { toast(e.getMessage()); }
            }
        });
    }

    void parlaklikPenceresi(final Veri.Cihaz c) {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(24), dp(16), dp(24), dp(8));
        final TextView deger = yazi("%" + Math.max(1, c.seviye), 28, YAZI, true);
        deger.setGravity(Gravity.CENTER);
        l.addView(deger);
        final SeekBar s = new SeekBar(this);
        s.setMax(99);
        s.setProgress(Math.max(0, c.seviye - 1));
        s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar sb, int p, boolean k) { deger.setText("%" + (p + 1)); }
            @Override public void onStartTrackingTouch(SeekBar sb) { }
            @Override public void onStopTrackingTouch(SeekBar sb) {
                final int y = sb.getProgress() + 1;
                try {
                    komut(c, Veri.parlaklikGovde(c, y), new Runnable() { @Override public void run() { c.seviye = y; c.acik = true; } });
                } catch (Exception e) { toast(e.getMessage()); }
            }
        });
        l.addView(s, new LinearLayout.LayoutParams(-1, dp(48)));
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(c.ad + " · Parlaklık").setView(l).setPositiveButton("Tamam", null).show();
    }

    void cihazMenu(final Veri.Cihaz c) {
        final List<String> ad = new ArrayList<String>();
        final List<Runnable> is1 = new ArrayList<Runnable>();
        final boolean fav = favoriler().contains(c.id);
        ad.add(fav ? "★ Favorilerden çıkar" : "☆ Favorilere ekle");
        is1.add(new Runnable() { @Override public void run() { favoriDegistir(c.id); ciz(); } });
        if (!c.saltOkunur && c.cevrimici && c.yetenek.contains("brightness")) {
            ad.add("☀ Parlaklık…");
            is1.add(new Runnable() { @Override public void run() { parlaklikPenceresi(c); } });
        }
        if (!c.saltOkunur && c.cevrimici && "perde".equals(c.tur)) {
            ad.add("↕ Aç / Durdur / Kapat…");
            is1.add(new Runnable() { @Override public void run() { perdeMenu(c); } });
        }
        ad.add("🚪 Odaya taşı…");
        is1.add(new Runnable() { @Override public void run() { odayaTasi(c); } });
        secim(c.ad, ad.toArray(new String[0]), new Secildi() {
            @Override public void sec(int i) { is1.get(i).run(); }
        });
    }

    void odayaTasi(final Veri.Cihaz c) {
        final List<Veri.Oda> l = odalar == null ? new ArrayList<Veri.Oda>() : odalar;
        String[] adlar = new String[l.size() + 1];
        for (int i = 0; i < l.size(); i++) adlar[i] = l.get(i).ad + "  ·  " + l.get(i).kat;
        adlar[l.size()] = "Odası belirsiz";
        secim(c.ad + " hangi odada?", adlar, new Secildi() {
            @Override public void sec(int i) {
                String oda = i < l.size() ? l.get(i).id : "";
                ayar.edit().putString("oda." + c.id, oda).apply();
                c.oda = oda.length() == 0 ? null : oda;
                ciz();
            }
        });
    }

    // ------------------------------------------------------------------ termostat
    void hedefDegistir(double adim) {
        if (termo == null || !termo.hedefDegisir()) return;
        double simdi = Double.isNaN(bekleyenHedef) ? termo.hedef : bekleyenHedef;
        bekleyenHedef = Veri.normalHedef(simdi + adim);
        ciz();
        h.removeCallbacks(hedefGonder);
        h.postDelayed(hedefGonder, 1500);
    }

    final Runnable hedefGonder = new Runnable() {
        @Override public void run() {
            if (Double.isNaN(bekleyenHedef)) return;
            final double v = bekleyenHedef;
            final String adres = taban + "/panel/api/termostat/hedef";
            sonKomut = System.currentTimeMillis();
            is.execute(new Runnable() {
                @Override public void run() {
                    String g = null, sorun = null;
                    try { g = Veri.istek("POST", adres, Veri.hedefGovde(v), 15000); }
                    catch (Exception e) { sorun = "Kombi: " + kisa(e); }
                    final String fg = g, fs = sorun;
                    h.post(new Runnable() {
                        @Override public void run() {
                            if (fg != null) {
                                Veri.Termostat t = Veri.termostatCoz(fg);
                                if (t.ok) { termo = t; sonTermoHam = fg; }
                                else if (termo != null) termo.hedef = v;
                            }
                            if (fs != null) toast(fs);
                            bekleyenHedef = Double.NaN;
                            sonKomut = System.currentTimeMillis();
                            ciz();
                            h.removeCallbacks(yoklama);
                            h.postDelayed(yoklama, 2000);
                        }
                    });
                }
            });
        }
    };

    // ------------------------------------------------------------------ cizim
    void sekmeleriCiz() {
        sekmeCubugu.removeAllViews();
        String[][] s = {{"🏠", "Ana Sayfa"}, {"🚪", "Odalar"}, {"📷", "Kameralar"}, {"✨", "Senaryolar"}, {"⚙", "Ayarlar"}};
        for (int i = 0; i < s.length; i++) {
            final int n = i;
            LinearLayout b = new LinearLayout(this);
            b.setOrientation(LinearLayout.VERTICAL);
            b.setGravity(Gravity.CENTER);
            TextView simge = yazi(s[i][0], 20, YAZI, false);
            simge.setGravity(Gravity.CENTER);
            if (i != sekme) simge.setAlpha(0.45f);
            TextView ad = yazi(s[i][1], 11, i == sekme ? ALTIN : SOLUK, i == sekme);
            ad.setGravity(Gravity.CENTER);
            b.addView(simge);
            b.addView(ad);
            b.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { sekmeSec(n); }
            });
            sekmeCubugu.addView(b, new LinearLayout.LayoutParams(0, -1, 1));
        }
    }

    void sekmeSec(int n) {
        if (n == sekme) {
            // ayni sekmeye dokununca alt sayfadan cik
            if (kameraSayfa != null) { kameraKapat(); kameraSayfa = null; }
            odaSayfa = null; duzenSahne = null;
        } else {
            kameraKapat(); kameraSayfa = null; odaSayfa = null; duzenSahne = null;
        }
        sekme = n;
        sekmeleriCiz();
        ciz();
        kaydir.scrollTo(0, 0);
    }

    void ciz() {
        if (icerik == null) return;
        if (kameraSayfa != null && web != null) return;   // canli goruntuyu bozma
        icerik.removeAllViews();
        switch (sekme) {
            case 0: anaSayfa(); break;
            case 1: if (odaSayfa != null) odaDetay(odaSayfa); else odaListesi(); break;
            case 2: if (kameraSayfa != null) kameraCanli(kameraSayfa); else kameraListesi(); break;
            case 3: if (duzenSahne != null) sahneDuzenleyici(); else senaryolar(); break;
            default: ayarlar();
        }
    }

    // ---- Ana Sayfa
    void anaSayfa() {
        String tarih = new SimpleDateFormat("d MMMM EEEE", Veri.TR).format(new Date());
        int saat = Integer.parseInt(new SimpleDateFormat("H", Veri.TR).format(new Date()));
        String selam = saat < 6 ? "İyi geceler" : saat < 12 ? "Günaydın" : saat < 18 ? "İyi günler" : "İyi akşamlar";
        icerik.addView(yazi(tarih.toUpperCase(Veri.TR), 12, SOLUK, true));
        icerik.addView(yazi(selam + ", Soner", 28, YAZI, true));
        TextView durumSatiri = yazi(durumSatiri(), 14, SOLUK, false);
        durumSatiri.setPadding(0, dp(2), 0, dp(14));
        icerik.addView(durumSatiri);
        hataSeridi();

        baslik("Genel Durum", null);
        List<Veri.Cihaz> isiklar = tur("isik");
        int acikIsik = 0;
        for (Veri.Cihaz c : isiklar) if (c.acik) acikIsik++;
        int kamOn = 0, kamTop = durum == null ? 0 : durum.kameralar.size();
        if (durum != null) for (Veri.Kamera k : durum.kameralar) if (k.cevrimici) kamOn++;
        List<View> karolar = new ArrayList<View>();
        karolar.add(ozetKaro("💡", "Aydınlatma", durum == null ? "—" : acikIsik + "/" + isiklar.size(), "ışık açık", ALTIN, 1));
        karolar.add(ozetKaro("📷", "Kameralar", durum == null ? "—" : kamOn + "/" + kamTop, "çevrimiçi", MAVI, 2));
        String sic = durum == null || Double.isNaN(durum.odaSicaklik) ? "—" : Veri.ondalik(durum.odaSicaklik) + "°";
        String nem = durum == null || Double.isNaN(durum.odaNem) ? "Veri yok" : "Nem %" + Math.round(durum.odaNem);
        karolar.add(ozetKaro("🌡", "Sıcaklık ve Nem", sic, nem, TURUNCU, 1));
        List<String> acikNokta = acikPencereler();
        String guv = durum == null || durum.alarmKurulu == null ? "—" : durum.alarmKurulu ? "Kurulu" : "Kapalı";
        int guvRenk = durum != null && Boolean.TRUE.equals(durum.alarmKurulu) ? KIRMIZI : YESIL;
        karolar.add(ozetKaro("🛡", "Güvenlik", guv, acikNokta.isEmpty() ? "Tüm pencereler kapalı" : acikNokta.size() + " açık nokta", guvRenk, -1));
        izgara(karolar, sutun(2));

        if (termo != null && termo.ok) kombiKarti();

        baslik("Hızlı Senaryolar", sahneler.isEmpty() ? "Kendi senaryonu oluştur" : "Düzenlemek için uzun bas");
        HorizontalScrollView yatay = new HorizontalScrollView(this);
        yatay.setHorizontalScrollBarEnabled(false);
        LinearLayout sira = new LinearLayout(this);
        for (final Veri.Sahne s : sahneler) {
            View b = sahneDugme(s.simge, s.ad, s.adimlar.size() + " adım");
            b.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { sahneCalistir(s); } });
            b.setOnLongClickListener(new View.OnLongClickListener() { @Override public boolean onLongClick(View v) { sahneMenu(s); return true; } });
            sira.addView(b, solBosluk());
        }
        View yeni = sahneDugme("＋", "Yeni senaryo", "Oluştur");
        yeni.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { sahneAc(null); } });
        sira.addView(yeni, solBosluk());
        yatay.addView(sira);
        icerik.addView(yatay);

        Set<String> fav = favoriler();
        List<Veri.Cihaz> gosterilen = new ArrayList<Veri.Cihaz>();
        if (durum != null) for (Veri.Cihaz c : durum.cihazlar) if (fav.contains(c.id)) gosterilen.add(c);
        boolean favVar = !gosterilen.isEmpty();
        if (!favVar) gosterilen = isiklar;
        baslik("Cihazlar", favVar ? "Sık kullanılanlar" : "Favori eklemek için cihaza uzun bas");
        cihazIzgara(gosterilen);
    }

    String durumSatiri() {
        if (durum == null) return hata != null ? "Bağlantı bekleniyor…" : "Yükleniyor…";
        List<String> p = new ArrayList<String>();
        List<String> acik = acikPencereler();
        if (!acik.isEmpty()) p.add("Açık: " + birlestir(acik, ", "));
        int cevrimdisi = 0;
        for (Veri.Cihaz c : durum.cihazlar) if (!c.cevrimici) cevrimdisi++;
        if (cevrimdisi > 0) p.add(cevrimdisi + " cihaz çevrimdışı");
        return p.isEmpty() ? "Evde her şey yolunda." : birlestir(p, " · ");
    }

    List<String> acikPencereler() {
        List<String> l = new ArrayList<String>();
        if (durum == null) return l;
        for (Veri.Cihaz c : durum.cihazlar)
            if (c.cevrimici && "sensor".equals(c.tur) && c.detay != null && c.detay.startsWith("Açık")) l.add(c.ad);
        return l;
    }

    void kombiKarti() {
        LinearLayout k = kart();
        LinearLayout ust = new LinearLayout(this);
        ust.setGravity(Gravity.CENTER_VERTICAL);
        ust.addView(yazi("🔥  Kombi", 17, YAZI, true), new LinearLayout.LayoutParams(0, -2, 1));
        ust.addView(yazi(Double.isNaN(termo.nem) ? "" : "Nem %" + Math.round(termo.nem), 15, SOLUK, true));
        k.addView(ust);

        LinearLayout orta = new LinearLayout(this);
        orta.setGravity(Gravity.CENTER_VERTICAL);
        orta.setPadding(0, dp(10), 0, dp(4));
        LinearLayout sol = new LinearLayout(this);
        sol.setOrientation(LinearLayout.VERTICAL);
        sol.addView(yazi(Double.isNaN(termo.sicaklik) ? "—" : Veri.ondalik(termo.sicaklik) + "°", 40, YAZI, false));
        sol.addView(yazi("Oda sıcaklığı", 13, SOLUK, false));
        orta.addView(sol, new LinearLayout.LayoutParams(0, -2, 1));

        boolean degisir = termo.hedefDegisir();
        double hedef = Double.isNaN(bekleyenHedef) ? termo.hedef : bekleyenHedef;
        TextView eksi = yuvarlakDugme("−", degisir);
        TextView arti = yuvarlakDugme("+", degisir);
        eksi.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { hedefDegistir(-0.1); } });
        arti.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { hedefDegistir(0.1); } });
        LinearLayout hedefK = new LinearLayout(this);
        hedefK.setOrientation(LinearLayout.VERTICAL);
        hedefK.setGravity(Gravity.CENTER);
        TextView hd = yazi(Veri.ondalik(hedef) + "°", 26, Double.isNaN(bekleyenHedef) ? ALTIN : TURUNCU, true);
        hd.setGravity(Gravity.CENTER);
        hedefK.addView(hd);
        TextView hy = yazi(Double.isNaN(bekleyenHedef) ? "Hedef" : "Gönderiliyor…", 12, SOLUK, false);
        hy.setGravity(Gravity.CENTER);
        hedefK.addView(hy);
        orta.addView(eksi, new LinearLayout.LayoutParams(dp(46), dp(46)));
        orta.addView(hedefK, new LinearLayout.LayoutParams(dp(92), -2));
        orta.addView(arti, new LinearLayout.LayoutParams(dp(46), dp(46)));
        k.addView(orta);

        String alt = (termo.kombi ? "● Kombi yanıyor" : "○ Beklemede") + "  ·  " + termo.secenekAdi();
        if (!termo.kontrol) alt += "  ·  Köprüde kontrol kapalı";
        else if (!degisir) alt += "  ·  Derece değiştirilemez";
        k.addView(yazi(alt, 13, termo.kombi ? TURUNCU : SOLUK, false));
        icerik.addView(k, ustBosluk(12));
    }

    // ---- Odalar
    void odaListesi() {
        icerik.addView(yazi("Odalar", 28, YAZI, true));
        hataSeridi();
        if (durum == null) { icerik.addView(yazi("Yükleniyor…", 14, SOLUK, false)); return; }
        String sonKat = null;
        List<View> karolar = new ArrayList<View>();
        List<Veri.Oda> l = odalar == null ? new ArrayList<Veri.Oda>() : odalar;
        for (final Veri.Oda o : l) {
            if (!o.kat.equals(sonKat)) {
                if (!karolar.isEmpty()) { izgara(karolar, sutun(2)); karolar = new ArrayList<View>(); }
                baslik(o.kat, null);
                sonKat = o.kat;
            }
            karolar.add(odaKaro(o.id, o.ad));
        }
        if (!karolar.isEmpty()) izgara(karolar, sutun(2));
        int belirsiz = odadakiler("").size();
        if (belirsiz > 0) {
            baslik("Diğer", null);
            List<View> d = new ArrayList<View>();
            d.add(odaKaro("", "Odası belirsiz"));
            izgara(d, sutun(2));
        }
        TextView not = yazi("Odalar 3D evdeki yerleşimden gelir. Bir cihazı başka odaya taşımak için cihaza uzun bas.", 12, SOLUK, false);
        not.setPadding(0, dp(16), 0, 0);
        icerik.addView(not);
    }

    View odaKaro(final String id, String ad) {
        List<Veri.Cihaz> l = odadakiler(id);
        int acik = 0;
        for (Veri.Cihaz c : l) if (c.acik && !"sensor".equals(c.tur)) acik++;
        LinearLayout k = kart();
        k.addView(yazi(odaSimge(ad), 24, YAZI, false));
        TextView a = yazi(ad, 16, YAZI, true);
        a.setPadding(0, dp(6), 0, 0);
        k.addView(a);
        k.addView(yazi(l.size() + " cihaz" + (acik > 0 ? " · " + acik + " açık" : ""), 13, acik > 0 ? ALTIN : SOLUK, false));
        k.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { odaSayfa = id; ciz(); kaydir.scrollTo(0, 0); }
        });
        return k;
    }

    void odaDetay(String id) {
        geriSatiri("‹ Odalar", new Runnable() { @Override public void run() { odaSayfa = null; ciz(); } });
        String ad = "Odası belirsiz";
        if (odalar != null) for (Veri.Oda o : odalar) if (o.id.equals(id)) ad = o.ad;
        icerik.addView(yazi(ad, 28, YAZI, true));
        hataSeridi();
        List<Veri.Cihaz> l = odadakiler(id);
        if (l.isEmpty()) { icerik.addView(yazi("Bu odada cihaz yok.", 14, SOLUK, false)); return; }
        List<Veri.Cihaz> kontrol = new ArrayList<Veri.Cihaz>(), sensor = new ArrayList<Veri.Cihaz>();
        for (Veri.Cihaz c : l) ("sensor".equals(c.tur) ? sensor : kontrol).add(c);
        if (!kontrol.isEmpty()) { baslik("Cihazlar", "Dokun: aç/kapa · Uzun bas: diğer"); cihazIzgara(kontrol); }
        if (!sensor.isEmpty()) { baslik("Sensörler", "Salt okunur"); cihazIzgara(sensor); }
    }

    List<Veri.Cihaz> odadakiler(String id) {
        List<Veri.Cihaz> l = new ArrayList<Veri.Cihaz>();
        if (durum == null) return l;
        Set<String> gecerli = new HashSet<String>();
        if (odalar != null) for (Veri.Oda o : odalar) gecerli.add(o.id);
        for (Veri.Cihaz c : durum.cihazlar) {
            boolean belirsiz = c.oda == null || !gecerli.contains(c.oda);
            if (id.length() == 0 ? belirsiz : id.equals(c.oda)) l.add(c);
        }
        return l;
    }

    // ---- Kameralar
    void kameraListesi() {
        icerik.addView(yazi("Kameralar", 28, YAZI, true));
        hataSeridi();
        if (durum == null) { icerik.addView(yazi("Yükleniyor…", 14, SOLUK, false)); return; }
        List<View> karolar = new ArrayList<View>();
        for (final Veri.Kamera k : durum.kameralar) {
            LinearLayout v = kart();
            LinearLayout ust = new LinearLayout(this);
            ust.setGravity(Gravity.CENTER_VERTICAL);
            ust.addView(yazi("🎥", 24, YAZI, false), new LinearLayout.LayoutParams(0, -2, 1));
            ust.addView(rozet(k.cevrimici ? "ÇEVRİMİÇİ" : "ÇEVRİMDIŞI", k.cevrimici ? YESIL : KIRMIZI));
            v.addView(ust);
            TextView a = yazi(k.ad, 15, YAZI, true);
            a.setPadding(0, dp(8), 0, 0);
            v.addView(a);
            v.addView(yazi(k.src == null ? "Canlı görüntü yok" : k.cevrimici ? "▶ Canlı izlemek için dokun" : "Kamera çevrimdışı", 13,
                k.src != null && k.cevrimici ? MAVI : SOLUK, false));
            v.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View x) {
                    if (k.src == null) { toast("Bu kameranın canlı görüntüsü yok"); return; }
                    kameraSayfa = k; ciz(); kaydir.scrollTo(0, 0);
                }
            });
            karolar.add(v);
        }
        izgara(karolar, sutun(2));

        List<Veri.Cihaz> prizler = new ArrayList<Veri.Cihaz>();
        for (Veri.Cihaz c : durum.cihazlar) if (Veri.kucuk(c.ad).contains("kamera") && !c.saltOkunur) prizler.add(c);
        if (!prizler.isEmpty()) {
            baslik("Kamera prizleri", "Açıp kapatmak onay ister");
            cihazIzgara(prizler);
        }
    }

    void kameraCanli(final Veri.Kamera k) {
        geriSatiri("‹ Kameralar", new Runnable() { @Override public void run() { kameraKapat(); kameraSayfa = null; ciz(); } });
        icerik.addView(yazi(k.ad, 24, YAZI, true));
        final TextView durumY = yazi("Bağlanıyor…", 13, SOLUK, false);
        durumY.setPadding(0, dp(2), 0, dp(10));
        icerik.addView(durumY);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.setWebChromeClient(new WebChromeClient());
        kameraDurum = durumY;
        web.addJavascriptInterface(new Kopru(), "APP");
        final String src = k.src;
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String u) { v.evaluateJavascript("ac('" + src + "')", null); }
        });
        GradientDrawable g = new GradientDrawable();
        g.setColor(Color.BLACK);
        g.setCornerRadius(dp(16));
        FrameLayout cerceve = new FrameLayout(this);
        cerceve.setBackground(g);
        cerceve.setClipToOutline(true);
        cerceve.addView(web, new FrameLayout.LayoutParams(-1, -1));
        icerik.addView(cerceve, new LinearLayout.LayoutParams(-1, webYukseklik()));
        web.loadDataWithBaseURL(taban + "/", OYNATICI, "text/html", "utf-8", null);

        TextView not = yazi("Görüntü Ev Paneli'nin kamera aktarmasından gelir; yalnız ev Wi-Fi'ında çalışır. Telefonu yan çevirince büyür.", 12, SOLUK, false);
        not.setPadding(0, dp(12), 0, 0);
        icerik.addView(not);
    }

    TextView kameraDurum;

    /** Oynatici sayfasinin durum bildirimi (APP.durum). */
    public class Kopru {
        @android.webkit.JavascriptInterface public void durum(final String s) {
            h.post(new Runnable() {
                @Override public void run() {
                    TextView d = kameraDurum;
                    if (d == null || s == null) return;
                    if (s.equals("oynuyor")) { d.setText("● CANLI · sessiz"); d.setTextColor(KIRMIZI); }
                    else if (s.equals("hlsyok")) { d.setText("Oynatıcı yüklenemedi (internet?)"); d.setTextColor(SOLUK); }
                    else if (s.equals("takildi")) { d.setText("Görüntü takıldı, yeniden açılıyor…"); d.setTextColor(SOLUK); }
                    else if (s.startsWith("hata")) { d.setText("Bağlantı koptu, yeniden deneniyor…"); d.setTextColor(SOLUK); }
                }
            });
        }
    }

    int webYukseklik() {
        int w = getResources().getDisplayMetrics().widthPixels - dp(32);
        int hh = getResources().getDisplayMetrics().heightPixels - dp(200);
        return Math.max(dp(180), Math.min(w * 9 / 16, hh));
    }

    void webBoyut() {
        if (web == null || web.getParent() == null) return;
        View c = (View) web.getParent();
        ViewGroup.LayoutParams lp = c.getLayoutParams();
        lp.height = webYukseklik();
        c.setLayoutParams(lp);
    }

    void kameraKapat() {
        if (web == null) return;
        try {
            web.evaluateJavascript("ac(null)", null);
            web.stopLoading();
            web.loadUrl("about:blank");
            if (web.getParent() != null) ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        } catch (Exception e) { }
        web = null;
    }

    // Kapi sayfasi ve TV uygulamasiyla ayni yontem: /kapi/api/stream.m3u8?src=<ad>&mp4 + hls.js
    static final String OYNATICI = "<!doctype html><html><head><meta name=viewport content='width=device-width'>"
        + "<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;background:#000}</style></head>"
        + "<body><video id=v muted autoplay playsinline></video>"
        + "<script src='https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js'></script><script>"
        + "var v=document.getElementById('v'),hls=null,src=null,son=-1,tak=0,bildirildi=false;"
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
        + "var u='/kapi/api/stream.m3u8?src='+s+'&mp4&_='+Date.now();"
        + "if(window.Hls&&Hls.isSupported()){hls=new Hls({liveSyncDurationCount:2,liveMaxLatencyDurationCount:5,"
        + "maxBufferLength:6,backBufferLength:2,nudgeMaxRetry:10,enableWorker:true,lowLatencyMode:false,"
        + "fragLoadPolicy:{default:{maxTimeToFirstByteMs:15000,maxLoadTimeMs:30000,"
        + "timeoutRetry:{maxNumRetry:6,retryDelayMs:500,maxRetryDelayMs:2000},"
        + "errorRetry:{maxNumRetry:20,retryDelayMs:700,maxRetryDelayMs:2000,shouldRetry:function(c,n){return n<20}}}},"
        + "playlistLoadPolicy:{default:{maxTimeToFirstByteMs:10000,maxLoadTimeMs:20000,"
        + "timeoutRetry:{maxNumRetry:4,retryDelayMs:500,maxRetryDelayMs:2000},"
        + "errorRetry:{maxNumRetry:8,retryDelayMs:700,maxRetryDelayMs:2000,shouldRetry:function(c,n){return n<8}}}}});"
        + "hls.on(Hls.Events.ERROR,function(e,x){if(x.fatal){if(x.type==='mediaError'&&!x.kurtarildi){x.kurtarildi=1;try{hls.recoverMediaError();return}catch(q){}}"
        + "APP.durum('hata');setTimeout(function(){if(src===s)ac(s)},3000)}});"
        + "hls.loadSource(u);hls.attachMedia(v)}else if(v.canPlayType('application/vnd.apple.mpegurl')){v.src=u}else{APP.durum('hlsyok')}"
        + "oyna();son=-1;tak=0}"
        + "function oyna(){v.muted=true;var p=v.play();if(p&&p.catch)p.catch(function(){})}"
        + "v.addEventListener('playing',function(){if(!bildirildi){bildirildi=true;APP.durum('oynuyor')}});"
        + "setInterval(function(){if(!src)return;if(v.paused)oyna();"
        + "if(v.currentTime===son){if(++tak>=3){APP.durum('takildi');ac(src)}}else{tak=0;son=v.currentTime}"
        + "if(v.buffered.length){var e=v.buffered.end(v.buffered.length-1);if(e-v.currentTime>6)v.currentTime=e-1}},5000);"
        + "</script></body></html>";

    // ---- Senaryolar
    static final Object[][] EV_SAHNELERI = {
        {4, "🪟", "Perdeleri Aç", false}, {7, "🌙", "Perdeleri Kapat", false}, {1, "💡", "Işıkları Kapat", false},
        {3, "📷", "Kameraları Aç", true}, {2, "📷", "Kameraları Kapat", true}};

    void senaryolar() {
        icerik.addView(yazi("Senaryolar", 28, YAZI, true));
        hataSeridi();
        baslik("Benim senaryolarım", "Sadece bu telefonda saklanır · Uzun bas: düzenle/sil");
        List<View> karolar = new ArrayList<View>();
        for (final Veri.Sahne s : sahneler) {
            LinearLayout k = kart();
            k.addView(yazi(s.simge, 24, YAZI, false));
            TextView a = yazi(s.ad, 15, YAZI, true);
            a.setPadding(0, dp(6), 0, 0);
            k.addView(a);
            k.addView(yazi(s.adimlar.size() + " adım", 13, SOLUK, false));
            k.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { sahneCalistir(s); } });
            k.setOnLongClickListener(new View.OnLongClickListener() { @Override public boolean onLongClick(View v) { sahneMenu(s); return true; } });
            karolar.add(k);
        }
        LinearLayout yeni = kart();
        yeni.addView(yazi("＋", 24, ALTIN, true));
        TextView ya = yazi("Yeni senaryo", 15, ALTIN, true);
        ya.setPadding(0, dp(6), 0, 0);
        yeni.addView(ya);
        yeni.addView(yazi("Işık, priz, perde, kombi", 13, SOLUK, false));
        yeni.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { sahneAc(null); } });
        karolar.add(yeni);
        izgara(karolar, sutun(2));

        baslik("Ev senaryoları", "iHost'taki hazır senaryolar");
        List<View> ev = new ArrayList<View>();
        for (final Object[] s : EV_SAHNELERI) {
            LinearLayout k = kart();
            k.addView(yazi((String) s[1], 24, YAZI, false));
            TextView a = yazi((String) s[2], 15, YAZI, true);
            a.setPadding(0, dp(6), 0, 0);
            k.addView(a);
            k.addView(yazi((Boolean) s[3] ? "Onay ister" : "Dokun: çalıştır", 13, SOLUK, false));
            k.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    Runnable r = new Runnable() { @Override public void run() { evSahnesi((Integer) s[0], (String) s[2]); } };
                    if ((Boolean) s[3]) onayla("Emin misin?", s[2] + " — kamera elektriği değişir.", "Çalıştır", r);
                    else r.run();
                }
            });
            ev.add(k);
        }
        izgara(ev, sutun(2));
    }

    void evSahnesi(int sid, final String ad) {
        final String adres = taban + "/tema/api/sahne/" + sid;
        toast(ad + " çalışıyor…");
        is.execute(new Runnable() {
            @Override public void run() {
                String m;
                try {
                    JSONObject o = new JSONObject(Veri.istek("POST", adres, "{}", 15000));
                    m = o.optBoolean("ok") ? ad + " ✓" : ad + ": iHost hata verdi";
                } catch (Exception e) { m = ad + ": " + kisa(e); }
                final String fm = m;
                h.post(new Runnable() {
                    @Override public void run() { toast(fm); h.removeCallbacks(yoklama); h.postDelayed(yoklama, 2000); }
                });
            }
        });
    }

    void sahneMenu(final Veri.Sahne s) {
        secim(s.ad, new String[]{"▶ Çalıştır", "✎ Düzenle", "🗑 Sil"}, new Secildi() {
            @Override public void sec(int i) {
                if (i == 0) sahneCalistir(s);
                else if (i == 1) sahneAc(s);
                else onayla("Silinsin mi?", s.ad + " senaryosu silinir (cihazlara bir şey olmaz).", "Sil", new Runnable() {
                    @Override public void run() { sahneler.remove(s); sahneKaydet(); ciz(); }
                });
            }
        });
    }

    void sahneAc(Veri.Sahne s) {
        Veri.Sahne kopya = new Veri.Sahne();
        if (s == null) { kopya.id = "yerel.sahne." + System.currentTimeMillis(); kopya.ad = ""; kopya.simge = "🏠"; duzenYeni = true; }
        else {
            kopya.id = s.id; kopya.ad = s.ad; kopya.simge = s.simge; duzenYeni = false;
            for (Veri.Adim a : s.adimlar) {
                Veri.Adim b = new Veri.Adim();
                b.tur = a.tur; b.cihazId = a.cihazId; b.ac = a.ac; b.deger = a.deger;
                kopya.adimlar.add(b);
            }
        }
        duzenSahne = kopya;
        kameraKapat(); kameraSayfa = null;
        sekme = 3;
        sekmeleriCiz();
        ciz();
        kaydir.scrollTo(0, 0);
    }

    static final String[] SIMGELER = {"🏠", "🌙", "☀", "🎬", "🚶", "🛏", "🍽", "🛋", "💡", "⏻"};

    void sahneDuzenleyici() {
        final Veri.Sahne s = duzenSahne;
        geriSatiri("‹ Vazgeç", new Runnable() { @Override public void run() { duzenSahne = null; ciz(); } });
        icerik.addView(yazi(duzenYeni ? "Yeni senaryo" : "Senaryoyu düzenle", 26, YAZI, true));

        baslik("Ad", null);
        EditText ad = girdi(s.ad, "ör. Film Gecesi");
        ad.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence a, int b, int c, int d) { }
            @Override public void onTextChanged(CharSequence a, int b, int c, int d) { s.ad = a.toString(); }
            @Override public void afterTextChanged(Editable e) { }
        });
        icerik.addView(ad, new LinearLayout.LayoutParams(-1, dp(50)));

        baslik("Simge", null);
        HorizontalScrollView yatay = new HorizontalScrollView(this);
        yatay.setHorizontalScrollBarEnabled(false);
        LinearLayout sira = new LinearLayout(this);
        for (final String sm : SIMGELER) {
            TextView t = yazi(sm, 22, YAZI, false);
            t.setGravity(Gravity.CENTER);
            t.setBackground(yuvarlak(sm.equals(s.simge) ? 0x40D9B06B : YUZEY, sm.equals(s.simge) ? ALTIN : CIZGI, 14));
            t.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { s.simge = sm; ciz(); } });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(50), dp(50));
            lp.rightMargin = dp(8);
            sira.addView(t, lp);
        }
        yatay.addView(sira);
        icerik.addView(yatay);

        baslik("Adımlar", "Sırayla çalışır; biri hata verirse diğerleri denenir");
        for (int i = 0; i < s.adimlar.size(); i++) {
            final Veri.Adim a = s.adimlar.get(i);
            LinearLayout satir = kart();
            satir.setOrientation(LinearLayout.HORIZONTAL);
            satir.setGravity(Gravity.CENTER_VERTICAL);
            satir.addView(yazi((i + 1) + ".  " + adimMetni(a), 15, YAZI, false), new LinearLayout.LayoutParams(0, -2, 1));
            TextView sil = yazi("✕", 18, KIRMIZI, true);
            sil.setPadding(dp(12), dp(4), dp(4), dp(4));
            sil.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { s.adimlar.remove(a); ciz(); } });
            satir.addView(sil);
            icerik.addView(satir, ustBosluk(8));
        }
        TextView ekle = dugme("＋ Adım ekle", false);
        ekle.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { adimEkle(); } });
        icerik.addView(ekle, ustBosluk(10));

        TextView kaydet = dugme("Kaydet", true);
        kaydet.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                if (s.ad.trim().length() == 0) { toast("Senaryoya bir ad ver"); return; }
                if (s.adimlar.isEmpty()) { toast("En az bir adım ekle"); return; }
                s.ad = s.ad.trim();
                boolean bulundu = false;
                for (int i = 0; i < sahneler.size(); i++)
                    if (sahneler.get(i).id.equals(s.id)) { sahneler.set(i, s); bulundu = true; }
                if (!bulundu) sahneler.add(s);
                sahneKaydet();
                duzenSahne = null;
                toast("Kaydedildi");
                ciz();
            }
        });
        icerik.addView(kaydet, ustBosluk(20));
        TextView not = yazi("Alarm, kamera prizleri, sensörler ve Isıtma Modu senaryoya eklenemez.", 12, SOLUK, false);
        not.setPadding(0, dp(10), 0, 0);
        icerik.addView(not);
    }

    void adimEkle() {
        final List<Veri.Cihaz> uygun = new ArrayList<Veri.Cihaz>();
        if (durum != null) for (Veri.Cihaz c : durum.cihazlar) if (!c.saltOkunur && !c.onayIster) uygun.add(c);
        final boolean kombi = termo != null && termo.ok;
        String[] adlar = new String[uygun.size() + (kombi ? 1 : 0)];
        for (int i = 0; i < uygun.size(); i++) adlar[i] = simge(uygun.get(i)) + "  " + uygun.get(i).ad;
        if (kombi) adlar[uygun.size()] = "🔥  Kombi hedef derece";
        if (adlar.length == 0) { toast("Cihaz listesi henüz gelmedi"); return; }
        secim("Hangi cihaz?", adlar, new Secildi() {
            @Override public void sec(int i) {
                if (i >= uygun.size()) { kombiAdimi(); return; }
                final Veri.Cihaz c = uygun.get(i);
                final boolean parlak = c.yetenek.contains("brightness");
                String[] secenek = parlak ? new String[]{"Aç", "Kapat", "Parlaklık %25", "Parlaklık %50", "Parlaklık %75", "Parlaklık %100"}
                    : new String[]{"Aç", "Kapat"};
                secim(c.ad, secenek, new Secildi() {
                    @Override public void sec(int j) {
                        Veri.Adim a = new Veri.Adim();
                        a.cihazId = c.id;
                        if (j < 2) { a.tur = "guc"; a.ac = j == 0; }
                        else { a.tur = "seviye"; a.deger = (j - 1) * 25; }
                        duzenSahne.adimlar.add(a);
                        ciz();
                    }
                });
            }
        });
    }

    void kombiAdimi() {
        final double[] d = new double[17];
        String[] adlar = new String[d.length];
        for (int i = 0; i < d.length; i++) { d[i] = 17 + i * 0.5; adlar[i] = Veri.ondalik(d[i]) + "°"; }
        secim("Kombi hedef derece", adlar, new Secildi() {
            @Override public void sec(int i) {
                Veri.Adim a = new Veri.Adim();
                a.tur = "termostat"; a.cihazId = "termostat"; a.deger = d[i];
                duzenSahne.adimlar.add(a);
                ciz();
            }
        });
    }

    String adimMetni(Veri.Adim a) {
        if ("termostat".equals(a.tur)) return "🔥 Kombi → " + Veri.ondalik(a.deger) + "°";
        Veri.Cihaz c = cihazBul(a.cihazId);
        String ad = c == null ? "(cihaz bulunamadı)" : simge(c) + " " + c.ad;
        if ("seviye".equals(a.tur)) return ad + " → %" + Math.round(a.deger);
        return ad + " → " + (a.ac ? "Aç" : "Kapat");
    }

    void sahneCalistir(final Veri.Sahne s) {
        final Map<String, Veri.Cihaz> harita = new HashMap<String, Veri.Cihaz>();
        if (durum != null) for (Veri.Cihaz c : durum.cihazlar) harita.put(c.id, c);
        final boolean kombiOk = termo != null && termo.hedefDegisir();
        final String t = taban;
        toast(s.ad + " çalışıyor…");
        sonKomut = System.currentTimeMillis();
        is.execute(new Runnable() {
            @Override public void run() {
                int tamam = 0, hataSay = 0, atla = 0;
                for (Veri.Adim a : s.adimlar) {
                    try {
                        if ("termostat".equals(a.tur)) {
                            if (!kombiOk) { atla++; continue; }
                            Veri.istek("POST", t + "/panel/api/termostat/hedef", Veri.hedefGovde(a.deger), 15000);
                            tamam++;
                            continue;
                        }
                        Veri.Cihaz c = harita.get(a.cihazId);
                        // calisirken de yeniden kontrol: olmayan, salt okunur ve kritik cihazlar atlanir
                        if (c == null || c.saltOkunur || c.onayIster || !c.cevrimici) { atla++; continue; }
                        String g = "seviye".equals(a.tur) && c.yetenek.contains("brightness")
                            ? Veri.parlaklikGovde(c, (int) Math.round(a.deger)) : Veri.gucGovde(c, "seviye".equals(a.tur) || a.ac);
                        JSONObject o = new JSONObject(Veri.istek("PUT", t + "/panel/api/devices/" + c.seri, g, 8000));
                        if (o.optInt("error", 0) == 0) tamam++; else hataSay++;
                    } catch (Exception e) { hataSay++; }
                }
                String m = s.ad + ": " + tamam + " adım tamam" + (hataSay > 0 ? " · " + hataSay + " hata" : "") + (atla > 0 ? " · " + atla + " atlandı" : "");
                final String fm = m;
                h.post(new Runnable() {
                    @Override public void run() {
                        toast(fm);
                        sonKomut = System.currentTimeMillis();
                        h.removeCallbacks(yoklama);
                        h.postDelayed(yoklama, 1500);
                    }
                });
            }
        });
    }

    void sahneKaydet() { ayar.edit().putString("sahneler.v1", Veri.sahneleriYaz(sahneler)).apply(); }

    // ---- Ayarlar
    void ayarlar() {
        icerik.addView(yazi("Ayarlar", 28, YAZI, true));

        baslik("Bağlantı", "Ev Paneli (Node-RED) adresi");
        final EditText adres = girdi(taban, VARSAYILAN_ADRES);
        adres.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        icerik.addView(adres, new LinearLayout.LayoutParams(-1, dp(50)));
        LinearLayout sira = new LinearLayout(this);
        TextView kaydet = dugme("Kaydet", true);
        TextView dene = dugme("Bağlantıyı dene", false);
        LinearLayout.LayoutParams a = new LinearLayout.LayoutParams(0, dp(48), 1);
        LinearLayout.LayoutParams b = new LinearLayout.LayoutParams(0, dp(48), 1);
        b.leftMargin = dp(10);
        sira.addView(kaydet, a);
        sira.addView(dene, b);
        icerik.addView(sira, ustBosluk(10));
        kaydet.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                String y = adres.getText().toString().trim();
                while (y.endsWith("/")) y = y.substring(0, y.length() - 1);
                if (!y.startsWith("http://") && !y.startsWith("https://")) { toast("Adres http:// ile başlamalı"); return; }
                taban = y;
                ayar.edit().putString("adres", y).apply();
                odalar = null; sonHam = ""; sonTermoHam = "";
                toast("Kaydedildi");
                yenile();
            }
        });
        dene.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                final String y = adres.getText().toString().trim().replaceAll("/+$", "");
                toast("Deneniyor…");
                is.execute(new Runnable() {
                    @Override public void run() {
                        String m;
                        try {
                            Veri.Durum d = Veri.cozumle(Veri.istek("GET", y + "/panel/api/devices", null, 8000), Veri.bos(), Veri.bos());
                            m = "Bağlantı tamam: " + d.cihazlar.size() + " cihaz, " + d.kameralar.size() + " kamera";
                        } catch (Exception e) { m = "Bağlanamadı: " + kisa(e); }
                        final String fm = m;
                        h.post(new Runnable() { @Override public void run() { toast(fm); } });
                    }
                });
            }
        });

        baslik("Veri", null);
        LinearLayout v = kart();
        v.addView(satir("Son güncelleme", sonGuncelleme == 0 ? "—" : new SimpleDateFormat("HH:mm:ss", Veri.TR).format(new Date(sonGuncelleme))));
        v.addView(satir("Cihaz", durum == null ? "—" : durum.cihazlar.size() + " (" + (durum.kameralar.size()) + " kamera)"));
        v.addView(satir("Yenileme", "Ekran açıkken 4 sn'de bir"));
        icerik.addView(v);
        TextView yen = dugme("Verileri yenile", false);
        yen.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { sonHam = ""; odalar = null; yenile(); toast("Yenileniyor…"); }
        });
        icerik.addView(yen, ustBosluk(10));

        baslik("Güvenlik", null);
        LinearLayout g = kart();
        LinearLayout ks = new LinearLayout(this);
        ks.setGravity(Gravity.CENTER_VERTICAL);
        ks.addView(yazi("🔒  Parmak izi / yüz ile kilit", 16, YAZI, false), new LinearLayout.LayoutParams(0, -2, 1));
        final Switch anahtar = new Switch(this);
        anahtar.setChecked(kilitAcik());
        anahtar.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) {
                final boolean istek = anahtar.isChecked();
                anahtar.setChecked(!istek);   // dogrulama basarili olursa degisir
                dogrula(new Runnable() {
                    @Override public void run() {
                        ayar.edit().putBoolean("kilit.acik", istek).apply();
                        kilitAyari();
                        toast(istek ? "Kilit açıldı" : "Kilit kapatıldı");
                        ciz();
                    }
                });
            }
        });
        ks.addView(anahtar);
        g.addView(ks);
        g.addView(yazi("Açıkken uygulama her açılışta ve arka plandan dönüşte kilit ister. Açmak ve kapatmak için de doğrulama gerekir. "
            + "Parmak izi/yüz olmazsa telefonun ekran kilidi (PIN/desen) kullanılır. Parola uygulamaya gelmez.", 12, SOLUK, false));
        icerik.addView(g);

        baslik("Kurallar", null);
        LinearLayout kr = kart();
        kr.addView(yazi("Işık, anahtar, priz ve perde kontrol edilebilir. Sensörler ve Cosa Isıtma Modu salt okunurdur; "
            + "alarm ve kamera prizleri onay ister. Kombinin yalnızca hedef derecesi değiştirilir.", 13, SOLUK, false));
        icerik.addView(kr);

        baslik("Hakkında", null);
        LinearLayout hk = kart();
        hk.addView(satir("Uygulama", "SONER SMART HOME"));
        String surum = "—";
        try { surum = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { }
        hk.addView(satir("Sürüm", surum + " · Android"));
        hk.addView(satir("Tema", "Koyu"));
        hk.addView(satir("Dil", "Türkçe"));
        icerik.addView(hk);
    }

    // ------------------------------------------------------------------ kilit
    boolean kilitAcik() { return ayar.getBoolean("kilit.acik", false); }

    void kilitAyari() {
        // kilit aciksa son kullanilanlar listesinde icerik gorunmesin
        if (kilitAcik()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    void kilitGoster(boolean hemenSor) {
        if (kilitEkrani == null) {
            LinearLayout l = new LinearLayout(this);
            l.setOrientation(LinearLayout.VERTICAL);
            l.setGravity(Gravity.CENTER);
            l.setBackgroundColor(ZEMIN);
            l.setClickable(true);
            TextView s = yazi("🔒", 56, YAZI, false);
            s.setGravity(Gravity.CENTER);
            l.addView(s);
            TextView a = yazi("SONER SMART HOME", 20, YAZI, true);
            a.setGravity(Gravity.CENTER);
            a.setPadding(0, dp(12), 0, dp(4));
            l.addView(a);
            TextView b = yazi("Uygulama kilitli", 14, SOLUK, false);
            b.setGravity(Gravity.CENTER);
            l.addView(b);
            TextView d = dugme("Kilidi aç", true);
            d.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { kilidiAc(); } });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(220), dp(50));
            lp.topMargin = dp(28);
            l.addView(d, lp);
            kilitEkrani = l;
            kok.addView(l, new FrameLayout.LayoutParams(-1, -1));
        }
        if (hemenSor) h.postDelayed(new Runnable() {
            @Override public void run() { if (kilitli && kilitEkrani != null && onde) kilidiAc(); }
        }, 300);
    }

    void kilidiAc() {
        if (dogrulaniyor) return;
        dogrula(new Runnable() {
            @Override public void run() {
                kilitli = false;
                if (kilitEkrani != null) { kok.removeView(kilitEkrani); kilitEkrani = null; }
                baslat();
            }
        });
    }

    Runnable dogrulamaSonrasi;

    void dogrula(final Runnable basarili) {
        dogrulamaSonrasi = basarili;
        dogrulaniyor = true;
        if (Build.VERSION.SDK_INT >= 28) {
            try {
                BiometricPrompt p = new BiometricPrompt.Builder(this)
                    .setTitle("SONER SMART HOME")
                    .setSubtitle("Kimliğini doğrula")
                    .setNegativeButton("Ekran kilidi ile", getMainExecutor(), new DialogInterface.OnClickListener() {
                        @Override public void onClick(DialogInterface d, int w) { parolaIle(); }
                    }).build();
                p.authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { dogrulandi(); }
                    @Override public void onAuthenticationError(int kod, CharSequence m) {
                        // 5 iptal, 10 kullanici vazgecti, 13 olumsuz dugme: bekle. Digerleri (parmak izi yok vb.): ekran kilidi
                        if (kod == 5 || kod == 10 || kod == 13) dogrulaniyor = false;
                        else parolaIle();
                    }
                });
                return;
            } catch (Exception e) { /* biyometri yoksa ekran kilidine dus */ }
        }
        parolaIle();
    }

    void parolaIle() {
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km == null || !km.isKeyguardSecure()) {
            dogrulaniyor = false;
            toast("Telefonda ekran kilidi (PIN/desen) ayarlı değil; kilit kullanılamaz");
            if (kilitEkrani != null) { ayar.edit().putBoolean("kilit.acik", false).apply(); kilitAyari(); dogrulandi(); }
            return;
        }
        Intent i = km.createConfirmDeviceCredentialIntent("SONER SMART HOME", "Kilidi açmak için ekran kilidini gir");
        if (i == null) { dogrulaniyor = false; return; }
        startActivityForResult(i, REQ_PAROLA);
    }

    @Override protected void onActivityResult(int req, int sonuc, Intent veri) {
        super.onActivityResult(req, sonuc, veri);
        if (req != REQ_PAROLA) return;
        if (sonuc == RESULT_OK) dogrulandi();
        else dogrulaniyor = false;
    }

    void dogrulandi() {
        dogrulaniyor = false;
        Runnable r = dogrulamaSonrasi;
        dogrulamaSonrasi = null;
        if (r != null) r.run();
    }

    // ------------------------------------------------------------------ ortak arayuz parcalari
    void cihazIzgara(List<Veri.Cihaz> l) {
        List<View> karolar = new ArrayList<View>();
        for (Veri.Cihaz c : l) karolar.add(cihazKaro(c));
        if (karolar.isEmpty()) { icerik.addView(yazi("Cihaz yok.", 14, SOLUK, false)); return; }
        izgara(karolar, sutun(2));
    }

    View cihazKaro(final Veri.Cihaz c) {
        boolean parlak = c.acik && !"sensor".equals(c.tur) && c.cevrimici;
        boolean uyari = "sensor".equals(c.tur) && c.acik && c.cevrimici;
        int renk = uyari ? KIRMIZI : "perde".equals(c.tur) ? MOR : "priz".equals(c.tur) ? YESIL : ALTIN;
        LinearLayout k = new LinearLayout(this);
        k.setOrientation(LinearLayout.VERTICAL);
        k.setPadding(dp(14), dp(14), dp(14), dp(14));
        k.setBackground(yuvarlak(parlak ? (renk & 0x00FFFFFF) | 0x2E000000 : YUZEY, parlak ? (renk & 0x00FFFFFF) | 0x80000000 : CIZGI, 20));
        LinearLayout ust = new LinearLayout(this);
        ust.setGravity(Gravity.CENTER_VERTICAL);
        TextView s = yazi(simge(c), 20, YAZI, false);
        s.setGravity(Gravity.CENTER);
        s.setBackground(yuvarlak(parlak || uyari ? renk : 0x1AFFFFFF, 0, 99));
        ust.addView(s, new LinearLayout.LayoutParams(dp(40), dp(40)));
        View bos = new View(this);
        ust.addView(bos, new LinearLayout.LayoutParams(0, 1, 1));
        if (!c.cevrimici) ust.addView(rozet("ÇEVRİMDIŞI", KIRMIZI));
        else if (c.onayIster) ust.addView(yazi("🔐", 14, YAZI, false));
        else if (favoriler().contains(c.id)) ust.addView(yazi("★", 14, ALTIN, false));
        k.addView(ust);
        TextView ad = yazi(c.ad, 15, YAZI, true);
        ad.setMaxLines(2);
        ad.setPadding(0, dp(10), 0, 0);
        k.addView(ad);
        k.addView(yazi(cihazDetay(c), 13, parlak ? renk : uyari ? KIRMIZI : SOLUK, false));
        k.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { degistir(c); } });
        k.setOnLongClickListener(new View.OnLongClickListener() { @Override public boolean onLongClick(View v) { cihazMenu(c); return true; } });
        return k;
    }

    String cihazDetay(Veri.Cihaz c) {
        if (!c.cevrimici) return "Çevrimdışı";
        if (c.detay != null) return c.detay;
        String t = c.acik ? "Açık" : "Kapalı";
        if (c.acik && c.seviye > 0 && c.yetenek.contains("brightness")) t += " · %" + c.seviye;
        return t;
    }

    String simge(Veri.Cihaz c) {
        String k = Veri.kucuk(c.ad);
        if (k.contains("pencere")) return "🪟";
        if (k.contains("hareket")) return "🚶";
        if (k.contains("sıcaklı")) return "🌡";
        if (k.contains("kombi") || k.contains("ısıtma")) return "🔥";
        if (k.contains("alarm kur ")) return "🆘";
        if (k.contains("alarm")) return "🛡";
        if (k.contains("ışık seviye")) return "🔆";
        if (k.contains("kumanda")) return "🎛";
        if (k.contains("kamera")) return "📷";
        if (k.contains("süpürge")) return "🤖";
        if (k.contains("vantilatör")) return "🌀";
        if (k.contains("tablet")) return "📱";
        if (k.contains("led")) return "🌈";
        if ("perde".equals(c.tur)) return "🪟";
        if ("isik".equals(c.tur)) return "💡";
        if ("priz".equals(c.tur)) return "🔌";
        if ("sensor".equals(c.tur)) return "📟";
        return "⏻";
    }

    static String odaSimge(String ad) {
        String k = Veri.kucuk(ad);
        if (k.contains("oturma")) return "🛋";
        if (k.contains("yemek")) return "🍽";
        if (k.contains("mutfak")) return "🍳";
        if (k.contains("yatak")) return "🛏";
        if (k.contains("çocuk")) return "🧸";
        if (k.contains("hol") || k.contains("koridor")) return "🚪";
        return "📦";
    }

    View ozetKaro(String simge, String baslik, String deger, String detay, final int renk, final int hedefSekme) {
        LinearLayout k = kart();
        LinearLayout ust = new LinearLayout(this);
        ust.setGravity(Gravity.CENTER_VERTICAL);
        TextView s = yazi(simge, 16, YAZI, false);
        s.setGravity(Gravity.CENTER);
        s.setBackground(yuvarlak((renk & 0x00FFFFFF) | 0x40000000, 0, 99));
        ust.addView(s, new LinearLayout.LayoutParams(dp(32), dp(32)));
        TextView b = yazi(baslik, 13, SOLUK, true);
        b.setPadding(dp(8), 0, 0, 0);
        ust.addView(b);
        k.addView(ust);
        TextView d = yazi(deger, 26, YAZI, true);
        d.setPadding(0, dp(8), 0, 0);
        k.addView(d);
        k.addView(yazi(detay, 12, SOLUK, false));
        if (hedefSekme >= 0) k.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { sekmeSec(hedefSekme); } });
        return k;
    }

    View sahneDugme(String simge, String ad, String alt) {
        LinearLayout k = kart();
        k.addView(yazi(simge, 22, YAZI, false));
        TextView a = yazi(ad, 14, YAZI, true);
        a.setPadding(0, dp(6), 0, 0);
        a.setMaxLines(1);
        k.addView(a);
        k.addView(yazi(alt, 12, SOLUK, false));
        k.setMinimumWidth(dp(130));
        return k;
    }

    void baslik(String b, String alt) {
        TextView t = yazi(b, 19, YAZI, true);
        t.setPadding(0, dp(22), 0, alt == null ? dp(10) : 0);
        icerik.addView(t);
        if (alt != null) {
            TextView a = yazi(alt, 12, SOLUK, false);
            a.setPadding(0, dp(2), 0, dp(10));
            icerik.addView(a);
        }
    }

    void hataSeridi() {
        if (hata == null) return;
        LinearLayout k = new LinearLayout(this);
        k.setPadding(dp(14), dp(12), dp(14), dp(12));
        k.setBackground(yuvarlak(0x33F56B66, 0x66F56B66, 14));
        k.addView(yazi("⚠  " + hata, 13, YAZI, false));
        icerik.addView(k, ustBosluk(8));
    }

    void geriSatiri(String metin, final Runnable r) {
        TextView t = yazi(metin, 16, ALTIN, true);
        t.setPadding(0, dp(4), dp(20), dp(10));
        t.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { r.run(); } });
        icerik.addView(t);
    }

    void izgara(List<View> karolar, int sut) {
        for (int i = 0; i < karolar.size(); i += sut) {
            LinearLayout sira = new LinearLayout(this);
            for (int j = 0; j < sut; j++) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, -1, 1);
                if (j > 0) lp.leftMargin = dp(12);
                if (i + j < karolar.size()) sira.addView(karolar.get(i + j), lp);
                else sira.addView(new View(this), lp);
            }
            LinearLayout.LayoutParams s = new LinearLayout.LayoutParams(-1, -2);
            if (i > 0) s.topMargin = dp(12);
            icerik.addView(sira, s);
        }
    }

    /** Telefonda 2, tablette daha fazla sutun. */
    int sutun(int en) {
        float gen = getResources().getDisplayMetrics().widthPixels / yo;
        return Math.max(en, (int) (gen / 190));
    }

    LinearLayout kart() {
        LinearLayout k = new LinearLayout(this);
        k.setOrientation(LinearLayout.VERTICAL);
        k.setPadding(dp(14), dp(14), dp(14), dp(14));
        k.setBackground(yuvarlak(YUZEY, CIZGI, 20));
        return k;
    }

    LinearLayout satir(String sol, String sag) {
        LinearLayout l = new LinearLayout(this);
        l.setPadding(0, dp(6), 0, dp(6));
        l.addView(yazi(sol, 15, YAZI, false), new LinearLayout.LayoutParams(0, -2, 1));
        l.addView(yazi(sag, 15, SOLUK, false));
        return l;
    }

    TextView rozet(String m, int renk) {
        TextView t = yazi(m, 10, renk, true);
        t.setPadding(dp(8), dp(3), dp(8), dp(3));
        t.setBackground(yuvarlak((renk & 0x00FFFFFF) | 0x26000000, 0, 99));
        return t;
    }

    TextView dugme(String m, boolean ana) {
        TextView t = yazi(m, 15, ana ? 0xFF1A1408 : ALTIN, true);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(16), dp(13), dp(16), dp(13));
        t.setBackground(yuvarlak(ana ? ALTIN : 0x1FD9B06B, ana ? 0 : 0x66D9B06B, 14));
        return t;
    }

    TextView yuvarlakDugme(String m, boolean etkin) {
        TextView t = yazi(m, 24, etkin ? YAZI : 0x44FFFFFF, true);
        t.setGravity(Gravity.CENTER);
        t.setBackground(yuvarlak(0x1FFFFFFF, CIZGI, 99));
        t.setEnabled(etkin);
        return t;
    }

    EditText girdi(String deger, String ipucu) {
        EditText e = new EditText(this);
        e.setText(deger);
        e.setHint(ipucu);
        e.setSingleLine(true);
        e.setTextColor(YAZI);
        e.setHintTextColor(0x55FFFFFF);
        e.setTextSize(16);
        e.setPadding(dp(14), 0, dp(14), 0);
        e.setBackground(yuvarlak(YUZEY, CIZGI, 14));
        return e;
    }

    TextView yazi(String m, float boy, int renk, boolean kalin) {
        TextView t = new TextView(this);
        t.setText(m);
        t.setTextSize(boy);
        t.setTextColor(renk);
        if (kalin) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return t;
    }

    GradientDrawable yuvarlak(int dolgu, int cizgi, int kose) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(dolgu);
        g.setCornerRadius(dp(kose));
        if (cizgi != 0) g.setStroke(Math.max(1, dp(1) / 1), cizgi);
        return g;
    }

    LinearLayout.LayoutParams ustBosluk(int b) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(b);
        return lp;
    }

    LinearLayout.LayoutParams solBosluk() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
        lp.rightMargin = dp(12);
        return lp;
    }

    interface Secildi { void sec(int i); }

    void secim(String baslik, String[] secenekler, final Secildi s) {
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(baslik)
            .setItems(secenekler, new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) { s.sec(w); }
            })
            .setNegativeButton("Vazgeç", null)
            .show();
    }

    void onayla(String baslik, String mesaj, String evet, final Runnable r) {
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(baslik).setMessage(mesaj)
            .setPositiveButton(evet, new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) { r.run(); }
            })
            .setNegativeButton("Vazgeç", null)
            .show();
    }

    // ------------------------------------------------------------------ kucuk yardimcilar
    List<Veri.Cihaz> tur(String t) {
        List<Veri.Cihaz> l = new ArrayList<Veri.Cihaz>();
        if (durum != null) for (Veri.Cihaz c : durum.cihazlar) if (t.equals(c.tur)) l.add(c);
        return l;
    }

    Veri.Cihaz cihazBul(String id) {
        if (durum != null) for (Veri.Cihaz c : durum.cihazlar) if (c.id.equals(id)) return c;
        return null;
    }

    Set<String> favoriler() { return new HashSet<String>(ayar.getStringSet("favoriler", new HashSet<String>())); }

    void favoriDegistir(String id) {
        Set<String> f = favoriler();
        if (!f.remove(id)) f.add(id);
        ayar.edit().putStringSet("favoriler", f).apply();
    }

    Map<String, String> elleOdalar() {
        Map<String, String> m = new HashMap<String, String>();
        for (Map.Entry<String, ?> e : ayar.getAll().entrySet())
            if (e.getKey().startsWith("oda.") && e.getValue() instanceof String) m.put(e.getKey().substring(4), (String) e.getValue());
        return m;
    }

    static String birlestir(List<String> l, String ara) {
        StringBuilder b = new StringBuilder();
        for (String s : l) { if (b.length() > 0) b.append(ara); b.append(s); }
        return b.toString();
    }

    void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_SHORT).show(); }

    int dp(int v) { return Math.round(v * yo); }
}
