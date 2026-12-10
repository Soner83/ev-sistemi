# Günlük otomatik yedek: iHost Node-RED'in tüm akışlarını (GET /flows) bu PC'ye kaydeder, 14 günden eskileri siler.
# Salt okur (iHost'a hiçbir şey yazmaz). Çıktı: ev-paneli\yedek\otomatik\flows-YYYYMMDD-HHmm.json (git'e girmez, yedek klasörü .gitignore'da)
# Kullanım: powershell -ExecutionPolicy Bypass -File yedek.ps1   · Günlük çalıştırma: Görev Zamanlayıcı "EvSistemi-Yedek"
$ErrorActionPreference = 'Stop'
$kok = Split-Path -Parent $PSScriptRoot
$tokenDosya = Join-Path $kok 'xiaomi-kopru\gizli\nodered-otomasyon-token.txt'
$hedef = Join-Path $kok 'ev-paneli\yedek\otomatik'
$gunluk = Join-Path $PSScriptRoot 'gunluk.txt'
function Yaz($m) { Add-Content -Path $gunluk -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m) -Encoding UTF8 }
# iHost'taki "Yedek Kontrol" sekmesine sonucu bildirir (sekme kurulu değilse sessizce atlanır; yedeği ASLA bozmaz)
function Bildir($govde) {
  try { Invoke-RestMethod -Uri 'http://192.168.1.112:1880/yedekkontrol/api/kayit' -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes(($govde | ConvertTo-Json -Compress))) -TimeoutSec 15 | Out-Null }
  catch { Yaz ("bildirim gönderilemedi: " + $_.Exception.Message) }
}
try {
  New-Item -ItemType Directory -Force $hedef | Out-Null
  $tok = (Get-Content $tokenDosya -Raw).Trim()
  $dosya = Join-Path $hedef ("flows-{0}.json" -f (Get-Date -Format 'yyyyMMdd-HHmm'))
  Invoke-WebRequest -Uri 'http://192.168.1.112:1880/flows' -Headers @{ 'x-otomasyon-token' = $tok; 'Node-RED-API-Version' = 'v1' } -UseBasicParsing -TimeoutSec 60 -OutFile $dosya
  $boyut = (Get-Item $dosya).Length
  $json = Get-Content $dosya -Raw | ConvertFrom-Json
  if ($boyut -lt 100000 -or $json.Count -lt 100) { Remove-Item $dosya; throw "Yedek şüpheli (boyut $boyut, düğüm $($json.Count)), silindi" }
  Get-ChildItem $hedef -Filter 'flows-*.json' | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force
  Yaz ("tamam {0} ({1:N0} KB, {2} düğüm)" -f (Split-Path $dosya -Leaf), ($boyut / 1KB), $json.Count)
  Bildir @{ ok = $true; ad = (Split-Path $dosya -Leaf); kb = [int]($boyut / 1KB); dugum = $json.Count }
} catch { Yaz ("HATA " + $_.Exception.Message); Bildir @{ ok = $false; hata = $_.Exception.Message }; exit 1 }
