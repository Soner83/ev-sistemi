package com.karademir.smarttv;

import android.graphics.Color;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Senaryolar (iHost manuel sahneleri) ve guvenlik modlari.
 * Cast Tema akisinin mevcut adresleri: POST /tema/api/sahne/<sid>, GET /tema/api/guvenlik, POST /tema/api/guvenlik/<sid> {acik}.
 * Kamera senaryolari ve guvenlik modlari onay ister.
 */
class SahneEkrani extends AltEkran {
    static final String TABAN = EvEkrani.TABAN;
    // sid, ad, aciklama, renk, onay
    static final Object[][] SAHNE = {
        { 4, "Perde Aç", "Perde 1 ve 2", Ana.MOR, false },
        { 7, "Perde Kapat", "Perde 1 ve 2", Ana.MOR, false },
        { 1, "Işık Kapat", "Tüm ışıklar (zil sesi çalar)", Ana.VURGU, false },
        { 3, "Kamera Aç", "Kamera prizleri", Ana.MAVI, true },
        { 2, "Kamera Kapat", "Kamera prizleri", Ana.MAVI, true } };

    private final TextView[] sahneDurum = new TextView[SAHNE.length];
    private View ilk;
    private LinearLayout modSatir;
    private JSONArray modlar;

    SahneEkrani(Ana a) { super(a); }

