# TJC kurulum listesi (otomatik üretildi – elle düzenlemeyin)

Kaynak: `araclar/arayuz-yap.mjs`. Editör: **USART HMI** (TJC). Proje: cihaz **TJC4832T135_011**, yatay (90°), kodlama **iso-8859-9**.

## Resimler (sırayla ekle)

| No | Dosya |
|---|---|
| 0 | resimler/ana_kapali.png |
| 1 | resimler/ana_acik.png |
| 2 | resimler/perde_normal.png |
| 3 | resimler/perde_basili.png |
| 4 | resimler/led_kapali.png |
| 5 | resimler/led_acik.png |
| 6 | resimler/gece.png |

## Yazı tipleri (Araçlar → Yazı tipi üretici)

| No | Ad | Boy | Karakterler |
|---|---|---|---|
| 0 | f16 | 16 | ` !"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\]^_ˋabcdefghijklmnopqrstuvwxyz{\|}~ÇĞİÖŞÜçğıöşü°·` |
| 1 | f24 | 24 | ` !"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\]^_ˋabcdefghijklmnopqrstuvwxyz{\|}~ÇĞİÖŞÜçğıöşü°·` |
| 2 | r40 | 40 | `0123456789:,.%°- ` |
| 3 | r72 | 72 | `0123456789:` |

## program.s

```
bkcmd=0
baud=115200
dim=100
sys0=0
page 0
```

## Sayfa 0: ana (arka plan resmi 0)

- Sayfaya giriş (Postinitialize):
```
sys0=0
prints "P:ana",0
printh FF FF FF
```
- Sayfaya dokunma (Touch Press):
```
sys0=0
```

| Ad | Tür | x | y | w | h | Yazı tipi | Renk (pco) | sta | picc / picc2 | Başlangıç yazısı |
|---|---|---|---|---|---|---|---|---|---|---|
| t_saat | t | 330 | 4 | 140 | 40 | 2 | #ffffff (65535) | kırpma resmi | 0 | 21:47 |
| t_tarih | t | 14 | 27 | 260 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | 2 Aralık Salı |
| t_sic | t | 12 | 120 | 116 | 48 | 2 | #00d4ff (1727) | kırpma resmi | 0 | 21,4° |
| t_nem | t | 14 | 184 | 112 | 20 | 0 | #c9b6ff (52671) | kırpma resmi | 0 | Nem %62 |
| q_av1 | q | 138 | 56 | 78 | 125 |  |  |  | 0 |  |
| s_av1 | t | 141 | 156 | 72 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | Kapalı |
| q_av2 | q | 222 | 56 | 78 | 125 |  |  |  | 0 |  |
| s_av2 | t | 225 | 156 | 72 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | Kapalı |
| q_hol | q | 306 | 56 | 78 | 125 |  |  |  | 0 |  |
| s_hol | t | 309 | 156 | 72 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | Kapalı |
| q_mut | q | 390 | 56 | 78 | 125 |  |  |  | 0 |  |
| s_mut | t | 393 | 156 | 72 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | Kapalı |
| q_yem | q | 138 | 187 | 78 | 125 |  |  |  | 0 |  |
| s_yem | t | 141 | 287 | 72 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | Kapalı |
| q_per | q | 222 | 187 | 78 | 125 |  |  |  | 0 |  |
| s_per | t | 225 | 287 | 72 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | Kapalı |
| q_led | q | 306 | 187 | 78 | 125 |  |  |  | 0 |  |
| s_led | t | 309 | 287 | 72 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 0 | Kapalı |
| b_hep | b | 390 | 187 | 78 | 125 |  |  | kırpma resmi | 0 / 1 |  |
| tm0 | tm |  |  |  |  |  |  |  |  | tim=1000 en=1 |

**q_av1** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:avize1",0
printh FF FF FF
```

**q_av2** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:avize2",0
printh FF FF FF
```

**q_hol** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:hol",0
printh FF FF FF
```

**q_mut** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:mutfak",0
printh FF FF FF
```

**q_yem** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:yemek",0
printh FF FF FF
```

**q_per** – Dokunma bırakma (Touch Release):
```
sys0=0
page perde
```

**q_led** – Dokunma bırakma (Touch Release):
```
sys0=0
page led
```

**b_hep** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:hepsikapat",0
printh FF FF FF
```

**tm0** – Zamanlayıcı olayı:
```
sys0++
if(sys0>=60)
{
  page gece
}
```

## Sayfa 1: perde (arka plan resmi 2)

- Sayfaya giriş (Postinitialize):
```
sys0=0
prints "P:perde",0
printh FF FF FF
```
- Sayfaya dokunma (Touch Press):
```
sys0=0
```

| Ad | Tür | x | y | w | h | Yazı tipi | Renk (pco) | sta | picc / picc2 | Başlangıç yazısı |
|---|---|---|---|---|---|---|---|---|---|---|
| b_geri | b | 8 | 6 | 96 | 36 |  |  | kırpma resmi | 2 / 3 |  |
| t_saat | t | 330 | 4 | 140 | 40 | 2 | #ffffff (65535) | kırpma resmi | 2 | 21:47 |
| j_p1 | j | 22 | 92 | 124 | 12 |  | #00d4ff (1727) |  |  | val=60 bco=#1d2045 |
| s_p1 | t | 16 | 110 | 136 | 18 | 0 | #9fefff (40831) | kırpma resmi | 2 | %60 açık |
| b_p1ac | b | 20 | 140 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| b_p1dur | b | 20 | 196 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| b_p1kapat | b | 20 | 252 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| j_p2 | j | 178 | 92 | 124 | 12 |  | #00d4ff (1727) |  |  | val=60 bco=#1d2045 |
| s_p2 | t | 172 | 110 | 136 | 18 | 0 | #9fefff (40831) | kırpma resmi | 2 | %60 açık |
| b_p2ac | b | 176 | 140 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| b_p2dur | b | 176 | 196 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| b_p2kapat | b | 176 | 252 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| b_p12ac | b | 332 | 140 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| b_p12dur | b | 332 | 196 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| b_p12kapat | b | 332 | 252 | 128 | 50 |  |  | kırpma resmi | 2 / 3 |  |
| tm0 | tm |  |  |  |  |  |  |  |  | tim=1000 en=1 |

