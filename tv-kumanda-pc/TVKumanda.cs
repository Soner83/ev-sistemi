// TV KUMANDA (PC) — evdeki Android TV'leri ADB ile kumanda eder. Tek dosya, .NET Framework 4 (C# 5).
// Derleme: derle.ps1  ->  TVKumanda.exe
//
// Yapi (hicbir is pencereyi ya da klavyeyi bekletmez):
//  - Arayuz (ana is parcacigi): sadece dugmeler ve yazilar.
//  - Gonderici is parcacigi: TV'ye baglanir, tus kuyrugunu bosaltir. Tuslar TV'de acik tutulan
//    "monkey --port 1080" dinleyicisine gider (tus basina ~10 ms; "input keyevent" ~1 sn suruyordu).
//  - Klavye kancasi is parcacigi (TV modu): kendi mesaj dongusu var; tusu kuyruga atip hemen doner.
//  - Ag taramasi arka planda: 5555 portu acik cihazlar, adlari TV'nin kendisinden (IP degisse de bulur).
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class Program {
    [STAThread]
    static void Main() {
        bool yeni;
        using (var m = new Mutex(true, "Karademir.TVKumanda", out yeni)) {
            if (!yeni) { MessageBox.Show("TV Kumanda zaten açık (görev çubuğunda ya da saatin yanında).", "TV Kumanda"); return; }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new KumandaFormu());
        }
    }
}

class Tv { public string Ad; public string Adres; public override string ToString() { return Ad; } }

// ------------------------------------------------------------------ adb yardimcisi
static class Adb {
    public static readonly string Yol = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), @"android-adb\platform-tools\adb.exe");
    public static string Calistir(string arg, int msSure) {
        try {
            var bi = new ProcessStartInfo(Yol, arg);
            bi.UseShellExecute = false; bi.CreateNoWindow = true;
            bi.RedirectStandardOutput = true; bi.RedirectStandardError = true;
            bi.StandardOutputEncoding = Encoding.UTF8;
            using (var p = Process.Start(bi)) {
                var cikti = p.StandardOutput.ReadToEndAsync();
                p.StandardError.ReadToEndAsync();
                if (!p.WaitForExit(msSure)) { try { p.Kill(); } catch { } return ""; }
                return cikti.Result ?? "";
            }
        } catch { return ""; }
    }
}

// ------------------------------------------------------------------ gonderici
class Gonderici {
    const int YerelPort = 28080;
    // Bu kadar sn tus gelmezse TV'deki dinleyici kapatilir. Sebep: "monkey --port" baglaninca TV'de
    // UiAutomation acar; o acikken TV'nin kendi kumandasi ve iHost kumandasi tuslari kayboluyor,
    // EvTusu gibi erisilebilirlik servisleri de duruyor (Oturma Odasi TV, 2026-12-03).
    const int BostaSn = 60;
    readonly BlockingCollection<string> kuyruk = new BlockingCollection<string>();
    readonly Action<string, bool> durum;
    volatile Tv hedef;
    Tv bagliTv;
    Tv dinleyiciTv;   // monkey'in baslatildigi TV (baglanti yarim kalsa da TV'de kapatmak icin)
    Process dinleyici;
    TcpClient soket;
    StreamWriter yaz;

    public Gonderici(Action<string, bool> durum) {
        this.durum = durum;
        var t = new Thread(Dongu); t.IsBackground = true; t.Name = "Gonderici"; t.Start();
    }
    public void HedefSec(Tv tv) { hedef = tv; kuyruk.Add(null); }        // null = sadece baglan
    public void Gonder(string komut) { if (kuyruk.Count < 50) kuyruk.Add(komut); }
    public void Kapat() {
        try { if (yaz != null) yaz.WriteLine("quit"); } catch { }
        Kopar();   // TV'deki dinleyiciyi de kapatir
    }

