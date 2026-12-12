# CLAUDE.md — Hafıza ve değişiklik günlüğü

Bu dosya, Soner ile yaptığımız işlerin kısa hafızasıdır. Her oturumda okunur.
**Kural:** Önemli bir değişiklik yapıldığında, `docs/gunluk-arsiv.md` dosyasının en altına tarihle bir satır eklenir (günlük artık bu dosyada tutulmaz).
Detaylı notlar ayrıca `C:\Users\soner\.claude\projects\C--Users-soner-Desktop-CLAUDECODE\memory\` klasöründe durur.

## Kullanıcı ve çalışma tarzı
- Dil: Türkçe. Cevaplar kısa, sade ve önce sonuç şeklinde olmalı (global ayar: `C:\Users\soner\.claude\CLAUDE.md`). "Detaylı anlat" denirse uzun anlatılır.
- Bilgisayar: Windows 10 Home, Intel Celeron N4020, 3,7 GB RAM, 128 GB SSD. Yavaşlamanın ana nedeni düşük RAM.
- Sürekli onay var (22.11.2026): ev ağı/akıllı ev işlerinde sormadan uygula, sonra raporla.
- **Mutlak yasaklar:** modemdeki DHCP rezervasyonlarına/IP'lere (.112, .126, .127, .135, .138, .140) dokunma; Homebridge/go2rtc/kamera ayarlarını bozma; mevcut cihaz, otomasyon ve Zigbee/Wi-Fi bağlarına dokunma; şifre yazma ve iHost token "Allow" tıklaması kullanıcıya aittir.
- Değişiklik öncesi yedek al.
- **Türkçe kural (2026-12-12):** Tüm projelerde ad, başlık, ekran ve bildirim yazıları mümkün olduğunca Türkçe olur ("Fenerbahçe Canlı", "Live" değil). Yol/URL adları teknik kalabilir.
- **İsim kuralı (2026-11-25):** iHost'a eklenen her YENİ cihazın adı BÜYÜK HARFLE (Türkçe: `toLocaleUpperCase('tr-TR')`), ör. "XIAOMI SICAKLIK SENSÖRÜ". Mevcut cihaz adları değiştirilmez.
- `C:\Program Files` altında silme işlemini güvenlik koruması engelliyor; gerekirse kullanıcı kendi yapar.
- **Gemini ile ortak çalışma kuralı (2026-12-11):** Projelerde işi böl. **Planı ve testleri Claude yapar**, **kodu Antigravity (`agy`) içindeki Gemini'ye yazdırır.** Model: hesapta "Gemini neon high" (4 neon high) varsa onu seç; yoksa hesaptaki en güçlü Gemini'yi seç. `agy` bulunamazsa kur. Gemini'nin token/kotası biterse Claude görevi devralıp kodu kendisi yazar. Yazılan kodu Claude test eder ve doğrular. (Yukarıdaki mutlak yasaklar ve onay kuralları Gemini'nin işleri için de geçerli.) **Güncelleme (2026-12-11, kullanıcı: "bundan sonra ben demeden Gemini ile çalışacaksın"):** Kod yazılan/değişen HER işte Claude kullanıcı söylemesini beklemeden Gemini ile çalışır: Claude plan + test + canlı doğrulama, Gemini kod. Gemini işleri kullanıcıya sorulmadan başlatılır; birbirine dokunmayan dosyalar paralel (en çok 2–3 `agy`, RAM az). Komut: `agy --model gemini-4-hydrogen-xhigh --dangerously-skip-permissions -p "<görev>"` (arka plan). Gemini'ye canlı sisteme bağlanma/`yukle` yaptırılmaz; canlıya yalnız Claude yamalar (önce yedek).
- **ChatGPT (Codex) ile ortak çalışma (2026-12-12):** `codex` CLI kuruldu (0.177.1, `npm i -g @openai/codex`). Gemini ile aynı düzen: Claude plan + test, Codex kod; ikinci kod yazıcı olarak Gemini'nin kotası bitince ya da paralel iş için kullanılır. Komut: `codex exec --skip-git-repo-check --dangerously-bypass-approvals-and-sandbox "<görev>"` (arka plan; Windows'ta sandbox salt okunur kaldığı için bu mod kullanıcıca onaylandı 2026-12-12, yalnız proje klasöründe çalıştır). PowerShell'de `codex.cmd` yaz. Giriş yapıldı (ChatGPT hesabı, `codex login status` ile bak); giriş düşerse kullanıcı yeniden yapar, o zamana kadar Gemini/Claude devam eder. Canlı sisteme dokunma yasağı Codex için de geçerli.

## Projeler (özet)
1. **Akıllı ev sistemi** — Sonoff iHost (.112) üzerinde Docker add-on'lar: go2rtc, Homebridge, eWeLink Smart Home, Tile2CUBE. 4 Xiaomi kamera go2rtc ile. Cosa ısıtma köprüsü Homebridge içinde. Rapor: `ev-ag-analiz-raporu.md`, yedekler: `yedek-2026-11-21\`. Ayrıntı: memory `akilli-ev-sistemi.md`.
2. **Ev Paneli** — iHost üzerinde Node-RED ile tablet panosu: `http://192.168.1.112:1880/panel` (mini: `/panel/mini`, hava: `/panel/hava`). Kaynak: `ev-paneli\`. Ayrıntı: memory `ev-paneli-dashboard.md`.
4. **SONER SMART HOME (iOS)** — iPhone 12 için SwiftUI uygulaması, ayrı klasör `soner-smart-home\`. Aşama 1 (örnek verili arayüz) bitti ve GitHub bulut Mac'inde hatasız derlendi (gizli depo Soner83/soner-smart-home, sonuç `ci-sonuc` dalı); iPhone'a yükleme Mac ister: `docs\MACOS-GEREKENLER.md`. Her aşama kullanıcı onayıyla. Mevcut sistemlere (iHost, Homebridge, eWeLink, kamera, modem, Kesto) dokunmaz; Home Assistant yok. Ayrıntı: memory `soner-smart-home-ios.md`.
5. **SONER SMART HOME (web + 3D)** — tek web uygulaması, iHost Node-RED sekmesi "SONER SMART HOME" (id `b196e47a88adec23`): `http://192.168.1.112:1880/ssh`. Kaynak `soner-smart-home-web\`. Cihazlar mevcut `/panel/api/*` üzerinden. Plan: `soner-smart-home\docs\3D-IHOST-DURUM-VE-PLAN.md`. Ayrıntı: memory `soner-smart-home-web.md`.
6. **SONER SMART TV** — Oturma Odası TV'si (TCL, .132) için kendi ana ekranımız `com.karademir.smarttv` (kaynak `tv-stick\tcl\soner-smart-tv\`): ana ekran, Akıllı Ev, Kameralar, Senaryolar, Hızlı Ayarlar; açılışta ve Home'da EvTusu ile gelir. 7 aşama bitti (2026-11-28). Son rapor `tv-stick\tcl\SONER-SMART-TV-SON-RAPOR.md`. Geri alma: `pm disable-user --user 0 com.karademir.smarttv`. Ayrıntı: memory `soner-smart-tv.md`.
3. **Reolink Bursa** — Bursa'daki Reolink kamerayı eve bağlama denemesi. Neolink kimlik doğrulamada başarısız; temizlendi. Öneri: RTSP destekli, prize takılı model. Ayrıntı: memory `reolink-bursa-projesi.md`.

