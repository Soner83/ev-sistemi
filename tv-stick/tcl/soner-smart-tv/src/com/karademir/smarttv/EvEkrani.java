package com.karademir.smarttv;

import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Akilli Ev: solda odalar, sagda o odanin cihazlari.
 * Veri: Ev Paneli API'si (GET /panel/api/devices, PUT /panel/api/devices/<seri>), oda yerlesimi: /ssh/api/plan.
 * Kurallar: sensorler ve Isitma Modu salt okunur; adinda alarm/kamera gecenler onay ister.
 * Yalnizca ekran acikken 3 sn'de bir okur.
 */
class EvEkrani extends AltEkran {
    static final String TABAN = "http://192.168.1.112:1880";
    static final Locale TR = new Locale("tr");
    static final List<String> TUR_SIRA = java.util.Arrays.asList(
        "isik", "anahtar", "priz", "perde", "iklim", "kontak", "hareket", "sensor");

    /** Uygulamadaki cihaz (iki kanalli anahtarlarda her kanal ayri). */
    static class Cihaz {
        String id, seri, kanal, ad, tur, oda, detay;
        boolean cevrimici = true, acik, salt, onay, parlaklik, sensor;
        int seviye = -1;
    }

    // veri
    private final List<Cihaz> cihazlar = new ArrayList<>();
    private final Map<String, String> odaAdi = new LinkedHashMap<>();   // id -> ad (plan sirasi)
    private final Map<String, String> odaKat = new HashMap<>();
    private final Map<String, String> yerlesim = new HashMap<>();       // seri[.kanal] -> oda
    private final Map<String, Object[]> bekleyen = new HashMap<>();     // id -> {acik, bitis}
    private JSONObject termostat;
    private boolean planVar = false, ilkVeri = false;

    // arayuz
    private LinearLayout odaListe, izgara;
    private ScrollView izgaraKay;
    private TextView ozetIklim, ozetKombi, ozetPencere, durumYazi;
    private final Map<String, TextView> odaSayac = new HashMap<>();
    private final List<View> odaSatirlari = new ArrayList<>();
    private String seciliOda = "acik";
    private View seciliSatir;
    private final Map<String, Kart> kartlar = new HashMap<>();

    EvEkrani(Ana a) { super(a); }

    // ================================================================ kurulum
    @Override void kur() {
        // zemin: ana ekranin gecisli arka plani (kok'te alttaki ArkaPlan) gorunur - 2026-12-06
        // Sol panel
        FrameLayout yan = new FrameLayout(a);
        yan.setBackgroundColor(Ana.CAM1);
        addView(yan, a.yer(0, 0, 420, -1));
        TextView geri = a.yazi("‹  GERİ · ANA EKRAN", 17, Ana.COK_SOLUK, Ana.NORMAL);
        geri.setLetterSpacing(0.12f);
        yan.addView(geri, a.yer(40, 56, -2, -2));
        yan.addView(a.yazi("Akıllı Ev", 40, Ana.YAZI, Ana.ORTA), a.yer(40, 100, -2, -2));
        ScrollView ok = new ScrollView(a);
        ok.setVerticalScrollBarEnabled(false);
        ok.setFocusable(false);
        ok.setClipToPadding(false);
        ok.setPadding(0, a.px(8), 0, a.px(40));
        odaListe = new LinearLayout(a);
        odaListe.setOrientation(LinearLayout.VERTICAL);
        ok.addView(odaListe, new FrameLayout.LayoutParams(-1, -2));
        yan.addView(ok, a.yer(30, 170, 360, 1080 - 170));

        // Sag: ozet haplari
        LinearLayout ozet = new LinearLayout(a);
        ozet.setGravity(Gravity.CENTER_VERTICAL);
        ozetIklim = hapEkle(ozet, false);
        ozetKombi = hapEkle(ozet, true);
        ozetPencere = hapEkle(ozet, true);
        addView(ozet, a.yer(420 + 72, 56, -2, 64));
        durumYazi = a.yazi("", 18, Ana.COK_SOLUK, Ana.NORMAL);
        addView(durumYazi, a.sagdan(72, 78, -2, -2));

        // Sag: cihaz izgarasi
        izgaraKay = new ScrollView(a);
        izgaraKay.setVerticalScrollBarEnabled(false);
        izgaraKay.setFocusable(false);
        izgaraKay.setClipToPadding(false);
        izgaraKay.setClipChildren(false);
        izgaraKay.setPadding(a.px(12), a.px(14), a.px(12), a.px(40));
        izgara = new LinearLayout(a);
        izgara.setOrientation(LinearLayout.VERTICAL);
        izgara.setClipChildren(false);
        izgaraKay.addView(izgara, new FrameLayout.LayoutParams(-1, -2));
        addView(izgaraKay, a.yer(420 + 72 - 12, 150, 1920 - 420 - 144 + 24, 1080 - 150 - 100));

        ipucu(new String[][] { { "OK", "Aç / kapat" }, { "OK basılı tut", "Parlaklık" }, { "GERİ", "Ana ekran" } }, 420 + 72);
        TextView not = a.yazi("Alarm ve kamera prizleri onay ister · sensörler yalnız gösterilir", 18, Ana.COK_SOLUK, Ana.NORMAL);
        FrameLayout.LayoutParams nl = a.sagdan(72, 0, -2, -2);
        nl.gravity = Gravity.BOTTOM | Gravity.RIGHT; nl.topMargin = 0; nl.bottomMargin = a.px(46);
        addView(not, nl);
        odalariCiz();
    }