    void Dongu() {
        while (true) {
            string komut;
            if (!kuyruk.TryTake(out komut, BostaSn * 1000)) {
                var bos = bagliTv ?? dinleyiciTv;
                if (bos != null) { Kopar(); durum("Boşta: " + bos.Ad + " serbest (tuşa basınca yeniden bağlanır)", false); }
                continue;
            }
            var tv = hedef;
            if (tv == null) { durum("TV seçilmedi", true); continue; }
            for (int deneme = 0; deneme < 2; deneme++) {
                if (!Hazir(tv)) { if (!Baglan(tv)) break; }
                else if (komut == null) durum("Bağlı: " + tv.Ad, false);   // zaten bagliydi: yaziyi yenile
                if (komut == null) break;
                try {
                    var st = soket.GetStream();
                    var tampon = new byte[4096];
                    while (st.DataAvailable) st.Read(tampon, 0, tampon.Length);   // eski yanitlari at
                    yaz.WriteLine(komut);
                    break;
                } catch { Kopar(); }
            }
        }
    }

    bool Hazir(Tv tv) {
        if (soket == null || bagliTv == null || bagliTv.Adres != tv.Adres) return false;
        if (dinleyici == null || dinleyici.HasExited) return false;
        try { if (soket.Client.Poll(0, SelectMode.SelectRead) && soket.Available == 0) return false; } catch { return false; }
        return true;
    }

    bool Baglan(Tv tv) {
        Kopar();
        durum("Bağlanıyor: " + tv.Ad + " …", false);
        Adb.Calistir("connect " + tv.Adres, 6000);
        Adb.Calistir("-s " + tv.Adres + " shell pkill -f com.android.commands.monkey", 5000);
        dinleyiciTv = tv;
        try {
            var bi = new ProcessStartInfo(Adb.Yol, "-s " + tv.Adres + " shell monkey --port 1080");
            bi.UseShellExecute = false; bi.CreateNoWindow = true;
            bi.RedirectStandardOutput = true; bi.RedirectStandardError = true;
            dinleyici = Process.Start(bi);
            dinleyici.OutputDataReceived += delegate { }; dinleyici.ErrorDataReceived += delegate { };
            dinleyici.BeginOutputReadLine(); dinleyici.BeginErrorReadLine();
        } catch { durum("adb bulunamadı", true); return false; }
        Adb.Calistir("-s " + tv.Adres + " forward tcp:" + YerelPort + " tcp:1080", 5000);
        var bitis = DateTime.Now.AddSeconds(12);
        while (DateTime.Now < bitis) {
            if (hedef != tv) { Kopar(); return false; }          // bu arada baska TV secildi
            if (dinleyici.HasExited) break;
            try {
                var c = new TcpClient("127.0.0.1", YerelPort);
                var st = c.GetStream(); st.ReadTimeout = 3000;
                var w = new StreamWriter(st); w.AutoFlush = true; w.NewLine = "\n";
                var r = new StreamReader(st);
                w.WriteLine("press KEYCODE_UNKNOWN");              // yoklama (TV'de bir sey yapmaz)
                if (r.ReadLine() != null) { soket = c; yaz = w; bagliTv = tv; durum("Bağlı: " + tv.Ad, false); return true; }
                c.Close();
            } catch { }
            Thread.Sleep(300);
        }
        Kopar();
        durum("Bağlanamadı: " + tv.Ad + " — TV kapalı ya da ADB kapalı olabilir", true);
        return false;
    }

    void Kopar() {
        var eski = dinleyiciTv;
        try { if (soket != null) soket.Close(); } catch { }
        try { if (dinleyici != null && !dinleyici.HasExited) dinleyici.Kill(); } catch { }
        soket = null; yaz = null; dinleyici = null; bagliTv = null; dinleyiciTv = null;
        // Yerel adb sureci olse de TV'de monkey yasamaya devam ediyor (21:51'den 00:05'e kadar kalmisti):
        // baska TV'ye gecince, bosta kalinca ve kapanista TV'de de kapat.
        if (eski != null) Adb.Calistir("-s " + eski.Adres + " shell pkill -f com.android.commands.monkey", 4000);
    }
}

