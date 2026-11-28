# Internet kesinti kaydi: her 2 sn modem ve internet kontrol edilir.
# Sadece kopma basi/bitisi yazilir. Varsayilan sure 24 saat.
param([int]$Saat = 24)
$log = Join-Path $PSScriptRoot 'kesinti-kaydi.txt'
$bitis = (Get-Date).AddHours($Saat)
"=== Izleme basladi $(Get-Date -f 'dd.MM.yyyy HH:mm:ss') ($Saat saat) ===" | Out-File $log -Append -Encoding utf8
$durum = 'ok'; $bas = $null
while ((Get-Date) -lt $bitis) {
    $modem = Test-Connection 192.168.1.1 -Count 1 -Quiet
    $net = (Test-Connection 1.1.1.1 -Count 1 -Quiet) -or (Test-Connection 8.8.8.8 -Count 1 -Quiet)
    $yeni = if (-not $modem) { 'modem-yok' } elseif (-not $net) { 'internet-yok' } else { 'ok' }
    if ($yeni -ne $durum) {
        $t = Get-Date
        if ($durum -ne 'ok') {
            "{0:dd.MM HH:mm:ss}  DUZELDI  ({1}, sure {2:N0} sn)" -f $t, $durum, ($t - $bas).TotalSeconds | Out-File $log -Append -Encoding utf8
        }
        if ($yeni -ne 'ok') {
            $bas = $t
            $acik = if ($yeni -eq 'modem-yok') { 'MODEME ULASILAMIYOR (Wi-Fi/PC tarafi)' } else { 'INTERNET YOK (modem calisiyor, hat tarafi)' }
            "{0:dd.MM HH:mm:ss}  KOPTU    {1}" -f $t, $acik | Out-File $log -Append -Encoding utf8
        }
        $durum = $yeni
    }
    Start-Sleep -Seconds 2
}
"=== Izleme bitti $(Get-Date -f 'dd.MM.yyyy HH:mm:ss') ===" | Out-File $log -Append -Encoding utf8