    TextView hapEkle(LinearLayout l, boolean bosluk) {
        LinearLayout h = a.hap();
        TextView t = a.yazi("…", 22, Ana.SOLUK, Ana.NORMAL);
        h.addView(t);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, a.px(64));
        if (bosluk) lp.leftMargin = a.px(24);
        h.setPadding(a.px(28), 0, a.px(28), 0);
        h.setBackground(a.kutu(Ana.CAM1, 32, Ana.CIZGI));
        l.addView(h, lp);
        return t;
    }

    @Override void basla() {
        durumYazi.setText("Bağlanıyor…");
        if (!planVar) planGetir();
        h.post(dongu);
        h.post(termoDongu);
        if (seciliSatir != null) seciliSatir.requestFocus();
        else if (!odaSatirlari.isEmpty()) odaSatirlari.get(0).requestFocus();
    }

    private final Runnable dongu = new Runnable() {
        @Override public void run() { cihazlariGetir(); h.postDelayed(this, 3000); }
    };
    private final Runnable termoDongu = new Runnable() {
        @Override public void run() { termostatGetir(); h.postDelayed(this, 6000); }
    };

    // ================================================================ veri
    void planGetir() {
        istek("GET", TABAN + "/ssh/api/plan", null, new Sonuc() {
            @Override public void geldi(String g) {
                if (g == null) return;
                try {
                    JSONObject p = new JSONObject(g).getJSONObject("plan");
                    JSONArray katlar = p.getJSONArray("katlar");
                    odaAdi.clear();
                    for (int i = 0; i < katlar.length(); i++) {
                        JSONObject k = katlar.getJSONObject(i);
                        JSONArray od = k.getJSONArray("odalar");
                        for (int j = 0; j < od.length(); j++) {
                            JSONObject o = od.getJSONObject(j);
                            odaAdi.put(o.getString("id"), o.getString("ad"));
                            odaKat.put(o.getString("id"), k.optString("ad"));
                        }
                    }
                    JSONArray c = p.getJSONArray("cihazlar");
                    for (int i = 0; i < c.length(); i++) {
                        JSONObject o = c.getJSONObject(i);
                        String kanal = o.isNull("kanal") ? null : o.optString("kanal");
                        yerlesim.put(o.getString("seri") + (kanal != null ? "." + kanal : ""), o.isNull("oda") ? "" : o.getString("oda"));
                    }
                    planVar = true;
                    for (Cihaz d : cihazlar) d.oda = odaBul(d);
                    odalariCiz();
                } catch (Exception e) { }
            }
        });
    }

    String odaBul(Cihaz d) {
        String o = yerlesim.get(d.id);
        if (o == null) o = yerlesim.get(d.seri);
        return o == null || o.isEmpty() || !odaAdi.containsKey(o) ? "diger" : o;
    }

    void cihazlariGetir() {
        istek("GET", TABAN + "/panel/api/devices", null, new Sonuc() {
            @Override public void geldi(String g) {
                if (g == null) { durumYazi.setText("● Bağlantı yok, yeniden deneniyor"); durumYazi.setTextColor(Ana.KIRMIZI); return; }
                try {
                    List<Cihaz> yeni = cevir(new JSONObject(g).getJSONObject("data").getJSONArray("device_list"));
                    cihazlar.clear(); cihazlar.addAll(yeni);
                    durumYazi.setText("● Canlı");
                    durumYazi.setTextColor(Ana.YESIL);
                    if (!ilkVeri) {
                        ilkVeri = true;
                        // Satirlari yalniz "Odasi belirsiz" satiri gerekiyorsa yeniden kur (odak kaymasin)
                        boolean digerVar = false;
                        for (Cihaz c : cihazlar) if ("diger".equals(c.oda)) digerVar = true;
                        odalariCiz();
                    }
                    guncelle();
                } catch (Exception e) { durumYazi.setText("● Veri okunamadı"); durumYazi.setTextColor(Ana.VURGU); }
            }
        });
    }

    void termostatGetir() {
        istek("GET", TABAN + "/panel/api/termostat", null, new Sonuc() {
            @Override public void geldi(String g) {
                try { termostat = new JSONObject(g); if (!termostat.optBoolean("ok")) termostat = null; }
                catch (Exception e) { termostat = null; }
                ozetYaz();
                Kart k = kartlar.get("kombi");
                if (k != null) k.ciz(kombiCihaz());
            }
        });
    }

    /** iHost kaydini uygulama cihazlarina cevirir (web surumundeki kurallarla ayni). */
    List<Cihaz> cevir(JSONArray l) throws Exception {
        List<Cihaz> sonuc = new ArrayList<>();
        long simdi = System.currentTimeMillis();
        for (int i = 0; i < l.length(); i++) {
            JSONObject d = l.getJSONObject(i);
            String kat = d.optString("display_category");
            if (kat.equals("bridge") || kat.equals("camera") || kat.equals("button")) continue;
            JSONObject st = d.optJSONObject("state");
            if (st == null) st = new JSONObject();
            List<String> yet = new ArrayList<>();
            JSONArray ya = d.optJSONArray("capabilities");
            for (int k = 0; ya != null && k < ya.length(); k++) yet.add(ya.getJSONObject(k).optString("capability"));
            String hamAd = d.optString("name");
            boolean cevrim = d.optBoolean("online", true);
            String seri = d.optString("serial_number");

            if (kat.equals("curtain")) {
                Cihaz c = yeni(seri, null, hamAd, "perde", cevrim);
                int p = deger(st, "percentage", "percentage");
                // Bu evde percentage = kapalilik: 0 tam acik, 100 tam kapali (2026-11-28'de dogrulandi)
                c.seviye = p; c.acik = p >= 0 && p < 100;
                c.detay = p < 0 ? "—" : p == 0 ? "Açık" : p >= 100 ? "Kapalı" : "%" + (100 - p) + " açık";
                sonuc.add(c);
            } else if (kat.equals("contactSensor")) {
                Cihaz c = yeni(seri, null, hamAd, "kontak", cevrim);
                JSONObject ct = st.optJSONObject("contact");
                int pil = deger(st, "battery", "battery");
                c.acik = ct != null && ct.optBoolean("contact");
                c.detay = ct == null ? "—" : c.acik ? "Açık" : "Kapalı";
                if (pil == 0) c.detay = "Pil bitti"; else if (pil > 0 && pil <= 20) c.detay += " · Pil %" + pil;
                sonuc.add(c);
            } else if (kat.equals("motionSensor")) {
                Cihaz c = yeni(seri, null, hamAd, "hareket", cevrim);
                JSONObject m = st.optJSONObject("motion");
                c.acik = m != null && m.optBoolean("motion");
                c.detay = m == null ? "—" : c.acik ? "Hareket var" : "Hareket yok";
                sonuc.add(c);
            } else if (kat.equals("temperatureAndHumiditySensor")) {
                Cihaz c = yeni(seri, null, hamAd, "iklim", cevrim);
                JSONObject t = st.optJSONObject("temperature"), n = st.optJSONObject("humidity");
                c.detay = (t != null ? String.format(TR, "%.1f°", t.optDouble("temperature")) : "—") + (n != null ? "  ·  Nem %" + n.optInt("humidity") : "");
                sonuc.add(c);
            } else if (kat.equals("sensor")) {
                Cihaz c = yeni(seri, null, hamAd, "sensor", cevrim);
                JSONObject il = st.optJSONObject("illumination"), dt = st.optJSONObject("detect");
                if (il != null) c.detay = "Işık " + Math.round(il.optDouble("illumination")) + " lx";
                else { c.acik = dt != null && dt.optBoolean("detected"); c.detay = dt == null ? "—" : c.acik ? "Evet" : "Hayır"; }
                if (hamAd.contains("KOMBİ")) c.detay = dt == null ? "—" : c.acik ? "Yanıyor" : "Beklemede";
                sonuc.add(c);
            } else if (kat.equals("light")) {
                Cihaz c = yeni(seri, null, hamAd, "isik", cevrim);
                c.acik = "on".equals(metin(st, "power", "powerState"));
                c.parlaklik = yet.contains("brightness");
                c.seviye = deger(st, "brightness", "brightness");
                c.detay = c.acik ? (c.seviye >= 0 ? "Açık · %" + c.seviye : "Açık") : "Kapalı";
                sonuc.add(c);
            } else {
                JSONObject tg = st.optJSONObject("toggle");
                JSONObject adlar = d.optJSONObject("toggle_names");
                if (yet.contains("toggle") && tg != null && tg.length() > 0) {
                    List<String> ks = new ArrayList<>();
                    JSONArray nm = tg.names();
                    for (int k = 0; k < nm.length(); k++) ks.add(nm.getString(k));
                    java.util.Collections.sort(ks);
                    for (String k : ks) {
                        String kAd = adlar != null ? adlar.optString(k, "") : "";
                        Cihaz c = yeni(seri, k, kAd.trim().isEmpty() ? hamAd + " " + k : kAd, turTahmin(kAd.isEmpty() ? hamAd : kAd), cevrim);
                        c.acik = "on".equals(tg.getJSONObject(k).optString("toggleState"));
                        c.detay = c.acik ? "Açık" : "Kapalı";
                        sonuc.add(c);
                    }
                } else if (yet.contains("power")) {
                    Cihaz c = yeni(seri, null, hamAd, turTahmin(hamAd), cevrim);
                    c.acik = "on".equals(metin(st, "power", "powerState"));
                    c.detay = c.acik ? "Açık" : "Kapalı";
                    if (hamAd.toUpperCase(TR).contains("ISITMA MODU")) { c.salt = true; c.detay = (c.acik ? "Açık" : "Kapalı") + " · yalnız gösterilir"; }
                    sonuc.add(c);
                }
            }
        }
        for (Cihaz c : sonuc) {
            c.oda = odaBul(c);
            if (!c.cevrimici) c.detay = "Çevrimdışı";
            // Komuttan hemen sonra eski durum gelirse kisa sure yeni durumu tut
            Object[] b = bekleyen.get(c.id);
            if (b != null) {
                if ((Long) b[1] < simdi || c.acik == (Boolean) b[0]) bekleyen.remove(c.id);
                else { c.acik = (Boolean) b[0]; c.detay = c.acik ? "Açılıyor…" : "Kapanıyor…"; }
            }
        }
        return sonuc;
    }

    Cihaz yeni(String seri, String kanal, String hamAd, String tur, boolean cevrim) {
        Cihaz c = new Cihaz();
        c.seri = seri; c.kanal = kanal; c.id = kanal != null ? seri + "." + kanal : seri;
        c.ad = temizAd(hamAd); c.tur = tur; c.cevrimici = cevrim;
        c.sensor = !(tur.equals("isik") || tur.equals("anahtar") || tur.equals("priz") || tur.equals("perde"));
        c.salt = c.sensor;
        String k = c.ad.toLowerCase(TR);
        c.onay = !c.salt && (k.contains("alarm") || k.contains("kamera"));
        return c;
    }

    static int deger(JSONObject st, String a, String b) {
        JSONObject o = st.optJSONObject(a);
        return o == null || !o.has(b) ? -1 : (int) Math.round(o.optDouble(b));
    }

    static String metin(JSONObject st, String a, String b) {
        JSONObject o = st.optJSONObject(a);
        return o == null ? null : o.optString(b, null);
    }

    static String turTahmin(String ad) {
        String k = ad.toUpperCase(TR);
        if (k.contains("💡") || k.contains("🌈") || k.contains("LED") || k.contains("LAMBA")) return "isik";
        if (k.contains("🔌") || k.contains("PRİZ") || k.contains("ŞARJ")) return "priz";
        return "anahtar";
    }

    /** "💡 YATAK O. " -> "Yatak Odası", "🌈 TV LED" -> "Tv Led". */
    static String temizAd(String s) {
        int i = 0;
        while (i < s.length() && !Character.isLetterOrDigit(s.codePointAt(i))) i += Character.charCount(s.codePointAt(i));
        String t = s.substring(i).trim().replace(" O.", " ODASI");
        if (t.startsWith("O. ")) t = "OTURMA " + t.substring(3);   // "O. PENCERESİ" (Zigbee) -> "Oturma Penceresi"
        if (t.startsWith("M. ")) t = "MUTFAK " + t.substring(3);
        if (t.isEmpty()) return s.trim();
        StringBuilder b = new StringBuilder();
        for (String p : t.toLowerCase(TR).split(" ")) {
            if (p.isEmpty()) continue;
            if (b.length() > 0) b.append(' ');
            b.append(p.substring(0, 1).toUpperCase(TR)).append(p.substring(1));
        }
        return b.toString().replace("Odasi", "Odası");
    }

    // ================================================================ odalar
    /** Sabit satirlar + plandaki odalar. */
    void odalariCiz() {
        boolean odakListede = seciliSatir != null && seciliSatir.isFocused();
        odaListe.removeAllViews();
        odaSatirlari.clear();
        odaSayac.clear();
        View eskiSecili = seciliSatir;
        seciliSatir = null;
        odaSatiri("acik", "Açık olanlar");
        String kat = null;
        for (Map.Entry<String, String> e : odaAdi.entrySet()) {
            String k = odaKat.get(e.getKey());
            if (k != null && !k.equals(kat)) { kat = k; katBasligi(k); }
            boolean bos = ilkVeri;
            for (Cihaz c : cihazlar) if (e.getKey().equals(c.oda)) { bos = false; break; }
            if (bos) continue; // cihazi olmayan oda gosterilmez
            odaSatiri(e.getKey(), e.getValue());
        }
        katBasligi("Diğer");
        odaSatiri("iklim", "Kombi ve sensörler");
        boolean digerVar = false;
        for (Cihaz c : cihazlar) if ("diger".equals(c.oda)) digerVar = true;
        if (digerVar || !planVar) odaSatiri("diger", planVar ? "Odası belirsiz" : "Tüm cihazlar");
        for (View v : odaSatirlari) if (seciliOda.equals(v.getTag())) seciliSatir = v;
        if (seciliSatir == null && !odaSatirlari.isEmpty()) { seciliSatir = odaSatirlari.get(0); seciliOda = (String) seciliSatir.getTag(); }
        satirGorunum();
        if ((odakListede || a.getCurrentFocus() == null || a.getCurrentFocus() == eskiSecili) && seciliSatir != null && getVisibility() == VISIBLE) seciliSatir.requestFocus();
        izgaraCiz();
    }

    void katBasligi(String k) {
        TextView t = a.yazi(k.toUpperCase(TR), 15, Ana.COK_SOLUK, Ana.ORTA);
        t.setLetterSpacing(0.15f);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
        lp.leftMargin = a.px(24); lp.topMargin = a.px(18); lp.bottomMargin = a.px(8);
        odaListe.addView(t, lp);
    }

    void odaSatiri(final String id, String ad) {
        final FrameLayout s = new FrameLayout(a);
        s.setTag(id);
        s.setFocusable(true);
        TextView t = a.yazi(ad, 23, Ana.SOLUK, Ana.NORMAL);
        t.setTag("ad");
        FrameLayout.LayoutParams tl = new FrameLayout.LayoutParams(-2, -2);
        tl.gravity = Gravity.CENTER_VERTICAL; tl.leftMargin = a.px(24);
        s.addView(t, tl);
        TextView say = a.yazi("", 18, Ana.COK_SOLUK, Ana.NORMAL);
        say.setTag("say");
        FrameLayout.LayoutParams sl = new FrameLayout.LayoutParams(-2, -2);
        sl.gravity = Gravity.CENTER_VERTICAL | Gravity.RIGHT; sl.rightMargin = a.px(24);
        s.addView(say, sl);
        odaSayac.put(id, say);
        s.setOnFocusChangeListener(new View.OnFocusChangeListener() {
            @Override public void onFocusChange(View v, boolean f) {
                if (f && !id.equals(seciliOda)) { seciliOda = id; seciliSatir = s; izgaraCiz(); }
                if (f) seciliSatir = s;
                satirGorunum();
            }
        });
        s.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { ilkKart(); }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, a.px(60));
        lp.bottomMargin = a.px(6);
        odaListe.addView(s, lp);
        odaSatirlari.add(s);
    }

    /** Odakli satir beyaz; secili ama odak kartlardaysa koyu gri. */
    void satirGorunum() {
        for (View v : odaSatirlari) {
            boolean odak = v.isFocused(), secili = v == seciliSatir;
            v.setBackground(odak ? a.kutu(Color.WHITE, 16, 0) : secili ? a.kutu(Ana.CAM_SEC, 16, 0) : null);
            ((TextView) v.findViewWithTag("ad")).setTextColor(odak ? Color.rgb(17, 17, 17) : secili ? Ana.YAZI : Ana.SOLUK);
            ((TextView) v.findViewWithTag("say")).setTextColor(odak ? Color.rgb(85, 85, 85) : Ana.COK_SOLUK);
        }
    }

    void ilkKart() {
        if (izgara.getChildCount() > 0) {
            View s = ((LinearLayout) izgara.getChildAt(0)).getChildAt(0);
            if (s != null) s.requestFocus();
        }
    }

    List<Cihaz> odaCihazlari(String oda) {
        List<Cihaz> l = new ArrayList<>();
        for (Cihaz c : cihazlar) {
            boolean al;
            if (oda.equals("acik")) al = !c.sensor && !c.salt && c.acik && c.cevrimici;
            else if (oda.equals("iklim")) {
                String ak = c.ad.toLowerCase(TR);
                al = c.sensor && !ak.contains("alarm") && !ak.contains("hub"); // alarm ve hub Hol'de
            }
            else if (oda.equals("diger")) al = !planVar || "diger".equals(c.oda);
            else al = oda.equals(c.oda);
            if (al) l.add(c);
        }
        if (oda.equals("iklim")) l.add(kombiCihaz());
        // Sira (kullanici istegi 2026-11-28): ayni adlar yan yana -> "aile"ye gore
        // (Pencereler bir arada, Hareketler bir arada, digerleri ilk kelimeye gore: Kombi, Alarm, Hub, Tablet...).
        // Kamera prizleri kendi icinde en sonda. Ailede once kontrol edilenler, sonra salt okunurlar.
        final java.text.Collator kar = java.text.Collator.getInstance(TR);
        java.util.Collections.sort(l, new java.util.Comparator<Cihaz>() {
            boolean kamera(Cihaz c) { return c.ad.toLowerCase(TR).contains("kamera"); }
            String aile(Cihaz c) {
                String k = c.ad.toLowerCase(TR);
                if (k.contains("pencere")) return "pencere";
                if (k.contains("hareket")) return "hareket";
                int b = k.indexOf(' ');
                return b < 0 ? k : k.substring(0, b);
            }
            @Override public int compare(Cihaz x, Cihaz y) {
                int d = (kamera(x) ? 1 : 0) - (kamera(y) ? 1 : 0);
                if (d == 0) d = kar.compare(aile(x), aile(y));
                if (d == 0) d = ((x.sensor || x.salt) && !x.tur.equals("kombi") ? 1 : 0) - ((y.sensor || y.salt) && !y.tur.equals("kombi") ? 1 : 0);
                return d != 0 ? d : kar.compare(x.ad, y.ad);
            }
        });
        return l;
    }

    // ================================================================ izgara
    static final int SUTUN = 4, KART_EN = 321, KART_BOY = 170, ARA = 24;

    void izgaraCiz() {
        izgara.removeAllViews();
        kartlar.clear();
        List<Cihaz> ogeler = odaCihazlari(seciliOda);
        if (ogeler.isEmpty()) {
            TextView t = a.yazi(!ilkVeri ? "Cihazlar yükleniyor…" : seciliOda.equals("acik") ? "Şu an açık cihaz yok" : "Bu odada cihaz yok", 24, Ana.COK_SOLUK, Ana.NORMAL);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
            lp.topMargin = a.px(40); lp.leftMargin = a.px(4);
            izgara.addView(t, lp);
            sayaclar();
            return;
        }
        LinearLayout satir = null;
        for (int i = 0; i < ogeler.size(); i++) {
            if (i % SUTUN == 0) {
                satir = new LinearLayout(a);
                satir.setClipChildren(false);
                LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(-2, a.px(KART_BOY));
                if (i > 0) sl.topMargin = a.px(ARA);
                izgara.addView(satir, sl);
            }
            Cihaz o = ogeler.get(i);
            Kart k = new Kart(a);
            k.ciz(o);
            kartlar.put(o.id, k);
            if (i % SUTUN == 0 && seciliSatir != null) {
                k.setId(View.generateViewId());
                if (seciliSatir.getId() == View.NO_ID) seciliSatir.setId(View.generateViewId());
                k.setNextFocusLeftId(seciliSatir.getId());
            }
            LinearLayout.LayoutParams kl = new LinearLayout.LayoutParams(a.px(KART_EN), a.px(KART_BOY));
            if (i % SUTUN > 0) kl.leftMargin = a.px(ARA);
            satir.addView(k, kl);
        }
        izgaraKay.scrollTo(0, 0);
        // Oda satirindan saga basinca hep ilk kart
        View ilkK = ((LinearLayout) izgara.getChildAt(0)).getChildAt(0);
        if (ilkK.getId() == View.NO_ID) ilkK.setId(View.generateViewId());
        if (seciliSatir != null) seciliSatir.setNextFocusRightId(ilkK.getId());
        sayaclar();
    }

    /** Yoklamadan sonra: kartlari yerinde gunceller (odak kaybolmaz). */
    void guncelle() {
        boolean yapiDegisti = false;
        List<Cihaz> l = odaCihazlari(seciliOda);
        int beklenen = l.size();
        if (beklenen != kartlar.size()) yapiDegisti = true;
        for (Cihaz c : l) { Kart k = kartlar.get(c.id); if (k == null) yapiDegisti = true; else k.ciz(c); }
        // "Acik olanlar"da kapanan kart hemen kaybolmasin (odak kacmasin): sadece odak izgarada degilse yeniden ciz
        if (yapiDegisti && !izgaraOdakta()) izgaraCiz();
        else sayaclar();
        ozetYaz();
    }

    boolean izgaraOdakta() {
        View f = a.getCurrentFocus();
        while (f != null) { if (f == izgara) return true; f = f.getParent() instanceof View ? (View) f.getParent() : null; }
        return false;
    }

    void sayaclar() {
        for (Map.Entry<String, TextView> e : odaSayac.entrySet()) {
            int acik = 0, top = 0;
            for (Cihaz c : odaCihazlari(e.getKey())) { top++; if (!c.sensor && !c.salt && c.acik && c.cevrimici) acik++; }
            String id = e.getKey();
            e.getValue().setText(!ilkVeri ? "" : id.equals("acik") ? String.valueOf(acik) : id.equals("iklim") ? String.valueOf(top) : acik > 0 ? acik + " açık" : top == 0 ? "—" : "");
        }
    }

    void ozetYaz() {
        if (termostat != null) {
            ozetIklim.setText(a.vurgulu(String.format(TR, "%.1f°", termostat.optDouble("sicaklik")), String.format(TR, "  ·  Nem %%%d", Math.round(termostat.optDouble("nem")))));
            boolean kapali = "frozen".equals(termostat.optString("secenek"));
            ozetKombi.setText(kapali ? a.vurgulu("Kombi ", "kapalı", true)
                : a.vurgulu("Kombi ", (termostat.optBoolean("kombi") ? "yanıyor" : "beklemede") + String.format(TR, "  ·  hedef %.1f°", termostat.optDouble("hedef")), true));
        } else { ozetIklim.setText("Oda sıcaklığı —"); ozetKombi.setText("Kombi —"); }
        int acik = 0, top = 0;
        for (Cihaz c : cihazlar) if (c.tur.equals("kontak")) { top++; if (c.acik) acik++; }
        ozetPencere.setText(top == 0 ? "Pencereler —" : a.vurgulu("Pencereler ", acik == 0 ? "kapalı" : acik + " açık", true));
        ozetPencere.setTextColor(acik > 0 ? Ana.VURGU : Ana.SOLUK);
    }

    Cihaz kombiCihaz() {
        Cihaz c = new Cihaz();
        c.id = "kombi"; c.ad = "Kombi"; c.tur = "kombi"; c.sensor = false;
        if (termostat == null) { c.detay = "Bilgi bekleniyor…"; c.cevrimici = true; return c; }
        boolean kapali = "frozen".equals(termostat.optString("secenek"));
        c.acik = !kapali;
        c.detay = kapali ? "Kapalı · donma koruması" : String.format(TR, "Hedef %.1f° · %s", termostat.optDouble("hedef"), termostat.optBoolean("kombi") ? "yanıyor" : "beklemede");
        return c;
    }

    // ================================================================ komutlar
    void tikla(final Cihaz c) {
        if (c.tur.equals("kombi")) { kombiMenu(); return; }
        if (!c.cevrimici) { bildir(c.ad + " çevrimdışı"); return; }
        if (c.salt) { bildir(c.ad + ": yalnız gösterilir"); return; }
        if (c.tur.equals("perde")) { perdeMenu(c); return; }
        final boolean hedef = !c.acik;
        Runnable gonder = new Runnable() { @Override public void run() { guc(c, hedef); } };
        if (c.onay) onayla(c.ad, c.ad + (hedef ? " açılsın mı?" : " kapatılsın mı?"), hedef ? "Aç" : "Kapat", gonder);
        else gonder.run();
    }

    void uzun(final Cihaz c) {
        if (c.tur.equals("isik") && c.parlaklik && c.cevrimici) {
            final int[] d = { 10, 25, 50, 75, 100 };
            String[] s = new String[d.length];
            for (int i = 0; i < d.length; i++) s[i] = "Parlaklık %" + d[i];
            new AlertDialog.Builder(a, android.R.style.Theme_DeviceDefault_Dialog_Alert).setTitle(c.ad)
                .setItems(s, new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface x, int w) {
                        try {
                            JSONObject st = new JSONObject().put("brightness", new JSONObject().put("brightness", d[w]));
                            if (!c.acik) st.put("power", new JSONObject().put("powerState", "on"));
                            gonder(c, st, true);
                        } catch (Exception e) { }
                    }
                }).show();
        } else tikla(c);
    }

    void guc(Cihaz c, boolean acik) {
        try {
            JSONObject st = c.kanal != null
                ? new JSONObject().put("toggle", new JSONObject().put(c.kanal, new JSONObject().put("toggleState", acik ? "on" : "off")))
                : new JSONObject().put("power", new JSONObject().put("powerState", acik ? "on" : "off"));
            gonder(c, st, acik);
        } catch (Exception e) { }
    }

    void perdeMenu(final Cihaz c) {
        final String[] k = { "open", "stop", "close" };
        new AlertDialog.Builder(a, android.R.style.Theme_DeviceDefault_Dialog_Alert).setTitle(c.ad)
            .setItems(new String[] { "Aç", "Durdur", "Kapat" }, new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface x, int w) {
                    try { gonder(c, new JSONObject().put("motor-control", new JSONObject().put("motorControl", k[w])), null); }
                    catch (Exception e) { }
                }
            }).show();
    }

    /** PUT /panel/api/devices/<seri> {state}. acik != null ise ekranda hemen degisir. */
    void gonder(final Cihaz c, JSONObject state, final Boolean acik) {
        if (acik != null) {
            c.acik = acik;
            c.detay = acik ? "Açılıyor…" : "Kapanıyor…";
            bekleyen.put(c.id, new Object[] { acik, System.currentTimeMillis() + 6000 });
            Kart k = kartlar.get(c.id);
            if (k != null) k.ciz(c);
        }
        String govde;
        try { govde = new JSONObject().put("state", state).toString(); } catch (Exception e) { return; }
        istek("PUT", TABAN + "/panel/api/devices/" + c.seri, govde, new Sonuc() {
            @Override public void geldi(String g) {
                boolean ok = false;
                try { ok = new JSONObject(g).optInt("error", -1) == 0; } catch (Exception e) { }
                if (!ok) { bekleyen.remove(c.id); bildir(c.ad + ": komut gitmedi"); }
                h.removeCallbacks(dongu);
                h.postDelayed(dongu, 1200);
            }
        });
    }

    void kombiMenu() {
        if (termostat == null) { bildir("Kombi bilgisi yok"); return; }
        final boolean kapali = "frozen".equals(termostat.optString("secenek"));
        final boolean kontrol = termostat.optBoolean("kontrol");
        final double hedef = termostat.optDouble("hedef");
        if (!kontrol) { bildir("Kombi kontrolü kapalı"); return; }
        List<String> s = new ArrayList<>();
        if (!kapali) {
            s.add(String.format(TR, "Hedefi artır  →  %.1f°", Math.min(32, hedef + 0.5)));
            s.add(String.format(TR, "Hedefi azalt  →  %.1f°", Math.max(5, hedef - 0.5)));
            s.add("Isıtmayı kapat (donma koruması)");
        } else s.add("Isıtmayı aç (Ev modu)");
        new AlertDialog.Builder(a, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(String.format(TR, "Kombi · oda %.1f°", termostat.optDouble("sicaklik")))
            .setItems(s.toArray(new String[0]), new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface x, int w) {
                    if (kapali || w == 2) {
                        final boolean ac = kapali;
                        onayla("Kombi", ac ? "Isıtma açılsın mı? (Ev modu)" : "Isıtma kapatılsın mı? Cosa donma korumasına geçer.", ac ? "Aç" : "Kapat", new Runnable() {
                            @Override public void run() { kombiPost("/panel/api/termostat/guc", "{\"acik\":" + ac + "}"); }
                        });
                    } else {
                        double yeni = Math.round((w == 0 ? Math.min(32, hedef + 0.5) : Math.max(5, hedef - 0.5)) * 10) / 10.0;
                        kombiPost("/panel/api/termostat/hedef", "{\"hedef\":" + String.format(Locale.US, "%.1f", yeni) + "}");
                    }
                }
            }).show();
    }

    void kombiPost(String yol, String govde) {
        istek("POST", TABAN + yol, govde, new Sonuc() {
            @Override public void geldi(String g) {
                boolean ok = false;
                try { ok = new JSONObject(g).optBoolean("ok"); } catch (Exception e) { }
                bildir(ok ? "Kombi ayarı gönderildi" : "Kombi: komut gitmedi");
                h.removeCallbacks(termoDongu);
                h.postDelayed(termoDongu, 1500);
            }
        });
    }

    @Override boolean geri() {
        // Odak kartlardaysa once oda listesine don
        if (izgaraOdakta() && seciliSatir != null) { seciliSatir.requestFocus(); return true; }
        return false;
    }

    // ================================================================ kart
    class Kart extends FrameLayout {
        final CihazSimge simge;
        final TextView ad, detay;
        final Anahtar anahtar;
        Cihaz c;

        Kart(Context x) {
            super(x);
            setFocusable(true);
            simge = new CihazSimge(x);
            addView(simge, a.yer(24, 24, 56, 56));
            anahtar = new Anahtar(x);
            addView(anahtar, a.sagdan(24, 30, 64, 36));
            ad = a.yazi("", 24, Ana.YAZI, Ana.ORTA);
            ad.setEllipsize(android.text.TextUtils.TruncateAt.END);
            addView(ad, a.yer(26, 100, KART_EN - 50, -2));
            detay = a.yazi("", 18, Ana.SOLUK, Ana.NORMAL);
            detay.setEllipsize(android.text.TextUtils.TruncateAt.END);
            addView(detay, a.yer(26, 134, KART_EN - 50, -2));
            a.odakCerceve(this, 22, 1.05f);
            setOnClickListener(new OnClickListener() { @Override public void onClick(View v) { if (c != null) tikla(c); } });
            setOnLongClickListener(new OnLongClickListener() { @Override public boolean onLongClick(View v) { if (c != null) uzun(c); return true; } });
        }

        void ciz(Cihaz c) {
            this.c = c;
            boolean kontrol = !c.sensor && !c.salt || c.tur.equals("kombi");
            boolean yanik = c.acik && c.cevrimici && (kontrol || c.tur.equals("kontak") || c.tur.equals("hareket"));
            int vurgu = c.sensor && !c.tur.equals("kombi") ? (c.tur.equals("kontak") || c.tur.equals("hareket") ? Ana.VURGU : Ana.MAVI) : Ana.VURGU;
            if (yanik && c.sensor) {
                setBackground(a.kutu(Ana.CAM1, 22, Color.argb(90, Color.red(vurgu), Color.green(vurgu), Color.blue(vurgu))));
            } else if (yanik) {
                GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] { Color.argb(80, 255, 159, 46), Color.argb(28, 255, 159, 46) });
                g.setCornerRadius(22 * a.o());
                g.setStroke(Math.max(1, a.px(1)), Color.argb(90, 255, 159, 46));
                setBackground(g);
            } else setBackground(a.kutu(Ana.CAM1, 22, Ana.CIZGI));
            simge.ayarla(c.tur, yanik, vurgu);
            anahtar.setVisibility(kontrol && !c.tur.equals("perde") && !c.tur.equals("kombi") ? VISIBLE : GONE);
            anahtar.durum(c.acik);
            ad.setText(c.ad);
            detay.setText(c.detay == null ? "" : c.detay);
            detay.setTextColor(!c.cevrimici ? Ana.COK_SOLUK : yanik ? vurgu : Ana.SOLUK);
            setAlpha(c.cevrimici ? 1f : 0.45f);
        }
    }

    /** Ac/kapa gostergesi. */
    static class Anahtar extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private boolean acik;
        Anahtar(Context c) { super(c); }
        void durum(boolean a) { if (a != acik) { acik = a; invalidate(); } }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight(), r = h / 2;
            p.setColor(acik ? Ana.VURGU : Ana.CAM_SEC);
            c.drawRoundRect(new RectF(0, 0, w, h), r, r, p);
            p.setColor(acik ? Color.WHITE : Color.rgb(119, 119, 119));
            c.drawCircle(acik ? w - r : r, r, r - h * 0.11f, p);
        }
    }

    /** Daire icinde cihaz simgesi (24'luk cizim). */
    static class CihazSimge extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private String tur = "";
        private boolean yanik;
        private int vurgu;
        CihazSimge(Context c) { super(c); }
        void ayarla(String t, boolean y, int v) { tur = t; yanik = y; vurgu = v; invalidate(); }
        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), cx = w / 2;
            p.setStyle(Paint.Style.FILL);
            p.setColor(yanik ? vurgu : Ana.CAM_SEC);
            c.drawCircle(cx, cx, cx, p);
            float k = w * 0.5f / 24f;
            c.save(); c.translate(cx - 12 * k, cx - 12 * k); c.scale(k, k);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(2f); p.setStrokeCap(Paint.Cap.ROUND); p.setStrokeJoin(Paint.Join.ROUND);
            p.setColor(yanik ? Color.rgb(17, 17, 17) : Color.rgb(170, 170, 170));
            Path a = new Path();
            switch (tur) {
                case "isik":
                    a.moveTo(9, 18); a.lineTo(15, 18); c.drawPath(a, p); c.drawLine(10, 21, 14, 21, p);
                    a.reset(); a.moveTo(9.5f, 16); a.lineTo(9.5f, 15.2f); a.cubicTo(9.5f, 14.4f, 9.1f, 13.8f, 8.5f, 13.3f);
                    a.cubicTo(5, 10.5f, 6.5f, 3, 12, 3); a.cubicTo(17.5f, 3, 19, 10.5f, 15.5f, 13.3f);
                    a.cubicTo(14.9f, 13.8f, 14.5f, 14.4f, 14.5f, 15.2f); a.lineTo(14.5f, 16); c.drawPath(a, p); break;
                case "priz": case "anahtar":
                    c.drawRoundRect(new RectF(4, 4, 20, 20), 4, 4, p);
                    if (tur.equals("priz")) { c.drawLine(10, 9, 10, 12, p); c.drawLine(14, 9, 14, 12, p); c.drawLine(12, 15, 12, 17, p); }
                    else c.drawLine(12, 8, 12, 16, p);
                    break;
                case "perde":
                    c.drawLine(3, 4, 21, 4, p); c.drawLine(5, 4, 5, 20, p); c.drawLine(19, 4, 19, 20, p);
                    a.moveTo(5, 4); a.cubicTo(5, 10, 8, 13, 10, 20); c.drawPath(a, p);
                    a.reset(); a.moveTo(19, 4); a.cubicTo(19, 10, 16, 13, 14, 20); c.drawPath(a, p); break;
                case "kontak":
                    c.drawRoundRect(new RectF(4, 3, 20, 21), 2, 2, p); c.drawLine(12, 3, 12, 21, p); c.drawLine(4, 12, 20, 12, p); break;
                case "hareket":
                    c.drawCircle(12, 12, 2.5f, p);
                    c.drawArc(new RectF(6, 6, 18, 18), -150, 120, false, p); c.drawArc(new RectF(6, 6, 18, 18), 30, 120, false, p);
                    c.drawArc(new RectF(2, 2, 22, 22), -150, 120, false, p); c.drawArc(new RectF(2, 2, 22, 22), 30, 120, false, p); break;
                case "iklim":
                    a.moveTo(14, 14.8f); a.lineTo(14, 5); a.cubicTo(14, 2.3f, 10, 2.3f, 10, 5); a.lineTo(10, 14.8f);
                    a.cubicTo(7.3f, 16.3f, 8, 21.5f, 12, 21.5f); a.cubicTo(16, 21.5f, 16.7f, 16.3f, 14, 14.8f); c.drawPath(a, p); break;
                case "kombi":
                    a.moveTo(12, 3); a.cubicTo(13, 7, 18, 9, 18, 14); a.cubicTo(18, 18, 15, 21, 12, 21); a.cubicTo(9, 21, 6, 18, 6, 14);
                    a.cubicTo(6, 11, 8, 10, 9, 8); a.cubicTo(9.5f, 10, 10.5f, 11, 11, 11); a.cubicTo(11, 8, 11, 5, 12, 3); c.drawPath(a, p); break;
                default:
                    c.drawCircle(12, 12, 8, p); c.drawCircle(12, 12, 2, p);
            }
            c.restore();
        }
    }
}
