# Ekran koruyucu APK'sini derler. Cikti: cikti\tablet-ekran.apk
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

# 1) Kaynaklar (eriÅŸilebilirlik ayarÄ±) + manifest -> taban APK
& "$BT\aapt2.exe" compile --dir "$K\res" -o "$O\res.zip"
if ($LASTEXITCODE) { throw 'aapt2 compile basarisiz' }
& "$BT\aapt2.exe" link -o "$O\taban.apk" -I $JAR --manifest "$K\AndroidManifest.xml" "$O\res.zip" `
    --min-sdk-version 26 --target-sdk-version 28 --version-code 10 --version-name 4.1
if ($LASTEXITCODE) { throw 'aapt2 basarisiz' }

# 2) Java -> class
& javac -source 8 -target 8 -bootclasspath $JAR -nowarn -encoding UTF-8 -d "$O\sinif" `
    (Get-ChildItem "$K\src" -Recurse -Filter *.java).FullName
if ($LASTEXITCODE) { throw 'javac basarisiz' }

# 3) class -> dex
$siniflar = (Get-ChildItem "$O\sinif" -Recurse -Filter *.class).FullName
& "$BT\d8.bat" --release --min-api 26 --lib $JAR --output "$O\dex" $siniflar
if ($LASTEXITCODE) { throw 'd8 basarisiz' }

# 4) dex'i APK'ye ekle
Push-Location "$O\dex"
& jar uf "$O\taban.apk" classes.dex
Pop-Location
if ($LASTEXITCODE) { throw 'jar basarisiz' }

# 5) Hizala + imzala (yerel anahtar, sadece bu uygulama icin)
& "$BT\zipalign.exe" -f 4 "$O\taban.apk" "$O\hizali.apk"
$ANAHTAR = "$K\imza.keystore"
if (-not (Test-Path $ANAHTAR)) {
    & keytool -genkeypair -keystore $ANAHTAR -storepass ekran123 -keypass ekran123 -alias ekran `
        -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Karademir Ekran" | Out-Null
}
& "$BT\apksigner.bat" sign --ks $ANAHTAR --ks-pass pass:ekran123 --out "$O\tablet-ekran.apk" "$O\hizali.apk"
if ($LASTEXITCODE) { throw 'apksigner basarisiz' }
& "$BT\apksigner.bat" verify "$O\tablet-ekran.apk"
"HAZIR: $O\tablet-ekran.apk ($((Get-Item "$O\tablet-ekran.apk").Length) bayt)"
