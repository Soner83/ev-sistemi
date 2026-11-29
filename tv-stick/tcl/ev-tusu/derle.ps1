# Ana ekran Ev tusu yonlendirici APK'sini derler. Cikti: cikti\karademir-evtusu.apk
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
New-Item -ItemType Directory -Force "$O\sinif", "$O\dex", "$O\gen" | Out-Null

# 1) Kaynaklar + manifest -> taban APK (R.java da uretilir)
& "$BT\aapt2.exe" compile --dir "$K\res" -o "$O\res.zip"
if ($LASTEXITCODE) { throw 'aapt2 compile basarisiz' }
& "$BT\aapt2.exe" link -o "$O\taban.apk" -I $JAR --manifest "$K\AndroidManifest.xml" "$O\res.zip" `
    --java "$O\gen" --min-sdk-version 21 --target-sdk-version 28 --version-code 3 --version-name 1.2
if ($LASTEXITCODE) { throw 'aapt2 link basarisiz' }

# 2) Java -> class
$kaynak = @((Get-ChildItem "$K\src" -Recurse -Filter *.java).FullName) + @((Get-ChildItem "$O\gen" -Recurse -Filter *.java).FullName)
& javac -source 8 -target 8 -bootclasspath $JAR -nowarn -encoding UTF-8 -d "$O\sinif" $kaynak
if ($LASTEXITCODE) { throw 'javac basarisiz' }

# 3) class -> dex
$siniflar = (Get-ChildItem "$O\sinif" -Recurse -Filter *.class).FullName
& "$BT\d8.bat" --release --min-api 21 --lib $JAR --output "$O\dex" $siniflar
if ($LASTEXITCODE) { throw 'd8 basarisiz' }

# 4) dex'i APK'ye ekle
Push-Location "$O\dex"
& jar uf "$O\taban.apk" classes.dex
Pop-Location
if ($LASTEXITCODE) { throw 'jar basarisiz' }

# 5) Hizala + imzala (ekran koruyucuyla ayni yerel anahtar)
& "$BT\zipalign.exe" -f 4 "$O\taban.apk" "$O\hizali.apk"
$ANAHTAR = "$K\..\..\ekran-koruyucu\uygulama\imza.keystore"
& "$BT\apksigner.bat" sign --ks $ANAHTAR --ks-pass pass:ekran123 --out "$O\karademir-evtusu.apk" "$O\hizali.apk"
if ($LASTEXITCODE) { throw 'apksigner basarisiz' }
"HAZIR: $O\karademir-evtusu.apk ($((Get-Item "$O\karademir-evtusu.apk").Length) bayt)"

