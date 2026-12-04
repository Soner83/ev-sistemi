# SONER SMART HOME (Android) APK'sini derler. Cikti: cikti\soner-smart-home.apk
# Araclar: C:\Users\soner\android-build (jdk, bt\android-14, plat\android-9). Gradle yok, indirme yok.
$ErrorActionPreference = 'Stop'
$B   = "$env:USERPROFILE\android-build"
$JDK = (Get-ChildItem "$B\jdk" -Directory)[0].FullName
$BT  = "$B\bt\android-14"
$JAR = "$B\plat\android-9\android.jar"
$env:JAVA_HOME = $JDK
$env:PATH = "$JDK\bin;$env:PATH"

$K = $PSScriptRoot
$O = "$K\cikti"
$SURUM_KOD = 2
$SURUM_AD  = '1.1'
if (Test-Path $O) { Remove-Item $O -Recurse -Force }
New-Item -ItemType Directory -Force "$O\sinif", "$O\dex", "$O\res" | Out-Null

# 1) Kaynaklar (simge) + manifest -> taban APK
& "$BT\aapt2.exe" compile -o "$O\res" "$K\res\mipmap\ikon.png"
if ($LASTEXITCODE) { throw 'aapt2 compile basarisiz' }
& "$BT\aapt2.exe" link -o "$O\taban.apk" -I $JAR --manifest "$K\AndroidManifest.xml" `
    (Get-ChildItem "$O\res" -Filter *.flat).FullName `
    --min-sdk-version 23 --target-sdk-version 28 --version-code $SURUM_KOD --version-name $SURUM_AD
if ($LASTEXITCODE) { throw 'aapt2 link basarisiz' }

# 2) Java -> class
& javac -source 8 -target 8 -bootclasspath $JAR -nowarn -encoding UTF-8 -d "$O\sinif" `
    (Get-ChildItem "$K\src" -Recurse -Filter *.java).FullName
if ($LASTEXITCODE) { throw 'javac basarisiz' }

# 3) class -> dex
& jar cf "$O\siniflar.jar" -C "$O\sinif" .
& "$BT\d8.bat" --release --min-api 23 --lib $JAR --output "$O\dex" "$O\siniflar.jar"
if ($LASTEXITCODE) { throw 'd8 basarisiz' }

# 4) dex'i APK'ye ekle
Push-Location "$O\dex"
& jar uf "$O\taban.apk" classes.dex
Pop-Location
if ($LASTEXITCODE) { throw 'jar basarisiz' }

# 5) Hizala + imzala (TV uygulamalariyla ayni yerel anahtar)
& "$BT\zipalign.exe" -f 4 "$O\taban.apk" "$O\hizali.apk"
$ANAHTAR = "$K\..\tv-stick\ekran-koruyucu\uygulama\imza.keystore"
& "$BT\apksigner.bat" sign --ks $ANAHTAR --ks-pass pass:ekran123 --out "$O\soner-smart-home.apk" "$O\hizali.apk"
if ($LASTEXITCODE) { throw 'apksigner basarisiz' }
& "$BT\apksigner.bat" verify "$O\soner-smart-home.apk"
Copy-Item "$O\soner-smart-home.apk" "$K\SONER-SMART-HOME.apk" -Force
"HAZIR: $K\SONER-SMART-HOME.apk ($((Get-Item "$K\SONER-SMART-HOME.apk").Length) bayt)"
