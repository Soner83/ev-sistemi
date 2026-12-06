package com.karademir.smarttv;

import android.app.AlertDialog;
import android.content.DialogInterface;
import android.graphics.Color;
import android.os.Handler;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextClock;
import android.util.TypedValue;
import android.widget.TextView;
import android.widget.Toast;

/** Ana ekranin ustune acilan tam ekran bolum (Akilli Ev, Senaryolar...). Kapaliyken hicbir is yapmaz. */
abstract class AltEkran extends FrameLayout {
    final Ana a;
    final Handler h = new Handler();
    boolean kuruldu = false;

    AltEkran(Ana a) {
        super(a);
        this.a = a;
        setVisibility(GONE);
        setClipChildren(false);
    }

    /** Ilk acilista arayuzu kurar. */
    abstract void kur();
    /** Gorunur oldugunda cagrilir: veri yoklamasini baslat, odak ver. */
    abstract void basla();
    /** Geri tusu: icerde bir sey kapatildiysa true. */
    boolean geri() { return false; }
    /** Uygulama arka plana gecince (ekran koruyucu, baska uygulama): agir isleri birak. */
    void duraklat() { h.removeCallbacksAndMessages(null); }

    void ac() {
        if (!kuruldu) { kur(); kuruldu = true; }
        setVisibility(VISIBLE);
        setAlpha(0f);
        animate().alpha(1f).setDuration(150).start();
        basla();
    }

    void kapat() {
        h.removeCallbacksAndMessages(null);
        setVisibility(GONE);
    }

    // ---------------------------------------------------------- ortak parcalar
    /** Ust baslik: simge kutusu + baslik + alt yazi + saat. */
    void baslik(int simgeTur, int renk, String baslik, String alt, int sol) {
        Ana.Simge s = new Ana.Simge(a, simgeTur, renk);
        s.setBackground(a.kutu(Ana.CAM3, 18, Color.argb(30, 255, 255, 255)));
        addView(s, a.yer(sol, 58, 64, 64));
        TextView b = a.yazi(baslik, 30, Ana.YAZI, Ana.KALIN);
        b.setLetterSpacing(0.06f);
        addView(b, a.yer(sol + 84, 64, -2, -2));
        TextView v = a.yazi(alt, 15, Ana.COK_SOLUK, Ana.NORMAL);
        v.setLetterSpacing(0.15f);
        addView(v, a.yer(sol + 85, 104, -2, -2));
        TextClock saat = new TextClock(a);
        saat.setFormat24Hour("HH:mm"); saat.setFormat12Hour("HH:mm");
        saat.setTextColor(Ana.YAZI); saat.setTextSize(TypedValue.COMPLEX_UNIT_PX, 44 * a.o());
        saat.setTypeface(Ana.INCE); saat.setGravity(Gravity.RIGHT);
        addView(saat, a.sagdan(Ana.SOL, 66, 200, -2));
    }

    void ipucu(String[][] tuslar, int sol) {
        android.widget.LinearLayout l = new android.widget.LinearLayout(a);
        l.setGravity(Gravity.CENTER_VERTICAL);
        for (String[] t : tuslar) {
            TextView k = a.yazi(t[0], 16, Ana.SOLUK, Ana.ORTA);
            k.setGravity(Gravity.CENTER);
            k.setPadding(a.px(10), 0, a.px(10), 0);
            k.setMinWidth(a.px(40));
            k.setBackground(a.kutu(Color.TRANSPARENT, 8, Color.rgb(68, 68, 68)));
            l.addView(k, new android.widget.LinearLayout.LayoutParams(-2, a.px(32)));
            TextView y = a.yazi(t[1], 19, Ana.COK_SOLUK, Ana.NORMAL);
            android.widget.LinearLayout.LayoutParams lp = new android.widget.LinearLayout.LayoutParams(-2, -2);
            lp.leftMargin = a.px(10); lp.rightMargin = a.px(40);
            l.addView(y, lp);
        }
        FrameLayout.LayoutParams lp = a.yer(sol, 0, -2, -2);
        lp.gravity = Gravity.BOTTOM | Gravity.LEFT; lp.topMargin = 0; lp.bottomMargin = a.px(40);
        addView(l, lp);
    }

    /** Evet/Hayir onayi (varsayilan secim: Hayir). */
    void onayla(String baslik, String mesaj, String evet, final Runnable is) {
        AlertDialog d = new AlertDialog.Builder(a, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(baslik).setMessage(mesaj)
            .setPositiveButton(evet, new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) { is.run(); }
            })
            .setNegativeButton("Vazgeç", null).create();
        d.show();
        View hayir = d.getButton(AlertDialog.BUTTON_NEGATIVE);
        if (hayir != null) hayir.requestFocus();
    }

    void bildir(String s) { Toast.makeText(a, s, Toast.LENGTH_SHORT).show(); }

    /** Arka planda HTTP; sonucu ana is parcaciginda verir (hata = null). */
    interface Sonuc { void geldi(String govde); }

    void istek(final String yontem, final String adres, final String govde, final Sonuc s) {
        new Thread(new Runnable() {
            @Override public void run() {
                String r = null;
                try {
                    java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(adres).openConnection();
                    c.setConnectTimeout(6000); c.setReadTimeout(10000);
                    c.setRequestMethod(yontem);
                    if (govde != null) {
                        c.setDoOutput(true);
                        c.setRequestProperty("Content-Type", "application/json");
                        java.io.OutputStream o = c.getOutputStream();
                        o.write(govde.getBytes("UTF-8")); o.close();
                    }
                    java.io.InputStream in = c.getResponseCode() < 400 ? c.getInputStream() : c.getErrorStream();
                    java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                    byte[] b = new byte[8192]; int n;
                    while (in != null && (n = in.read(b)) > 0) bo.write(b, 0, n);
                    if (in != null) in.close();
                    r = bo.toString("UTF-8");
                    c.disconnect();
                } catch (Exception e) { r = null; }
                final String sonuc = r;
                if (s != null) post(new Runnable() { @Override public void run() { s.geldi(sonuc); } });
            }
        }).start();
    }
}