**b_geri** – Dokunma bırakma (Touch Release):
```
sys0=0
page ana
```

**b_p1ac** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p1_ac",0
printh FF FF FF
```

**b_p1dur** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p1_dur",0
printh FF FF FF
```

**b_p1kapat** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p1_kapat",0
printh FF FF FF
```

**b_p2ac** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p2_ac",0
printh FF FF FF
```

**b_p2dur** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p2_dur",0
printh FF FF FF
```

**b_p2kapat** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p2_kapat",0
printh FF FF FF
```

**b_p12ac** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p12_ac",0
printh FF FF FF
```

**b_p12dur** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p12_dur",0
printh FF FF FF
```

**b_p12kapat** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:p12_kapat",0
printh FF FF FF
```

**tm0** – Zamanlayıcı olayı:
```
sys0++
if(sys0>=60)
{
  page gece
}
```

## Sayfa 2: led (arka plan resmi 4)

- Sayfaya giriş (Postinitialize):
```
sys0=0
prints "P:led",0
printh FF FF FF
```
- Sayfaya dokunma (Touch Press):
```
sys0=0
```

| Ad | Tür | x | y | w | h | Yazı tipi | Renk (pco) | sta | picc / picc2 | Başlangıç yazısı |
|---|---|---|---|---|---|---|---|---|---|---|
| b_geri | b | 8 | 6 | 96 | 36 |  |  | kırpma resmi | 4 / 5 |  |
| t_saat | t | 330 | 4 | 140 | 40 | 2 | #ffffff (65535) | kırpma resmi | 4 | 21:47 |
| q_led0 | q | 10 | 52 | 148 | 100 |  |  |  | 4 |  |
| s_led0 | t | 68 | 110 | 84 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 4 | Kapalı |
| q_led1 | q | 166 | 52 | 148 | 100 |  |  |  | 4 |  |
| s_led1 | t | 224 | 110 | 84 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 4 | Kapalı |
| q_led2 | q | 322 | 52 | 148 | 100 |  |  |  | 4 |  |
| s_led2 | t | 380 | 110 | 84 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 4 | Kapalı |
| q_led3 | q | 10 | 158 | 148 | 100 |  |  |  | 4 |  |
| s_led3 | t | 68 | 216 | 84 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 4 | Kapalı |
| q_led4 | q | 166 | 158 | 148 | 100 |  |  |  | 4 |  |
| s_led4 | t | 224 | 216 | 84 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 4 | Kapalı |
| q_led5 | q | 322 | 158 | 148 | 100 |  |  |  | 4 |  |
| s_led5 | t | 380 | 216 | 84 | 18 | 0 | #8f97b8 (36023) | kırpma resmi | 4 | Kapalı |
| b_ledac | b | 10 | 266 | 226 | 46 |  |  | kırpma resmi | 4 / 5 |  |
| b_ledkap | b | 244 | 266 | 226 | 46 |  |  | kırpma resmi | 4 / 5 |  |
| tm0 | tm |  |  |  |  |  |  |  |  | tim=1000 en=1 |

**b_geri** – Dokunma bırakma (Touch Release):
```
sys0=0
page ana
```

**q_led0** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:led0",0
printh FF FF FF
```

**q_led1** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:led1",0
printh FF FF FF
```

**q_led2** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:led2",0
printh FF FF FF
```

**q_led3** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:led3",0
printh FF FF FF
```

**q_led4** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:led4",0
printh FF FF FF
```

**q_led5** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:led5",0
printh FF FF FF
```

**b_ledac** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:ledhepsi_ac",0
printh FF FF FF
```

**b_ledkap** – Dokunma bırakma (Touch Release):
```
sys0=0
prints "D:ledhepsi_kapat",0
printh FF FF FF
```

**tm0** – Zamanlayıcı olayı:
```
sys0++
if(sys0>=60)
{
  page gece
}
```

## Sayfa 3: gece (arka plan resmi 6)

- Sayfaya giriş (Postinitialize):
```
sys0=0
prints "P:gece",0
printh FF FF FF
```
- Sayfaya dokunma (Touch Press):
```
sys0=0
dim=100
page ana
```

| Ad | Tür | x | y | w | h | Yazı tipi | Renk (pco) | sta | picc / picc2 | Başlangıç yazısı |
|---|---|---|---|---|---|---|---|---|---|---|
| t_saat | t | 0 | 70 | 480 | 80 | 3 | #7a5cff (31487) | kırpma resmi | 6 | 21:47 |
| t_tarih | t | 0 | 162 | 480 | 28 | 1 | #5b5f80 (23280) | kırpma resmi | 6 | 2 Aralık Salı |
| t_sic | t | 0 | 200 | 480 | 28 | 1 | #5b5f80 (23280) | kırpma resmi | 6 | 21,4° · Nem %62 |

