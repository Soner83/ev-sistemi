// Tablet Internet: tek dugmeyle modemdeki Ebeveyn Kontrolu profilinin internetini keser / acar.
// Modem: TP-Link EX520v (192.168.1.1). iHost tabletine (Huawei MatePad) dokunmaz: o profilde degil.
// Sifre bu bilgisayarda Windows DPAPI ile sifreli saklanir (sifre.dat), sadece bu kullanici acabilir.
using System;
using System.Drawing;
using System.IO;
using System.Net;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

class Modem
{
    const string HOST = "http://192.168.1.1";
    CookieContainer cerez = new CookieContainer();
    BigInteger n, e;
    long seq;
    string key, iv, hash, token = "0";

    string Http(string yol, string govde, bool tokenli)
    {
        var r = (HttpWebRequest)WebRequest.Create(HOST + yol);
        r.CookieContainer = cerez;
        r.Timeout = 15000;
        r.Referer = HOST + "/";
        r.Method = govde == null ? "GET" : "POST";
        if (tokenli) r.Headers["TokenID"] = token;
        if (govde != null)
        {
            r.ContentType = "text/plain";
            var b = Encoding.UTF8.GetBytes(govde);
            using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length);
        }
        using (var c = (HttpWebResponse)r.GetResponse())
        using (var o = new StreamReader(c.GetResponseStream(), Encoding.UTF8)) return o.ReadToEnd();
    }

    static string Md5(string s)
    {
        using (var m = MD5.Create())
        {
            var sb = new StringBuilder();
            foreach (var b in m.ComputeHash(Encoding.UTF8.GetBytes(s))) sb.Append(b.ToString("x2"));
            return sb.ToString();
        }
    }

    static string Rakam(int adet)
    {
        var rnd = RandomNumberGenerator.Create(); var b = new byte[adet]; rnd.GetBytes(b);
        var sb = new StringBuilder(); foreach (var x in b) sb.Append((char)('0' + x % 10)); return sb.ToString();
    }

    static BigInteger Hex(string h) { return BigInteger.Parse("0" + h, System.Globalization.NumberStyles.HexNumber); }

    // RSA 512, dolgu yok, 64 karakterlik parcalar, her parca 128 hex
    string Rsa(string s)
    {
        var sb = new StringBuilder();
        var bytes = Encoding.UTF8.GetBytes(s);
        for (int p = 0; p < bytes.Length; p += 64)
        {
            var blok = new byte[64];
            Array.Copy(bytes, p, blok, 0, Math.Min(64, bytes.Length - p));
            var le = new byte[65]; for (int i = 0; i < 64; i++) le[i] = blok[63 - i];
            var c = BigInteger.ModPow(new BigInteger(le), e, n);
            var ce = c.ToByteArray(); var hx = new StringBuilder();
            for (int i = ce.Length - 1; i >= 0; i--) hx.Append(ce[i].ToString("x2"));
            sb.Append(hx.ToString().TrimStart('0').PadLeft(128, '0'));
        }
        return sb.ToString();
    }

    ICryptoTransform Aes(bool sifrele)
    {
        var a = new AesCryptoServiceProvider { Mode = CipherMode.CBC, Padding = PaddingMode.PKCS7,
            Key = Encoding.UTF8.GetBytes(key), IV = Encoding.UTF8.GetBytes(iv) };
        return sifrele ? a.CreateEncryptor() : a.CreateDecryptor();
    }

    string Gonder(string json, bool giris)
    {
        var d = Encoding.UTF8.GetBytes(json);
        var veri = Convert.ToBase64String(Aes(true).TransformFinalBlock(d, 0, d.Length));
        var imza = (giris ? "key=" + key + "&iv=" + iv + "&" : "") + "h=" + hash + "&s=" + (seq + veri.Length);
        var cevap = Http("/cgi_gdpr?9", "sign=" + Rsa(imza) + "\r\ndata=" + veri + "\r\n", !giris);
        cevap = cevap.Trim();
        if (cevap.Length == 0) return "";
        try { var c = Convert.FromBase64String(cevap); return Encoding.UTF8.GetString(Aes(false).TransformFinalBlock(c, 0, c.Length)); }
        catch { return cevap; }
    }

    public void Giris(string kimlik)
    {
        var ayir = kimlik.IndexOf('\n');
        var kullanici = ayir < 0 ? "admin" : kimlik.Substring(0, ayir);
        var sifre = ayir < 0 ? kimlik : kimlik.Substring(ayir + 1);
        var p = Http("/cgi/getGDPRParm", "", false);
        n = Hex(Regex.Match(p, "nn=\"([0-9a-fA-F]+)\"").Groups[1].Value);
        e = Hex(Regex.Match(p, "ee=\"([0-9a-fA-F]+)\"").Groups[1].Value);
        seq = long.Parse(Regex.Match(p, "seq=\"(\\d+)\"").Groups[1].Value);
        key = Rakam(16); iv = Rakam(16);
        hash = Md5(kullanici + sifre);
        var b64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(kullanici));
        var sb64 = Convert.ToBase64String(Encoding.UTF8.GetBytes(sifre));
        var c = Gonder("{\"data\":{\"UserName\":\"" + b64 + "\",\"Passwd\":\"" + sb64 +
            "\",\"Action\":\"1\",\"stack\":\"0,0,0,0,0,0\",\"pstack\":\"0,0,0,0,0,0\"},\"operation\":\"cgi\",\"oid\":\"/cgi/login\"}\r\n", true);
        if (!Regex.IsMatch(c, "\\$\\.ret\\s*=\\s*0\\s*;") && !Basarili(c) && !c.Contains("\"errorcode\":0"))
            throw new GirisHatasi("Modem girişi olmadı: " + Kisalt(c));
        var ana = Http("/", null, false);
        var m = Regex.Match(ana, "token\\s*=\\s*\"([^\"]+)\"");
        if (!m.Success) throw new Exception("Modem anahtarı (token) bulunamadı.");
        token = m.Groups[1].Value;
    }

    public void Cikis()
    {
        try { Gonder("{\"data\":{\"stack\":\"0,0,0,0,0,0\",\"pstack\":\"0,0,0,0,0,0\"},\"operation\":\"cgi\",\"oid\":\"/cgi/logout\"}\r\n", false); } catch { }
    }

    public string Istek(string islem, string oid, string ek)
    {
        return Gonder("{\"data\":{" + (ek ?? "") + "\"stack\":\"0,0,0,0,0,0\",\"pstack\":\"0,0,0,0,0,0\"},\"operation\":\"" + islem + "\",\"oid\":\"" + oid + "\"}\r\n", false);
    }

    // Profil: ad -> (stack, status)
    public bool Profil(string ad, out string stack, out string durum)
    {
        stack = null; durum = null;
        var c = Istek("gl", "DEV2_PC_PROFILE", null);
        foreach (Match m in Regex.Matches(c, "\\{[^{}]*\\}"))
        {
            var ad2 = Regex.Match(m.Value, "\"name\":\\s*\"([^\"]*)\"").Groups[1].Value;
            if (ad2 != ad) continue;
            stack = Regex.Match(m.Value, "\"stack\":\\s*\"([^\"]*)\"").Groups[1].Value;
            durum = Regex.Match(m.Value, "\"status\":\\s*\"([^\"]*)\"").Groups[1].Value;
            return true;
        }
        if (!Basarili(c)) throw new Exception("Profil okunamadı: " + Kisalt(c));
        return false;
    }

    public void DurumYaz(string ad, string yeni)
    {
        string st, d;
        if (!Profil(ad, out st, out d)) throw new Exception("Modemde \"" + ad + "\" profili yok.");
        // stack'i data icine biz koyuyoruz, Istek varsayilanini ezmesin diye ayri yazilir
        var c = Gonder("{\"data\":{\"status\":\"" + yeni + "\",\"stack\":\"" + st + "\",\"pstack\":\"0,0,0,0,0,0\"},\"operation\":\"so\",\"oid\":\"DEV2_PC_PROFILE\"}\r\n", false);
        if (!Basarili(c)) throw new Exception("Modem ayarı kabul etmedi: " + Kisalt(c));
    }

    static bool Basarili(string c) { return Regex.IsMatch(c, "\"success\"\\s*:\\s*true") || Regex.IsMatch(c, "\"errorcode\"\\s*:\\s*0[^0-9]"); }

    public static string Kisalt(string s) { s = s ?? ""; return s.Length > 160 ? s.Substring(0, 160) + "…" : s; }
}

