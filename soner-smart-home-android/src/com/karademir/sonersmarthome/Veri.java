package com.karademir.sonersmarthome;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Ev Paneli (Node-RED) baglantisi ve iHost cihazlarinin uygulama modeline cevrilmesi.
 * iPhone surumundeki EvPaneliMapping / EvPaneliCommands / EvPaneliThermostat ile ayni kurallar:
 *  - Okuma: GET /panel/api/devices, GET /panel/api/termostat, GET /ssh/api/plan (oda yerlesimi)
 *  - Kontrol: PUT /panel/api/devices/<seri> {"state":{...}}, POST /panel/api/termostat/hedef {"hedef":22.1}
 *  - Sensorler ve "Isitma Modu" salt okunur; adinda alarm/kamera gecenler onay ister.
 */
final class Veri {
    static final Locale TR = new Locale("tr", "TR");

    // ------------------------------------------------------------------ modeller
    static final class Cihaz {
        String id, seri, kanal, ad, tur, detay, oda;   // tur: isik, anahtar, priz, perde, sensor
        boolean acik, cevrimici = true, saltOkunur, onayIster;
        int seviye = -1;                                // parlaklik % ya da perde % (kapalilik)
        Set<String> yetenek = new HashSet<String>();
    }

    static final class Kamera {
        String id, ad, src;   // src: Node-RED kapi aktarmasinin izin verdigi akis adi (yoksa canli yok)
        boolean cevrimici;
    }

    static final class Termostat {
        boolean ok, kontrol, kombi;
        double sicaklik = Double.NaN, nem = Double.NaN, hedef = Double.NaN;
        String secenek = "";

        boolean hedefDegisir() {
            return ok && kontrol && ("home".equals(secenek) || "away".equals(secenek)
                || "sleep".equals(secenek) || "custom".equals(secenek));
        }

        String secenekAdi() {
            if ("home".equals(secenek)) return "Evde";
            if ("away".equals(secenek)) return "Dışarıda";
            if ("sleep".equals(secenek)) return "Uyku";
            if ("custom".equals(secenek)) return "Özel";
            if ("frozen".equals(secenek)) return "Isıtma kapalı";
            return "—";
        }
    }

    static final class Oda {
        final String id, ad, kat;
        Oda(String id, String ad, String kat) { this.id = id; this.ad = ad; this.kat = kat; }
    }

    static final class Durum {
        List<Cihaz> cihazlar = new ArrayList<Cihaz>();
        List<Kamera> kameralar = new ArrayList<Kamera>();
        Boolean alarmKurulu;            // Xiaomi "Alarm Kurulu" sensoru
        double odaSicaklik = Double.NaN, odaNem = Double.NaN;
        String ham = "";                // degisiklik karsilastirmasi icin
    }