- Ağ envanteri ve sabit IP kuralları: `ag-envanteri.md` (15 DHCP rezervasyonu; yeni cihaz eklerken önce onay).

## Açık işler
- Oturma Odası TV kanal geçişi (2026-12-06 gerçek kumandayla ölçüldü): tuş→TCL ayarlama ~0,6 sn (TCL tuş bırakılınca +0,45 sn bekliyor), ilk görüntü 1,5–2,5 sn (yayına bağlı). EvTusu gecikme eklemiyor. Bizim tarafta kısaltılacak yer kalmadı.
- SONER SMART TV kamera HD (ara verildi 2026-11-28): go2rtc'ye `*_hd` satırları kayıtlı değil (yeniden başlatma sonrası 404). Kullanıcı go2rtc editörüne (:1984, şifre onda) giriş yapınca Claude satırları kontrol edip ekleyecek ve yeniden başlatacak (`tv-stick\tcl\soner-smart-tv\HD-KAMERA-EKLEME.md`). TV uygulaması ve Node-RED aktarması HD'ye hazır; HD gelince kendiliğinden kullanılır. Yatak Odası kamerası zayıf Wi-Fi yüzünden çoğu zaman açılmıyor.
- SONER SMART HOME (ara verildi 2026-11-25): önce iOS uygulamasını Windows'tan yükleme (2. yol: bulut Mac .ipa + Sideloadly/AltStore), Android sürümü yapıldı (2026-11-29, `soner-smart-home-android\`, indirme `:1880/uygulama`); telefonda/MatePad'de deneme kullanıcıda.
- Kamera Wi-Fi sinyali (yatak odası), Huawei AP kanalı.
- Google Nest anonsu: iki hoparlör artık en-US; Google'ın kendi "Hey Google, broadcast" komutu kullanıcıda denenecek. Türkçe anons için Cast panosunda ANONS kartı var (2026-11-29).
- Xiaomi oturumu süresi dolunca yeniden giriş: `node xiaomi-kopru\fizibilite.mjs` + oturumu `/xiaomi/api/oturum`'a yükle.
- Xiaomi derece (Bluetooth) köprüye eklenemedi; Bluetooth ağ geçidi yok. Alternatif: Zigbee derece (ör. SONOFF SNZB-02).
- Yeni görünüm (EVİM · YENİ GÖRÜNÜM) CAST panoları duruyor, silinmedi.
- go2rtc RTSP kimlik doğrulaması; olası go2rtc HTTPS.
- Lavasoft Web Companion (`C:\Program Files (x86)\Lavasoft`) ve Avast AntiTrack (`C:\Program Files\Avast Software`) artıkları kullanıcı tarafından elle silinecek (~245 MB).
- Intel Driver & Support Assistant ve Intel Computing Improvement Program kaldırılabilir (isteğe bağlı).
- İnternet kopmaları (2026-11-25): kaynak hat (PPPoE 17:21'de yeniden kuruldu, modem açık kaldı). 24 saatlik kayıt `internet-izleme\kesinti-kaydi.txt`. Kullanıcı Türk Telekom'u arayacak. Modem 5 GHz kanal 124 (DFS) → 36–48 önerildi, değiştirilmedi.

## Araçlar ve bağlantılar
- GitHub bağlayıcısı çalışıyor: hesap **Soner83** (açık depo yok). Eklentiden gelen ikinci "plugin:github:github" bağlantısı bozuk kimlik bilgisi yüzünden hata veriyor, önemsiz.
- Kurulu özel skill'ler (`C:\Users\soner\.claude\skills\`): `caveman` (kısa cevap modu), `karpathy-guidelines` (4 kodlama kuralı).
- Listeden kurulması için kart gösterilen paketler (kullanıcı kendi onaylar): Superpowers, Productivity, GitHub Portfolio Builder, CodeRabbit, Caveman Mode: Short Answers. Kurulup kurulmadığı doğrulanmadı.
- claude-mem kurulmadı (onaylı listede yok, arka plan programı RAM'i yorar). "ponytail" listede bulunamadı.

## Kalıcı kurallar ve sabit bilgiler (günlükten damıtıldı; ayrıntı arşivde)
**Çalışma kuralları**
- Canlıya yazmadan önce yedek: `ev-paneli\yedek\` (git dışı). Node-RED'de yalnız ilgili sekme/düğüm `PUT /flow/<sekme-id>` ile güncellenir; önce canlının git'teki kaynakla aynı olduğu doğrulanır. İşlev düğümüne yamarken gerçek satır sonu / `\n` eklenirse işlev derlenmez ve sayfa asılır → yedekten geri al.
- Kaynaklar proje klasörlerinde (`build-flow.mjs`, `.html`); yama sonrası kaynak da eşitlenir. Her önemli değişiklik **`docs\gunluk-arsiv.md`** sonuna tarihle bir satır olarak eklenir (bu dosyaya değil).
- **"Sil" denince** akıllı ev sistemine dokunan hiçbir şey silinmez (silme kuralı). Silme/para/güvenlik uyarıları kısaltılmaz.
- Cast kartında görsel değişiklik → aynı öğeye sahip **tüm** kartlara uygula (kart tutarlılığı; pil rozeti `.pilr` ortak).
- Perde `percentage` = **kapalılık** (0 tam açık, 100 tam kapalı). Pencere sensörü `contact:true` = AÇIK. Cosa Isıtma Modu uygulamalardan salt okunur; alarm/kamera/kamera prizi işlemleri onay ister; senaryolara girmez.
- ADB yalnız bakım için açılır, iş bitince kapatılır (TCL'de açıkken USB bellek görünmez). TV kumanda ölüyse önce TV'de `monkey` var mı bak (PC TV Kumanda programı bırakıyordu; düzeltildi, 60 sn sonra kapatır).
- iHost eklenti imaj güncellemesi (arayüzden) volume'u koparır: Run formunda eski volume'u bağla; Homebridge kendi arayüzünden güncellenir. go2rtc/Homebridge güncellemesi riskli, onaysız yapılmaz.
- "Alt Kat Wifi" (.101) cihazına dokunulmaz. Modem değişikliklerinden önce yedek (`ev-paneli\yedek\modem-*`).
- Gizli dosyalar git dışı: `gizli\`, `*.dat`, `*.keystore`, yedekler. Oturum/şifre/token yazılmaz, yalnız dosya yolu anılır.

**Sabit adresler** (DHCP rezervasyonları, 15 adet; tam liste `ag-envanteri.md`; TV/tablet IP'leri değişebilir → ada göre bul)
- iHost .112 (Node-RED :1880, go2rtc :1984 şifreli, Tailscale 100.78.110.12). Modem 192.168.1.1 (TP-Link EX520v). Huawei AX2 .117 (yönetim `http://192.168.3.1`, Köprü/AP, 2,4 GHz kanal 11/20 MHz).
- Rezervasyonlar: NSPanel .108, TCL TV .130, Mi Stick .143, Mi Box .144, Huawei .117, Nest Alt Kat .102, Nest Üst Kat .103, Xiaomi Hub .123, tablet .109 (MAC 62:A6:D1:3D:CF:0D), korumalı (dokunma): .126 .127 .135 .138 .140 (kameralar vb.). TV'ler: Oturma Odası (TCL, adı "Oturma Odası Tv."), Yemek Odası (Mi Stick), Yatak Odası (Mi Box).
- Modem: 2,4 GHz kanal 1, 5 GHz kanal 112 (36'da komşu çakışması vardı).

**Node-RED sekmeleri (iHost :1880)** — Ev Paneli `evpanel0tab00001`, Xiaomi Köprüsü `e1f424c481c90ca1`, Smart Life `73d5d10180cbf140`, SONER SMART HOME web `b196e47a88adec23` (/ssh), TV Ekran Koruyucu `597a421b06a5d113`, Kapı Kamerası `f2fb92d63f9422f0`, Cast Tema `c99d7ff5f7c5a8d3`, Tablet İnternet `26ae3d8a70ec85bd`, Google Anons+Müzik `e487c6f806414576`, TV Aç/Kumanda `46879371bfad03f5`, Odalar `24efe809cb6ea73d`, Çıkış Geliş `43e0b9b85a26c073`, iHost Bakım `860288e4e7467d38`, Bağlantı İzleme `cc04ed3a585ca49f`, Android Uygulama `7268bb985e5e6a7d`.

**Cast panoları (iHost)** — cid 1 "HOŞ GELDİNİZ" (ana), cid 4 "AKILLI EV PANELİ"/SONER SMART HOME (Odalar), cid 3 gizli "SİSTEM" — **silinmemeli** (senaryo ve güvenlik modu kartları buna bağlı). Geçerli kart boyutları: 1×1, 4×1, 2×2, 4×2, 6×2, 4×3, 6×3, 4×4, 6×4, 6×6. Pano düzeni `PUT /api/v1/rest/cast/<cid>` (iHost yönetim oturumu kullanıcıdan gerekir; önce yedek).

**Otomasyonlar (çalışıyor, dokunma)** — Günlük otomatik Node-RED yedeği 12:00 (`oto-kopya\`, 14 gün); haftalık iHost yeniden başlatma Pazar 04:00 (iHost Bakım); tablet interneti zaman otomasyonu (Paz–Per 23:30, Cum–Cmt 00:30 kes, her gün 10:00 aç); Xiaomi hub gece lambası (18:00–07:00 hareket); Bağlantı İzleme kopma uyarıları; tablet ekran koruyucu (tabletekran 4.0, Bekci); EvTusu (TCL kumanda tuşları).

## Değişiklik günlüğü → `docs\gunluk-arsiv.md`
Tüm geçmiş kayıtlar (2026-11-21 → 2026-12-11, 269 madde) **[docs/gunluk-arsiv.md](docs/gunluk-arsiv.md)** dosyasında. Yeni kayıtlar oraya, en alta eklenir. Eski bir kararın/ID'nin/yedek adının ayrıntısı gerekirse önce arşivde `grep` ile ara; dosyayı baştan sona okuma (212 KB).