// ------------------------------------------------------------------ TV modu (klavye kancasi)
static class TvModu {
    delegate IntPtr Kanca(int n, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id, Kanca f, IntPtr mod, uint thread);
    [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int n, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
    [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandle(string ad);
    static Kanca kanca; static IntPtr tutamak;
    public static volatile bool Acik;
    public static Action<int> Tus;       // kanca is parcaciginda cagrilir: hizli olmali (kuyruga atar)
    public static Action Degisti;
    static readonly Dictionary<int, int> Harita = new Dictionary<int, int> {
        {0x25,21},{0x26,19},{0x27,22},{0x28,20},{0x0D,23},{0x1B,4},{0x08,4},{0x48,3},{0x4D,164},{0x50,85},
        {0x21,24},{0x22,25},{0x6B,24},{0x6D,25},{0xBB,24},{0xBD,25} };
    static bool Basili(int vk) { return (GetAsyncKeyState(vk) & 0x8000) != 0; }

    public static void Baslat() {
        var t = new Thread(delegate () {
            kanca = Geri;
            tutamak = SetWindowsHookEx(13, kanca, GetModuleHandle(null), 0);
            Application.Run();                      // bu is parcaciginin kendi mesaj dongusu
        });
        t.IsBackground = true; t.Name = "Klavye"; t.Start();
    }
    public static void Ayarla(bool a) { Acik = a; var d = Degisti; if (d != null) d(); }

    static IntPtr Geri(int n, IntPtr w, IntPtr l) {
        if (n >= 0 && (w == (IntPtr)0x100 || w == (IntPtr)0x104)) {
            int vk = Marshal.ReadInt32(l);
            bool ctrl = Basili(0x11), alt = Basili(0x12);
            if ((vk == 0x4B && ctrl && alt) || (vk == 0x91 && !ctrl && !alt)) { Ayarla(!Acik); return (IntPtr)1; }
            if (Acik && !ctrl && !alt && !Basili(0x5B) && !Basili(0x5C)) {
                int kod;
                if (Harita.TryGetValue(vk, out kod)) { var f = Tus; if (f != null) f(kod); return (IntPtr)1; }
            }
        }
        return CallNextHookEx(tutamak, n, w, l);
    }
}

class OdaksizDugme : Button {
    public OdaksizDugme() { SetStyle(ControlStyles.Selectable, false); }
}

// ------------------------------------------------------------------ pencere
class KumandaFormu : Form {
    static readonly Color Zemin = Color.FromArgb(24, 28, 48), DugmeRenk = Color.FromArgb(52, 60, 96),
        Vurgu = Color.FromArgb(122, 70, 210), Turuncu = Color.FromArgb(200, 110, 30), Soluk = Color.FromArgb(170, 180, 210);
    static readonly Dictionary<int, string> TusAdi = new Dictionary<int, string> {
        {26,"POWER"},{3,"HOME"},{4,"BACK"},{19,"DPAD_UP"},{20,"DPAD_DOWN"},{21,"DPAD_LEFT"},{22,"DPAD_RIGHT"},
        {23,"DPAD_CENTER"},{24,"VOLUME_UP"},{25,"VOLUME_DOWN"},{164,"VOLUME_MUTE"},{85,"MEDIA_PLAY_PAUSE"},{82,"MENU"},{62,"SPACE"} };
    static readonly Dictionary<Keys, int> PencereHarita = new Dictionary<Keys, int> {
        {Keys.Up,19},{Keys.Down,20},{Keys.Left,21},{Keys.Right,22},{Keys.Enter,23},{Keys.Back,4},{Keys.Escape,4},
        {Keys.H,3},{Keys.M,164},{Keys.P,85},{Keys.Add,24},{Keys.Subtract,25},{Keys.PageUp,24},{Keys.PageDown,25} };

    readonly ComboBox secici = new ComboBox();
    readonly Label durum = new Label();
    readonly TextBox kutu = new TextBox();
    readonly NotifyIcon simge = new NotifyIcon();
    readonly System.Windows.Forms.Timer bekci = new System.Windows.Forms.Timer();
    Button modDugme;
    readonly Gonderici gonderici;
    DateTime sonTus = DateTime.Now;
    bool taraniyor;
    static readonly string AyarDosya = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "son-tv.txt");

    public KumandaFormu() {
        Text = "TV Kumanda";
        ClientSize = new Size(340, 596);
        BackColor = Zemin; ForeColor = Color.White;
        FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 10);
        KeyPreview = true;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

        gonderici = new Gonderici(DurumYaz);

        secici.DropDownStyle = ComboBoxStyle.DropDownList;
        secici.SetBounds(16, 16, 230, 28);
        secici.SelectedIndexChanged += delegate {
            var tv = secici.SelectedItem as Tv;
            if (tv != null) { gonderici.HedefSec(tv); try { File.WriteAllText(AyarDosya, tv.Ad.Split(new[] { "  (" }, StringSplitOptions.None)[0]); } catch { } }
            ActiveControl = null;
        };
        secici.DropDownClosed += delegate { ActiveControl = null; };
        Controls.Add(secici);
        Dugme("Bul", 254, 15, 70, 30, delegate { Tara(); }, DugmeRenk, 9.5f);

        durum.SetBounds(16, 50, 310, 20); durum.ForeColor = Soluk; durum.Font = new Font("Segoe UI", 8.5f);
        Controls.Add(durum);

        Dugme("Güç", 16, 80, 96, 40, delegate { Tus(26); }, Color.FromArgb(150, 50, 70), 11);
        Dugme("Ana Sayfa", 122, 80, 96, 40, delegate { Tus(3); }, DugmeRenk, 11);
        Dugme("Geri", 228, 80, 96, 40, delegate { Tus(4); }, DugmeRenk, 11);
        Dugme("▲", 130, 140, 80, 60, delegate { Tus(19); }, DugmeRenk, 16);
        Dugme("◀", 40, 205, 80, 60, delegate { Tus(21); }, DugmeRenk, 16);
        Dugme("TAMAM", 130, 205, 80, 60, delegate { Tus(23); }, Vurgu, 11);
        Dugme("▶", 220, 205, 80, 60, delegate { Tus(22); }, DugmeRenk, 16);
        Dugme("▼", 130, 270, 80, 60, delegate { Tus(20); }, DugmeRenk, 16);
        Dugme("Ses −", 16, 350, 96, 40, delegate { Tus(25); }, DugmeRenk, 11);
        Dugme("Sessiz", 122, 350, 96, 40, delegate { Tus(164); }, DugmeRenk, 10);
        Dugme("Ses +", 228, 350, 96, 40, delegate { Tus(24); }, DugmeRenk, 11);
        Dugme("Oynat / Duraklat", 16, 400, 202, 40, delegate { Tus(85); }, DugmeRenk, 10);
        Dugme("Menü", 228, 400, 96, 40, delegate { Tus(82); }, DugmeRenk, 10);

        var etiket = new Label();
        etiket.Text = "Yazı gönder (arama kutusuna; Türkçe harf çalışmaz):";
        etiket.SetBounds(16, 455, 310, 20); etiket.Font = new Font("Segoe UI", 8.5f); etiket.ForeColor = Soluk;
        Controls.Add(etiket);
        kutu.SetBounds(16, 478, 230, 28);
        kutu.KeyDown += (s, e) => { if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; YaziGonder(); } };
        Controls.Add(kutu);
        Dugme("Gönder", 254, 477, 70, 30, delegate { YaziGonder(); }, Vurgu, 9.5f);

