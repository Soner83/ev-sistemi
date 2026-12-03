# SONER SMART HOME – NSPanel EU sürücüsü (Tasmota ESP32 + Berry)
# Ekran: TJC 480x320 yatay, arayüz nspanel\tjc (utf-8). Sunucu: Node-RED NSPanel sekmesi.
# Kurulum (ileride, onayla): dosyayı Tasmota dosya sistemine yükle, autoexec.be içine: load("soner_nspanel.be")
# Röleler: Röle1 = AVİZE 1, Röle2 = AVİZE 2 (Tasmota'nın kendi tuş→röle bağı korunur; ağ olmadan da çalışır).

import json
import string
import webclient

class SonerPanel
  static var SUNUCU = "http://192.168.1.112:1880/nspanel/api"
  static var GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"]
  static var AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
  var ser, buf, sayfa, d, sayac, son_dakika, hata_say

  def init()
    self.ser = serial(17, 16, 115200, serial.SERIAL_8N1)
    self.buf = bytes()
    self.sayfa = "ana"
    self.d = nil
    self.sayac = 0
    self.son_dakika = -1
    self.hata_say = 0
    tasmota.add_driver(self)
    tasmota.add_rule("Power1#State", / -> self.role_yaz())
    tasmota.add_rule("Power2#State", / -> self.role_yaz())
    tasmota.set_timer(3000, / -> self.tam_yenile())
  end

  # UTF-8 ekran (USART HMI projesi utf-8): metin AYNEN geçer, çevrilmez (çift kodlama yok).
  # Yalnız ekran yazı tiplerinde bulunan çok baytlı harfler geçer (Ç Ğ İ Ö Ş Ü ç ğ ı ö ş ü ° ·);
  # başka bir çok baytlı karakter (emoji, vb.) tek "?" olur; yarım/bozuk dizi de "?" olur.
  static def tr(s)
    var g = bytes().fromstring(s)
    var r = bytes()
    var n = size(g)
    var i = 0
    while i < n
      var c = g[i]
      if c < 0x80
        r.add(c, 1)
        i += 1
      else
        var u = 1                                    # dizinin uzunluğu (baştaki bayttan)
        if c >= 0xF0     u = 4
        elif c >= 0xE0   u = 3
        elif c >= 0xC0   u = 2
        end
        var ok = false
        if u == 2 && i + 1 < n
          var c2 = g[i + 1]
          if c == 0xC3       ok = (c2 == 0x87 || c2 == 0x96 || c2 == 0x9C || c2 == 0xA7 || c2 == 0xB6 || c2 == 0xBC)  # Ç Ö Ü ç ö ü
          elif c == 0xC4     ok = (c2 == 0x9E || c2 == 0x9F || c2 == 0xB0 || c2 == 0xB1)                              # Ğ ğ İ ı
          elif c == 0xC5     ok = (c2 == 0x9E || c2 == 0x9F)                                                          # Ş ş
          elif c == 0xC2     ok = (c2 == 0xB0 || c2 == 0xB7)                                                          # ° ·
          end
          if ok
            r.add(c, 1)
            r.add(c2, 1)
          end
        end
        if !ok r.add(0x3F, 1) end
        i += u
      end
    end
    return r
  end

  def gonder(komut)
    var b = self.tr(komut)
    b += bytes("FFFFFF")
    self.ser.write(b)
  end
  def yazi(ad, metin)  self.gonder(ad + ".txt=\"" + metin + "\"") end
  def deger(ad, alan, v) self.gonder(ad + "." + alan + "=" + str(v)) end

  # ---- Ekrandan gelen ----
  def every_50ms()
    if self.ser.available() == 0 return end
    self.buf += self.ser.read()
    var i = 0
    while i + 2 < size(self.buf)
      if self.buf[i] == 0xFF && self.buf[i + 1] == 0xFF && self.buf[i + 2] == 0xFF
        var m = i > 0 ? self.buf[0 .. i - 1].asstring() : ""   # 0..-1 Berry'de "sona kadar" demek
        self.buf = self.buf[i + 3 ..]
        i = 0
        if size(m) > 2 self.mesaj(m) end
      else
        i += 1
      end
    end
    if size(self.buf) > 256 self.buf = bytes() end
  end

  def mesaj(m)
    var tur = m[0 .. 1]
    var a = m[2 ..]
    if tur == "P:"
      self.sayfa = a
      self.tam_yenile()
    elif tur == "D:"
      if a == "avize1"      tasmota.set_power(0, !tasmota.get_power()[0])
      elif a == "avize2"    tasmota.set_power(1, !tasmota.get_power()[1])
      else
        if a == "hepsikapat"
          tasmota.set_power(0, false)
          tasmota.set_power(1, false)
        end
        self.komut(a)
      end
    end
  end

  # ---- Sunucu ----
  def komut(a)
    var cl = webclient()
    cl.set_timeouts(2000, 4000)
    cl.begin(self.SUNUCU + "/komut")
    cl.add_header("Content-Type", "application/json")
    var kod = cl.POST(json.dump({"a": a}))
    cl.close()
    if kod != 200 log("NSP: komut " + a + " kod " + str(kod), 2) end
    tasmota.set_timer(700, / -> self.durum_al())
    tasmota.set_timer(3000, / -> self.durum_al())
  end

  def durum_al()
    var cl = webclient()
    cl.set_timeouts(1500, 3000)
    cl.begin(self.SUNUCU + "/durum")
    var kod = cl.GET()
    var s = kod == 200 ? cl.get_string() : nil
    cl.close()
    var j = s != nil ? json.load(s) : nil
    if j == nil
      self.hata_say += 1
      if self.hata_say == 3 self.d = nil self.ekran_durum() end   # 3 hatada "Yok" göster
      return
    end
    self.hata_say = 0
    self.d = j
    self.ekran_durum()
  end

  # ---- Ekrana yazma ----
  static def durum_yazisi(v)
    if v == 1 return "Açık" elif v == 0 return "Kapalı" end
    return "Yok"
  end
  def kutu(ad, v)            # q_<ad>.picc ve s_<ad> (açık = resim 1)
    var p = v == 1 ? 1 : 0
    self.deger("q_" + ad, "picc", p)
    self.deger("s_" + ad, "picc", p)
    self.yazi("s_" + ad, self.durum_yazisi(v))
  end

  def role_yaz()
    if self.sayfa != "ana" return end
    var g = tasmota.get_power()
    self.kutu("av1", g[0] ? 1 : 0)
    self.kutu("av2", g[1] ? 1 : 0)
  end

  def ekran_durum()
    var d = self.d
    if self.sayfa == "ana"
      self.role_yaz()
      if d == nil
        for k: ["hol", "mut", "yem", "per", "led"] self.kutu(k, -1) end
        self.yazi("t_sic", "--,-°") self.yazi("t_nem", "")
        return
      end
      self.kutu("hol", d["hol"]) self.kutu("mut", d["mutfak"]) self.kutu("yem", d["yemek"])
      var acik = 0
      for v: d["led"] if v == 1 acik += 1 end end
      self.deger("q_led", "picc", acik > 0 ? 1 : 0) self.deger("s_led", "picc", acik > 0 ? 1 : 0)
      self.yazi("s_led", acik > 0 ? str(acik) + " açık" : "Kapalı")
      var p = d["perde"]
      var pa = (p[0] > 0 || p[1] > 0) ? 1 : 0
      self.deger("q_per", "picc", pa) self.deger("s_per", "picc", pa)
      self.yazi("s_per", (p[0] < 0 && p[1] < 0) ? "Yok" : (pa ? "Açık" : "Kapalı"))
      self.yazi("t_sic", d["sic"] != nil ? d["sic"] + "°" : "--,-°")
      self.yazi("t_nem", d["nem"] != nil ? "Nem %" + str(d["nem"]) : "")
    elif self.sayfa == "led"
      for i: 0 .. 5
        var v = d != nil ? d["led"][i] : -1
        self.deger("q_led" + str(i), "picc", v == 1 ? 5 : 4)
        self.deger("s_led" + str(i), "picc", v == 1 ? 5 : 4)
        self.yazi("s_led" + str(i), self.durum_yazisi(v))
      end
    elif self.sayfa == "perde"
      for i: 0 .. 1
        var a = d != nil ? d["perde"][i] : -1
        var k = "p" + str(i + 1)
        self.deger("j_" + k, "val", a < 0 ? 0 : a)
        self.yazi("s_" + k, a < 0 ? "Yok" : (a == 0 ? "Kapalı" : "%" + str(a) + " açık"))
      end
    elif self.sayfa == "gece"
      if d != nil && d["sic"] != nil
        self.yazi("t_sic", d["sic"] + "°" + (d["nem"] != nil ? " · Nem %" + str(d["nem"]) : ""))
      end
    end
  end

  def saat_yaz(zorla)
    var t = tasmota.time_dump(tasmota.rtc()["local"])
    if t["year"] < 2024 return end                    # saat henüz NTP'den gelmedi
    if !zorla && t["min"] == self.son_dakika return end
    self.son_dakika = t["min"]
    self.yazi("t_saat", string.format("%02d:%02d", t["hour"], t["min"]))
    if self.sayfa == "ana" || self.sayfa == "gece"
      self.yazi("t_tarih", str(t["day"]) + " " + self.AYLAR[t["month"] - 1] + " " + self.GUNLER[t["weekday"]])
    end
    if self.sayfa == "gece"
      self.gonder("dim=" + ((t["hour"] >= 22 || t["hour"] < 7) ? "8" : "30"))
    end
  end

  def tam_yenile()
    self.saat_yaz(true)
    self.ekran_durum()
    self.durum_al()
  end

  def every_second()
    self.sayac += 1
    self.saat_yaz(false)
    var aralik = self.sayfa == "gece" ? 30 : 2
    if self.sayac % aralik == 0 self.durum_al() end
  end
end

soner_panel = SonerPanel()