class GirisHatasi : Exception { public GirisHatasi(string m) : base(m) { } }

class Pencere : Form
{
    static readonly string KLASOR = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string SIFRE = Path.Combine(KLASOR, "sifre.dat");
    static readonly string PROFIL_DOSYA = Path.Combine(KLASOR, "profil.txt");
    // status "1" = internet acik, "0" = durduruldu (modem arayuzundeki duraklat dugmesi gibi)
    string profil = "huuuu";
    Button dugme = new Button();
    Label bilgi = new Label();
    string durum; // "1" / "0" / null
    bool mesgul;

    public Pencere()
    {
        if (File.Exists(PROFIL_DOSYA)) { var p = File.ReadAllText(PROFIL_DOSYA, Encoding.UTF8).Trim(); if (p != "") profil = p; }
        Text = "Tablet İnternet";
        ClientSize = new Size(420, 300);
        FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(25, 30, 40);
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

        dugme.SetBounds(30, 30, 360, 170);
        dugme.FlatStyle = FlatStyle.Flat; dugme.FlatAppearance.BorderSize = 0;
        dugme.Font = new Font("Segoe UI", 18, FontStyle.Bold);
        dugme.ForeColor = Color.White;
        dugme.Click += delegate { Degistir(); };
        Controls.Add(dugme);

        bilgi.SetBounds(30, 210, 360, 80);
        bilgi.ForeColor = Color.Gainsboro; bilgi.Font = new Font("Segoe UI", 10);
        bilgi.TextAlign = ContentAlignment.TopCenter;
        Controls.Add(bilgi);

        Goster(null, "Modem okunuyor…");
        Shown += delegate { Calistir(null); };
    }