    // ------------------------------------------------------------------ ag
    static String istek(String yontem, String adres, String govde, int zamanAsimi) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(adres).openConnection();
        try {
            c.setConnectTimeout(zamanAsimi);
            c.setReadTimeout(zamanAsimi);
            c.setRequestMethod(yontem);
            c.setUseCaches(false);
            if (govde != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                OutputStream o = c.getOutputStream();
                o.write(govde.getBytes("UTF-8"));
                o.close();
            }
            int kod = c.getResponseCode();
            InputStream in = kod >= 400 ? c.getErrorStream() : c.getInputStream();
            String metin = "";
            if (in != null) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] tampon = new byte[8192];
                int n;
                while ((n = in.read(tampon)) > 0) b.write(tampon, 0, n);
                in.close();
                metin = b.toString("UTF-8");
            }
            if (kod >= 400) throw new Exception("Sunucu hatası " + kod);
            return metin;
        } finally {
            c.disconnect();
        }
    }

    // ------------------------------------------------------------------ cihaz listesi
    static Durum cozumle(String ham, Map<String, String> planOdalari, Map<String, String> elleOdalar) throws Exception {
        JSONObject kok = new JSONObject(ham);
        if (kok.optInt("error", -1) != 0) throw new Exception("iHost hatası: " + kok.optString("message", "?"));
        JSONArray liste = kok.getJSONObject("data").getJSONArray("device_list");
        Durum d = new Durum();
        d.ham = ham;
        for (int i = 0; i < liste.length(); i++) {
            JSONObject o = liste.optJSONObject(i);
            if (o == null) continue;
            try { cihazEkle(d, o); } catch (Exception e) { /* tek bozuk kayit listeyi dusurmesin */ }
        }
        for (Cihaz c : d.cihazlar) {
            String elle = elleOdalar.get(c.id);
            if (elle != null) c.oda = elle.length() == 0 ? null : elle;
            else c.oda = planOdalari.get(c.seri + "|" + (c.kanal == null ? "" : c.kanal));
        }
        Collections.sort(d.cihazlar, new Comparator<Cihaz>() {
            @Override public int compare(Cihaz a, Cihaz b) {
                int ta = turSira(a.tur), tb = turSira(b.tur);
                if (ta != tb) return ta - tb;
                return a.ad.compareTo(b.ad);
            }
        });
        return d;
    }

    static int turSira(String t) {
        if ("isik".equals(t)) return 0;
        if ("anahtar".equals(t)) return 1;
        if ("priz".equals(t)) return 2;
        if ("perde".equals(t)) return 3;
        return 4;
    }

    private static void cihazEkle(Durum d, JSONObject o) throws Exception {
        String seri = o.getString("serial_number");
        String hamAd = o.optString("name", "");
        String ad = temizAd(hamAd);
        String kat = o.optString("display_category", "");
        boolean cevrimici = o.optBoolean("online", true);
        JSONObject st = o.optJSONObject("state");
        if (st == null) st = new JSONObject();
        Set<String> yet = new HashSet<String>();
        JSONArray ya = o.optJSONArray("capabilities");
        if (ya != null) for (int i = 0; i < ya.length(); i++) {
            JSONObject y = ya.optJSONObject(i);
            if (y != null) yet.add(y.optString("capability"));
        }

        if ("bridge".equals(kat)) return;
        if ("camera".equals(kat)) {
            Kamera k = new Kamera();
            k.id = seri; k.ad = ad; k.cevrimici = cevrimici; k.src = kameraSrc(ad);
            d.kameralar.add(k);
            return;
        }

        if ("curtain".equals(kat)) {
            int yuzde = (int) Math.round(ic(st, "percentage", "percentage", -1));
            Cihaz c = yeni(seri, null, ad, "perde", cevrimici, yet);
            c.seviye = yuzde;
            // Bu evde percentage = kapalilik: 0 tam acik, 100 tam kapali (dogrulandi)
            c.acik = yuzde >= 0 && yuzde < 100;
            c.detay = yuzde < 0 ? "—" : yuzde == 0 ? "Açık" : yuzde >= 100 ? "Kapalı" : "%" + yuzde + " kapalı";
            d.cihazlar.add(c);
            return;
        }
        if ("contactSensor".equals(kat)) {
            Boolean acik = ib(st, "contact", "contact");
            Cihaz c = yeni(seri, null, ad, "sensor", cevrimici, yet);
            c.acik = Boolean.TRUE.equals(acik);   // bu evde contact:true = ACIK
            String detay = acik == null ? "—" : acik ? "Açık" : "Kapalı";
            double pil = ic(st, "battery", "battery", -1);
            if (pil >= 0 && pil <= 20) detay += " · Pil %" + Math.round(pil);
            c.detay = detay;
            d.cihazlar.add(c);
            return;
        }
        if ("motionSensor".equals(kat)) {
            Boolean h = ib(st, "motion", "motion");
            Cihaz c = yeni(seri, null, ad, "sensor", cevrimici, yet);
            c.acik = Boolean.TRUE.equals(h);
            c.detay = h == null ? "—" : h ? "Hareket var" : "Hareket yok";
            d.cihazlar.add(c);
            return;
        }
        if ("temperatureAndHumiditySensor".equals(kat)) {
            double s = ic(st, "temperature", "temperature", Double.NaN);
            double n = ic(st, "humidity", "humidity", Double.NaN);
            if (Double.isNaN(d.odaSicaklik) && !Double.isNaN(s)) { d.odaSicaklik = s; d.odaNem = n; }
            Cihaz c = yeni(seri, null, ad, "sensor", cevrimici, yet);
            String t = Double.isNaN(s) ? "" : ondalik(s) + "°";
            if (!Double.isNaN(n)) t += (t.length() > 0 ? " · " : "") + "%" + Math.round(n);
            c.detay = t.length() == 0 ? "—" : t;
            d.cihazlar.add(c);
            return;
        }
        if ("sensor".equals(kat)) {
            Cihaz c = yeni(seri, null, ad, "sensor", cevrimici, yet);
            double isik = ic(st, "illumination", "illumination", Double.NaN);
            if (!Double.isNaN(isik)) {
                c.detay = "Işık seviyesi " + Math.round(isik);
            } else {
                Boolean v = ib(st, "detect", "detected");
                if (kucuk(ad).contains("alarm kurulu")) d.alarmKurulu = v;
                c.acik = Boolean.TRUE.equals(v);
                c.detay = v == null ? "—" : v ? "Evet" : "Hayır";
                if (kucuk(ad).contains("kombi") && v != null) c.detay = v ? "Yanıyor" : "Beklemede";
            }
            d.cihazlar.add(c);
            return;
        }
        if ("button".equals(kat)) {
            Cihaz c = yeni(seri, null, ad, "sensor", cevrimici, yet);
            JSONObject p = st.optJSONObject("press");
            String bas = p == null ? null : p.optString("press", null);
            c.detay = bas == null ? "Kumanda" : "Son: " + basisAdi(bas);
            d.cihazlar.add(c);
            return;
        }
        if ("light".equals(kat)) {
            Cihaz c = yeni(seri, null, ad, "isik", cevrimici, yet);
            c.acik = gucAcik(st);
            double p = ic(st, "brightness", "brightness", -1);
            c.seviye = (int) Math.round(p);
            d.cihazlar.add(c);
            return;
        }

        // switch, plug ve digerleri
        JSONObject kanallar = st.optJSONObject("toggle");
        if (yet.contains("toggle") && kanallar != null && kanallar.length() > 0) {
            JSONObject adlar = o.optJSONObject("toggle_names");
            List<String> anahtarlar = new ArrayList<String>();
            java.util.Iterator<String> it = kanallar.keys();
            while (it.hasNext()) anahtarlar.add(it.next());
            Collections.sort(anahtarlar);
            for (String k : anahtarlar) {
                String hamKanal = adlar == null ? "" : adlar.optString(k, "");
                String kanalAd = temizAd(hamKanal);
                String tur = turIpucu(hamKanal);
                if (tur == null) tur = turIpucu(hamAd);
                if (tur == null) tur = "anahtar";
                Cihaz c = yeni(seri, k, kanalAd.length() == 0 ? ad + " " + k : kanalAd, tur, cevrimici, yet);
                JSONObject ko = kanallar.optJSONObject(k);
                c.acik = ko != null && "on".equals(ko.optString("toggleState"));
                d.cihazlar.add(c);
            }
        } else if (yet.contains("power")) {
            String tur = turIpucu(hamAd);
            if (tur == null) tur = "plug".equals(kat) ? "priz" : "anahtar";
            Cihaz c = yeni(seri, null, ad, tur, cevrimici, yet);
            c.acik = gucAcik(st);
            d.cihazlar.add(c);
        } else {
            Cihaz c = yeni(seri, null, ad, "sensor", cevrimici, yet);
            c.detay = "—";
            d.cihazlar.add(c);
        }
    }

    private static Cihaz yeni(String seri, String kanal, String ad, String tur, boolean cevrimici, Set<String> yet) {
        Cihaz c = new Cihaz();
        c.seri = seri; c.kanal = kanal; c.ad = ad; c.tur = tur; c.cevrimici = cevrimici; c.yetenek = yet;
        c.id = kanal == null ? seri : seri + ".k" + kanal;
        c.saltOkunur = "sensor".equals(tur) || korumali(ad);
        c.onayIster = !c.saltOkunur && kritik(ad);
        return c;
    }

    // ------------------------------------------------------------------ guvenlik kurallari
    /** Asla kontrol edilmeyen: Cosa "Isitma Modu" (ac/kapa Cosa'yi manuel moda alir). */
    static boolean korumali(String ad) { return kucuk(ad).contains("ısıtma modu"); }

    /** Onay istenen: alarm ve kameralarin elektrigi. */
    static boolean kritik(String ad) {
        String k = kucuk(ad);
        return k.contains("alarm") || k.contains("kamera");
    }

    // ------------------------------------------------------------------ komutlar
    /** Ac/kapa govdesi. Perdede ac = open, kapa = close. */
    static String gucGovde(Cihaz c, boolean ac) throws Exception {
        if (c.saltOkunur) throw new Exception("Bu cihaz salt okunur");
        String v = ac ? "on" : "off";
        if (c.kanal != null)
            return "{\"state\":{\"toggle\":{\"" + c.kanal + "\":{\"toggleState\":\"" + v + "\"}}}}";
        if ("perde".equals(c.tur) && c.yetenek.contains("motor-control"))
            return "{\"state\":{\"motor-control\":{\"motorControl\":\"" + (ac ? "open" : "close") + "\"}}}";
        if (!c.yetenek.contains("power")) throw new Exception("Desteklenmiyor");
        return "{\"state\":{\"power\":{\"powerState\":\"" + v + "\"}}}";
    }

    static String durdurGovde(Cihaz c) throws Exception {
        if (!c.yetenek.contains("motor-control")) throw new Exception("Desteklenmiyor");
        return "{\"state\":{\"motor-control\":{\"motorControl\":\"stop\"}}}";
    }

    /** Parlaklik (1..100); kapali lamba parlaklikla birlikte acilir. */
    static String parlaklikGovde(Cihaz c, int yuzde) throws Exception {
        if (c.saltOkunur || !c.yetenek.contains("brightness")) throw new Exception("Desteklenmiyor");
        yuzde = Math.max(1, Math.min(100, yuzde));
        String s = "\"brightness\":{\"brightness\":" + yuzde + "}";
        if (!c.acik && c.yetenek.contains("power")) s += ",\"power\":{\"powerState\":\"on\"}";
        return "{\"state\":{" + s + "}}";
    }

    static double normalHedef(double v) { return Math.round(Math.max(5, Math.min(32, v)) * 10) / 10.0; }

    static String hedefGovde(double v) { return String.format(Locale.US, "{\"hedef\":%.1f}", normalHedef(v)); }

    static Termostat termostatCoz(String ham) {
        Termostat t = new Termostat();
        try {
            JSONObject o = new JSONObject(ham);
            t.ok = o.optBoolean("ok");
            t.kontrol = o.optBoolean("kontrol");
            t.kombi = o.optBoolean("kombi");
            t.sicaklik = o.optDouble("sicaklik", Double.NaN);
            t.nem = o.optDouble("nem", Double.NaN);
            t.hedef = o.optDouble("hedef", Double.NaN);
            t.secenek = o.optString("secenek", "");
            if (Double.isNaN(t.hedef)) t.ok = false;
        } catch (Exception e) { t.ok = false; }
        return t;
    }

    // ------------------------------------------------------------------ plan (oda yerlesimi)
    static List<Oda> planOdalar(String ham, Map<String, String> cihazOda) {
        List<Oda> odalar = new ArrayList<Oda>();
        try {
            JSONObject p = new JSONObject(ham).getJSONObject("plan");
            JSONArray katlar = p.getJSONArray("katlar");
            for (int i = 0; i < katlar.length(); i++) {
                JSONObject k = katlar.getJSONObject(i);
                JSONArray oa = k.getJSONArray("odalar");
                for (int j = 0; j < oa.length(); j++) {
                    JSONObject od = oa.getJSONObject(j);
                    odalar.add(new Oda(od.getString("id"), od.optString("ad", od.getString("id")), k.optString("ad", "")));
                }
            }
            JSONArray ca = p.optJSONArray("cihazlar");
            if (ca != null) for (int i = 0; i < ca.length(); i++) {
                JSONObject c = ca.getJSONObject(i);
                if (c.isNull("oda")) continue;
                String kanal = c.isNull("kanal") ? "" : c.optString("kanal", "");
                cihazOda.put(c.optString("seri") + "|" + kanal, c.optString("oda"));
            }
        } catch (Exception e) { /* plan yoksa odalar bos kalir */ }
        return odalar;
    }

    // ------------------------------------------------------------------ senaryolar (yalniz telefonda)
    static final class Adim {
        String tur;        // guc, seviye, termostat
        String cihazId;    // termostatta "termostat"
        boolean ac;
        double deger;
    }

    static final class Sahne {
        String id, ad, simge;
        List<Adim> adimlar = new ArrayList<Adim>();
    }

    static List<Sahne> sahneleriOku(String json) {
        List<Sahne> l = new ArrayList<Sahne>();
        if (json == null) return l;
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Sahne s = new Sahne();
                s.id = o.getString("id"); s.ad = o.optString("ad"); s.simge = o.optString("simge", "✨");
                JSONArray aa = o.optJSONArray("adimlar");
                if (aa != null) for (int j = 0; j < aa.length(); j++) {
                    JSONObject x = aa.getJSONObject(j);
                    Adim ad = new Adim();
                    ad.tur = x.optString("tur"); ad.cihazId = x.optString("cihaz");
                    ad.ac = x.optBoolean("ac"); ad.deger = x.optDouble("deger", 0);
                    s.adimlar.add(ad);
                }
                l.add(s);
            }
        } catch (Exception e) { }
        return l;
    }

    static String sahneleriYaz(List<Sahne> l) {
        JSONArray a = new JSONArray();
        try {
            for (Sahne s : l) {
                JSONObject o = new JSONObject();
                o.put("id", s.id); o.put("ad", s.ad); o.put("simge", s.simge);
                JSONArray aa = new JSONArray();
                for (Adim ad : s.adimlar) {
                    JSONObject x = new JSONObject();
                    x.put("tur", ad.tur); x.put("cihaz", ad.cihazId); x.put("ac", ad.ac); x.put("deger", ad.deger);
                    aa.put(x);
                }
                o.put("adimlar", aa);
                a.put(o);
            }
        } catch (Exception e) { }
        return a.toString();
    }

    // ------------------------------------------------------------------ yardimcilar
    static String kucuk(String s) { return s == null ? "" : s.toLowerCase(TR); }

    /** Emojileri ve fazla bosluklari temizler: "💡  OTURMA O. " -> "OTURMA O." */
    static String temizAd(String ham) {
        if (ham == null) return "";
        StringBuilder b = new StringBuilder();
        int i = 0;
        while (i < ham.length()) {
            int cp = ham.codePointAt(i);
            i += Character.charCount(cp);
            if (cp == 0x200D || (cp >= 0xFE00 && cp <= 0xFE0F)) continue;
            if (cp > 0xFF) {
                int t = Character.getType(cp);
                if (t == Character.OTHER_SYMBOL || t == Character.SURROGATE || t == Character.UNASSIGNED
                    || (cp >= 0x1F000 && cp <= 0x1FAFF) || (cp >= 0x2600 && cp <= 0x27BF)) continue;
            }
            b.appendCodePoint(cp);
        }
        return b.toString().trim().replaceAll("\\s+", " ");
    }

    static String turIpucu(String ham) {
        if (ham == null) return null;
        if (ham.contains("💡") || ham.contains("🌈")) return "isik";
        if (ham.contains("🔌") || ham.contains("🔋")) return "priz";
        return null;
    }

    static String kameraSrc(String ad) {
        String k = kucuk(ad);
        if (k.contains("kapı")) return "kapi";
        if (k.contains("üst kat")) return "ust_kat";
        if (k.contains("yatak")) return "yatak_odasi";
        if (k.contains("çocuk")) return "cocuk_odasi";
        return null;
    }

    static boolean gucAcik(JSONObject st) {
        JSONObject p = st.optJSONObject("power");
        return p != null && "on".equals(p.optString("powerState"));
    }

    static double ic(JSONObject st, String a, String b, double yoksa) {
        JSONObject o = st.optJSONObject(a);
        if (o == null || !o.has(b)) return yoksa;
        return o.optDouble(b, yoksa);
    }

    static Boolean ib(JSONObject st, String a, String b) {
        JSONObject o = st.optJSONObject(a);
        if (o == null || !o.has(b)) return null;
        return o.optBoolean(b);
    }

    static String ondalik(double v) { return String.format(Locale.US, "%.1f", v).replace('.', ','); }

    static String basisAdi(String ham) {
        if ("singlePress".equals(ham)) return "tek basış";
        if ("doublePress".equals(ham)) return "çift basış";
        if ("longPress".equals(ham)) return "uzun basış";
        return ham;
    }

    static Map<String, String> bos() { return new HashMap<String, String>(); }

    private Veri() { }
}