        modDugme = Dugme("TV modu: KAPALI   (Ctrl+Alt+K)", 16, 522, 308, 36, delegate { TvModu.Ayarla(!TvModu.Acik); }, DugmeRenk, 10);

        var ipucu = new Label();
        ipucu.Text = "Klavye: oklar, Enter=Tamam, Esc=Geri, H=Ana, +/− ses, M, P";
        ipucu.SetBounds(16, 568, 315, 20); ipucu.Font = new Font("Segoe UI", 8); ipucu.ForeColor = Color.FromArgb(130, 140, 175);
        Controls.Add(ipucu);

        simge.Icon = Icon ?? SystemIcons.Application; simge.Text = "TV Kumanda"; simge.Visible = true;
        simge.MouseClick += delegate { Show(); WindowState = FormWindowState.Normal; Activate(); };

        TvModu.Tus = kod => { sonTus = DateTime.Now; Tus(kod); };     // kanca is parcacigindan: sadece kuyruga atar
        TvModu.Degisti = () => { try { BeginInvoke((Action)ModGuncelle); } catch { } };
        TvModu.Baslat();

        bekci.Interval = 30000;
        bekci.Tick += delegate { if (TvModu.Acik && (DateTime.Now - sonTus).TotalMinutes >= 10) TvModu.Ayarla(false); };
        bekci.Start();

