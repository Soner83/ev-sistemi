# SONER SMART TV APK'sini derler. Cikti: cikti\soner-smart-tv.apk
# Araclar: C:\Users\soner\android-build (jdk, bt\android-14, plat\android-9)
$ErrorActionPreference = 'Stop'
$B   = "$env:USERPROFILE\android-build"
$JDK = (Get-ChildItem "$B\jdk" -Directory)[0].FullName
$BT  = "$B\bt\android-14"
$JAR = "$B\plat\android-9\android.jar"
$env:JAVA_HOME = $JDK
$env:PATH = "$JDK\bin;$env:PATH"

$K = $PSScriptRoot
$O = "$K\cikti"
if (Test-Path $O) { Remove-Item $O -Recurse -Force }
New-Item -ItemType Directory -Force "$O\sinif", "$O\dex" | Out-Null

# 1) Manifest -> taban APK
& "$BT\aapt2.exe" link -o "$O\taban.apk" -I $JAR --manifest "$K\AndroidManifest.xml" -A "$K\assets" `
    --min-sdk-version 23 --target-sdk-version 28 --version-code 1 --version-name 1.0
if ($LASTEXITCODE) { throw 'aapt2 basarisiz' }

# 2) Java -> class
& javac -source 8 -target 8 -bootclasspath $JAR -nowarn -encoding UTF-8 -d "$O\sinif" `
    (Get-ChildItem "$K\src" -Recurse -Filter *.java).FullName
if ($LASTEXITCODE) { throw 'javac basarisiz' }

# 3) class -> dex
# (cok sinif dosyasi komut satirini asiyor; once tek jar yapilir)
& jar cf "$O\siniflar.jar" -C "$O\sinif" .
& "$BT\d8.bat" --release --min-api 23 --lib $JAR --output "$O\dex" "$O\siniflar.jar"
if ($LASTEXITCODE) { throw 'd8 basarisiz' }

# 4) dex'i APK'ye ekle
Push-Location "$O\dex"
& jar uf "$O\taban.apk" classes.dex
Pop-Location
if ($LASTEXITCODE) { throw 'jar basarisiz' }

# 5) Hizala + imzala (yerel anahtar, sadece bu uygulama icin)
& "$BT\zipalign.exe" -f 4 "$O\taban.apk" "$O\hizali.apk"
$ANAHTAR = "$K\..\..\ekran-koruyucu\uygulama\imza.keystore"
if (-not (Test-Path $ANAHTAR)) {
    & keytool -genkeypair -keystore $ANAHTAR -storepass ekran123 -keypass ekran123 -alias ekran `
        -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Karademir Ekran" | Out-Null
}
& "$BT\apksigner.bat" sign --ks $ANAHTAR --ks-pass pass:ekran123 --out "$O\soner-smart-tv.apk" "$O\hizali.apk"
if ($LASTEXITCODE) { throw 'apksigner basarisiz' }
& "$BT\apksigner.bat" verify "$O\soner-smart-tv.apk"
"HAZIR: $O\soner-smart-tv.apk ($((Get-Item "$O\soner-smart-tv.apk").Length) bayt)"