    @Override void kur() {
        // zemin: ana ekranin gecisli arka plani gorunur - 2026-12-06
        baslik(2, Ana.MOR, "Senaryolar", "TEK TUŞLA EV  ·  GERİ = ana ekran", Ana.SOL);

        addView(a.bolum("SENARYOLAR"), a.yer(Ana.SOL, 200, -2, -2));
        LinearLayout s = new LinearLayout(a);
        s.setClipChildren(false);
        int en = (1920 - 2 * Ana.SOL - 4 * 28) / 5;
        for (int i = 0; i < SAHNE.length; i++) {
            final int no = i;
            FrameLayout k = kart((Integer) SAHNE[i][3] == Ana.MOR ? 5 : (Integer) SAHNE[i][3] == Ana.MAVI ? 1 : 6,
                (Integer) SAHNE[i][3], (String) SAHNE[i][1], (String) SAHNE[i][2]);
            sahneDurum[i] = (TextView) k.findViewWithTag("durum");
            k.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { sahne(no); } });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(a.px(en), a.px(210));
            if (i > 0) lp.leftMargin = a.px(28);
            s.addView(k, lp);
            if (i == 0) ilk = k;
        }
        addView(s, a.yer(Ana.SOL, 248, -2, 210));

        addView(a.bolum("GÜVENLİK MODLARI"), a.yer(Ana.SOL, 530, -2, -2));
        modSatir = new LinearLayout(a);
        modSatir.setClipChildren(false);
        addView(modSatir, a.yer(Ana.SOL, 578, -2, 210));
        TextView y = a.yazi("Modlar okunuyor…", 22, Ana.COK_SOLUK, Ana.NORMAL);
        modSatir.addView(y);

        ipucu(new String[][] { { "◀ ▶", "Seç" }, { "OK", "Çalıştır" }, { "GERİ", "Ana ekran" } }, Ana.SOL);
        TextView not = a.yazi("Kamera senaryoları ve güvenlik modları onay ister", 18, Ana.COK_SOLUK, Ana.NORMAL);
        FrameLayout.LayoutParams nl = a.sagdan(Ana.SOL, 0, -2, -2);
        nl.gravity = android.view.Gravity.BOTTOM | android.view.Gravity.RIGHT; nl.topMargin = 0; nl.bottomMargin = a.px(46);
        addView(not, nl);
    }

    /** Simge turleri: Ana.Simge (0 ev,1 kamera,2 yildiz,3 ayar,4 sistem) + 5 perde, 6 ampul (EvEkrani cizer). */
    FrameLayout kart(int simge, int renk, String ad, String alt) {
        FrameLayout k = new FrameLayout(a);
        k.setFocusable(true);
        k.setBackground(a.kutu(Ana.CAM1, 22, Ana.CIZGI));
        View s;
        if (simge <= 4) { s = new Ana.Simge(a, simge, Color.rgb(17, 17, 17)); s.setBackground(a.kutu(renk, 30, 0)); }
        else { EvEkrani.CihazSimge c = new EvEkrani.CihazSimge(a); c.ayarla(simge == 5 ? "perde" : "isik", true, renk); s = c; }
        k.addView(s, a.yer(28, 28, 60, 60));
        k.addView(a.yazi(ad, 28, Ana.YAZI, Ana.ORTA), a.yer(28, 110, -2, -2));
        TextView t = a.yazi(alt, 18, Ana.SOLUK, Ana.NORMAL);
        t.setTag("durum");
        k.addView(t, a.yer(28, 152, -2, -2));
        a.odakCerceve(k, 22, 1.05f);
        return k;
    }

    @Override void basla() {
        if (ilk != null) ilk.requestFocus();
        h.post(modDongu);
    }

    private final Runnable modDongu = new Runnable() {
        @Override public void run() { modOku(); h.postDelayed(this, 5000); }
    };

    void sahne(final int i) {
        final int sid = (Integer) SAHNE[i][0];
        final String ad = (String) SAHNE[i][1];
        Runnable calistir = new Runnable() {
            @Override public void run() {
                sahneDurum[i].setText("Çalışıyor…");
                sahneDurum[i].setTextColor(Ana.SOLUK);
                istek("POST", TABAN + "/tema/api/sahne/" + sid, "{}", new Sonuc() {
                    @Override public void geldi(String g) {
                        boolean ok = false;
                        try { ok = new JSONObject(g).optBoolean("ok"); } catch (Exception e) { }
                        sahneDurum[i].setText(ok ? "Çalıştı ✓" : "Olmadı");
                        sahneDurum[i].setTextColor(ok ? Ana.YESIL : Ana.KIRMIZI);
                        final TextView t = sahneDurum[i];
                        h.postDelayed(new Runnable() { @Override public void run() { t.setText((String) SAHNE[i][2]); t.setTextColor(Ana.SOLUK); } }, 5000);
                    }
                });
            }
        };
        if ((Boolean) SAHNE[i][4]) onayla(ad, ad + " senaryosu çalıştırılsın mı?", "Çalıştır", calistir);
        else calistir.run();
    }

    void modOku() {
        istek("GET", TABAN + "/tema/api/guvenlik", null, new Sonuc() {
            @Override public void geldi(String g) {
                try {
                    JSONObject j = new JSONObject(g);
                    if (!j.optBoolean("ok")) throw new Exception();
                    modlar = j.getJSONArray("modlar");
                    modCiz();
                } catch (Exception e) {
                    if (modlar == null) { modSatir.removeAllViews(); modSatir.addView(a.yazi("Güvenlik modları okunamadı", 22, Ana.COK_SOLUK, Ana.NORMAL)); }
                }
            }
        });
    }

    void modCiz() {
        int en = (1920 - 2 * Ana.SOL - 4 * 28) / 5;
        boolean yeniden = modSatir.getChildCount() != modlar.length() || !(modSatir.getChildAt(0) instanceof FrameLayout);
        if (yeniden) modSatir.removeAllViews();
        for (int i = 0; i < modlar.length(); i++) {
            JSONObject m = modlar.optJSONObject(i);
            final int sid = m.optInt("sid");
            final boolean acik = m.optBoolean("acik");
            final String ad = modAd(m.optString("ad"));
            FrameLayout k;
            if (yeniden) {
                k = kart(0, Ana.KIRMIZI, ad, "");
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(a.px(en), a.px(210));
                if (i > 0) lp.leftMargin = a.px(28);
                modSatir.addView(k, lp);
            } else k = (FrameLayout) modSatir.getChildAt(i);
            TextView d = (TextView) k.findViewWithTag("durum");
            d.setText(acik ? "Açık" : "Kapalı");
            d.setTextColor(acik ? Ana.KIRMIZI : Ana.SOLUK);
            k.getChildAt(0).setBackground(a.kutu(acik ? Ana.KIRMIZI : Ana.CAM_SEC, 30, 0));
            ((Ana.Simge) k.getChildAt(0)).renk(acik ? Color.rgb(17, 17, 17) : Color.rgb(170, 170, 170));
            k.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    onayla(ad + " modu", ad + " modu " + (acik ? "kapatılsın mı?" : "açılsın mı?"), acik ? "Kapat" : "Aç", new Runnable() {
                        @Override public void run() {
                            istek("POST", TABAN + "/tema/api/guvenlik/" + sid, "{\"acik\":" + !acik + "}", new Sonuc() {
                                @Override public void geldi(String g) {
                                    boolean ok = false;
                                    try { ok = new JSONObject(g).optBoolean("ok"); } catch (Exception e) { }
                                    bildir(ok ? ad + " modu " + (acik ? "kapatıldı" : "açıldı") : ad + " modu: komut gitmedi");
                                    h.removeCallbacks(modDongu); h.postDelayed(modDongu, 800);
                                }
                            });
                        }
                    });
                }
            });
        }
    }

    /** "👨‍👩‍👧‍👧 EV MODU" -> "Ev" */
    static String modAd(String s) {
        String t = EvEkrani.temizAd(s);
        return t.endsWith(" Modu") ? t.substring(0, t.length() - 5) : t;
    }
}