    void Goster(string d, string yazi)
    {
        durum = d;
        if (d == "1") { dugme.BackColor = Color.FromArgb(30, 170, 90); dugme.Text = "TABLETLERDE\nİNTERNET AÇIK"; }
        else if (d == "0") { dugme.BackColor = Color.FromArgb(210, 50, 50); dugme.Text = "TABLETLERDE\nİNTERNET KAPALI"; }
        else { dugme.BackColor = Color.FromArgb(90, 95, 110); dugme.Text = "…"; }
        bilgi.Text = yazi;
    }

    static string SifreOku()
    {
        if (!File.Exists(SIFRE)) return null;
        try { return Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(SIFRE), null, DataProtectionScope.CurrentUser)); }
        catch { return null; }
    }

    string SifreSor(string neden)
    {
        var f = new Form { Text = "Modem girişi", ClientSize = new Size(340, 200), FormBorderStyle = FormBorderStyle.FixedDialog,
            StartPosition = FormStartPosition.CenterParent, MaximizeBox = false, MinimizeBox = false };
        var l = new Label { Text = neden + "\nModem (192.168.1.1) kullanıcı adı ve şifresi.\nBu bilgisayarda şifreli saklanır." };
        l.SetBounds(12, 10, 320, 50);
        var lk = new Label { Text = "Kullanıcı adı" }; lk.SetBounds(12, 64, 100, 20);
        var k = new TextBox(); k.SetBounds(112, 62, 216, 24);
        var ls = new Label { Text = "Şifre" }; ls.SetBounds(12, 100, 100, 20);
        var t = new TextBox { UseSystemPasswordChar = true }; t.SetBounds(112, 98, 216, 24);
        var b = new Button { Text = "Kaydet", DialogResult = DialogResult.OK }; b.SetBounds(228, 150, 100, 32);
        f.Controls.AddRange(new Control[] { l, lk, k, ls, t, b }); f.AcceptButton = b;
        if (f.ShowDialog(this) != DialogResult.OK || t.Text == "" || k.Text.Trim() == "") return null;
        var kimlik = k.Text.Trim() + "\n" + t.Text;
        File.WriteAllBytes(SIFRE, ProtectedData.Protect(Encoding.UTF8.GetBytes(kimlik), null, DataProtectionScope.CurrentUser));
        return kimlik;
    }

    void Degistir()
    {
        if (mesgul || durum == null) { if (!mesgul) Calistir(null); return; }
        Calistir(durum == "1" ? "0" : "1");
    }

    void Calistir(string yeni)
    {
        var sifre = SifreOku();
        if (sifre == null) { sifre = SifreSor("İlk kullanım."); if (sifre == null) { Goster(null, "Şifre girilmedi. Düğmeye basınca yeniden sorar."); return; } }
        mesgul = true; dugme.Enabled = false;
        Goster(durum, yeni == null ? "Modem okunuyor…" : (yeni == "0" ? "İnternet kesiliyor…" : "İnternet açılıyor…"));
        var s = sifre;
        new Thread(() =>
        {
            string d = null, yazi; bool sifreYanlis = false;
            var m = new Modem();
            try
            {
                m.Giris(s);
                string st;
                if (yeni != null) m.DurumYaz(profil, yeni);
                if (!m.Profil(profil, out st, out d)) throw new Exception("Modemde \"" + profil + "\" profili yok.");
                yazi = (yeni == null ? "" : (d == yeni ? "Tamam. " : "Modem değişikliği göstermiyor! ")) +
                       "Son kontrol " + DateTime.Now.ToString("HH:mm:ss") + "\nGrup: " + profil + " · iHost tableti bu grupta değil";
            }
            catch (GirisHatasi ex)
            {
                sifreYanlis = ex.Message.Contains("71233");
                yazi = sifreYanlis ? "Modem: kullanıcı adı veya şifre yanlış." : ex.Message;
            }
            catch (Exception ex) { yazi = "Hata: " + ex.Message; }
            finally { m.Cikis(); }
            Gunluk((yeni ?? "oku") + " -> " + (d ?? "?") + " | " + yazi.Replace("\n", " "));
            BeginInvoke((Action)(() =>
            {
                mesgul = false; dugme.Enabled = true;
                Goster(d, yazi);
                if (sifreYanlis && MessageBox.Show(this, "Şifre yanlış olabilir. Yeniden girmek ister misiniz?", "Tablet İnternet",
                    MessageBoxButtons.YesNo) == DialogResult.Yes) { File.Delete(SIFRE); Calistir(yeni); }
            }));
        }) { IsBackground = true }.Start();
    }

    static void Gunluk(string s)
    {
        try { File.AppendAllText(Path.Combine(KLASOR, "gunluk.txt"), DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + s + "\r\n", Encoding.UTF8); } catch { }
    }

    [STAThread]
    static void Main()
    {
        bool yeni;
        using (new Mutex(true, "TabletInternetTekKopya", out yeni))
        {
            if (!yeni) return;
            Application.EnableVisualStyles();
            Application.Run(new Pencere());
        }
    }
}
