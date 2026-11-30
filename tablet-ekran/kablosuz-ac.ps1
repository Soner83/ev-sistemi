# Tablet yeniden başladıktan sonra: tableti USB ile tak, bu dosyayı çalıştır, kabloyu çıkar.
# Tablette ağdan ADB'yi (5555) açar; tablet bir sonraki yeniden başlatmaya kadar kablosuz kalır.
$adb = "$env:USERPROFILE\android-adb\platform-tools\adb.exe"
& $adb wait-for-usb-device
& $adb -d tcpip 5555
Start-Sleep 4
& $adb connect 192.168.1.147:5555
Write-Host "`nTamam: kabloyu çıkarabilirsin." -ForegroundColor Green
Start-Sleep 5