        Shown += delegate { Tara(); };
        FormClosed += delegate { simge.Visible = false; simge.Dispose(); gonderici.Kapat(); };
    }

    Button Dugme(string metin, int x, int y, int en, int boy, EventHandler isi, Color renk, float punto) {
        var d = new OdaksizDugme();
        d.Text = metin; d.SetBounds(x, y, en, boy);
        d.FlatStyle = FlatStyle.Flat; d.FlatAppearance.BorderSize = 0;
        d.BackColor = renk; d.ForeColor = Color.White; d.Font = new Font("Segoe UI", punto); d.Cursor = Cursors.Hand;
        d.Click += isi;
        Controls.Add(d);
        return d;
    }

    void Tus(int kod) { string ad; if (TusAdi.TryGetValue(kod, out ad)) gonderici.Gonder("press KEYCODE_" + ad); }

    void YaziGonder() {
        var kelimeler = kutu.Text.Split(' ');
        for (int i = 0; i < kelimeler.Length; i++) {
            if (i > 0) Tus(62);
            if (kelimeler[i].Length > 0) gonderici.Gonder("type " + kelimeler[i]);
        }
        kutu.Text = ""; ActiveControl = null;
    }

    void DurumYaz(string m, bool hata) {
        if (IsDisposed) return;
        try {
            BeginInvoke((Action)delegate {
                durum.Text = m; durum.ForeColor = hata ? Color.FromArgb(255, 140, 140) : Soluk;
            });
        } catch { }
    }

    void ModGuncelle() {
        if (TvModu.Acik) {
            modDugme.Text = "TV modu: AÇIK — tuşlar TV'ye gidiyor"; modDugme.BackColor = Turuncu;
            Text = "TV Kumanda — TV MODU AÇIK"; simge.Text = "TV Kumanda — TV modu AÇIK";
            simge.ShowBalloonTip(2500, "TV modu AÇIK", "Oklar, Enter, Esc… TV'ye gidiyor. Kapatmak için Ctrl+Alt+K.", ToolTipIcon.Info);
            sonTus = DateTime.Now;
        } else {
            modDugme.Text = "TV modu: KAPALI   (Ctrl+Alt+K)"; modDugme.BackColor = DugmeRenk;
            Text = "TV Kumanda"; simge.Text = "TV Kumanda";
            simge.ShowBalloonTip(2000, "TV modu KAPALI", "Klavye yeniden bilgisayarda.", ToolTipIcon.Info);
        }
    }

    // Pencere onde iken (TV modu kapali) klavye
    protected override bool ProcessCmdKey(ref Message msg, Keys keyData) {
        bool listeAcik = ActiveControl is ComboBox && ((ComboBox)ActiveControl).DroppedDown;
        if (!(ActiveControl is TextBox) && !listeAcik && (keyData & (Keys.Control | Keys.Alt)) == 0) {
            int kod;
            if (PencereHarita.TryGetValue(keyData & Keys.KeyCode, out kod)) { Tus(kod); return true; }
        }
        return base.ProcessCmdKey(ref msg, keyData);
    }
    protected override void OnKeyPress(KeyPressEventArgs e) {   // Turkce klavyede + Shift ile yazilir
        if (!(ActiveControl is TextBox)) {
            if (e.KeyChar == '+') { Tus(24); e.Handled = true; }
            else if (e.KeyChar == '-') { Tus(25); e.Handled = true; }
        }
        base.OnKeyPress(e);
    }

    // ---- ag taramasi (arka planda)
    void Tara() {
        if (taraniyor) return;
        taraniyor = true;
        DurumYaz("TV'ler aranıyor…", false);
        ThreadPool.QueueUserWorkItem(delegate {
            var bulunan = new List<Tv>();
            try {
                var denemeler = new List<KeyValuePair<string, System.Threading.Tasks.Task>>();
                var soketler = new List<TcpClient>();
                for (int i = 2; i <= 254; i++) {
                    var c = new TcpClient(); soketler.Add(c);
                    string ip = "192.168.1." + i;
                    denemeler.Add(new KeyValuePair<string, System.Threading.Tasks.Task>(ip, c.ConnectAsync(ip, 5555)));
                }
                Thread.Sleep(2500);
                var acik = new List<string>();
                foreach (var d in denemeler) if (d.Value.Status == System.Threading.Tasks.TaskStatus.RanToCompletion) acik.Add(d.Key);
                foreach (var c in soketler) try { c.Close(); } catch { }
                foreach (var ip in acik) {
                    string a = ip + ":5555";
                    Adb.Calistir("connect " + a, 5000);
                    string ad = Adb.Calistir("-s " + a + " shell settings get global device_name", 5000).Trim();
                    if (ad == "" || ad == "null") ad = Adb.Calistir("-s " + a + " shell getprop ro.product.model", 5000).Trim();
                    if (ad == "") continue;
                    var sb = new StringBuilder();
                    foreach (char ch in ad) if (!char.IsSurrogate(ch)) sb.Append(ch);   // emoji atilir
                    bulunan.Add(new Tv { Ad = sb.ToString().Trim() + "  (" + ip + ")", Adres = a });
                }
            } catch { }
            try { BeginInvoke((Action)delegate { TaramaBitti(bulunan); }); } catch { }
        });
    }

    void TaramaBitti(List<Tv> liste) {
        taraniyor = false;
        var onceki = secici.SelectedItem as Tv;
        string son = null; try { if (File.Exists(AyarDosya)) son = File.ReadAllText(AyarDosya).Trim(); } catch { }
        secici.Items.Clear();
        foreach (var t in liste) secici.Items.Add(t);
        if (liste.Count == 0) { DurumYaz("TV bulunamadı — TV açık ve ADB açık mı? (Bul'a bas)", true); return; }
        int sec = 0;
        for (int i = 0; i < liste.Count; i++) {
            if (onceki != null && liste[i].Ad == onceki.Ad) { sec = i; break; }
            if (son != null && liste[i].Ad.StartsWith(son + "  (")) sec = i;
        }
        bool ayni = secici.SelectedIndex == sec;
        secici.SelectedIndex = sec;   // secince arka planda baglanir
        var tv = secici.SelectedItem as Tv;
        if (ayni && tv != null) gonderici.HedefSec(tv);   // secim degismediyse olay gelmez: durumu yine sor
        ActiveControl = null;
    }
}
