# TVKumanda.cs -> TVKumanda.exe (Windows'taki hazir .NET Framework derleyicisiyle; indirme yok)
$ErrorActionPreference = 'Stop'
$K = $PSScriptRoot
Add-Type -AssemblyName System.Drawing

# Basit simge: mor zemin uzerinde beyaz TV
$ico = "$K\tv.ico"
if (-not (Test-Path $ico)) {
    $b = New-Object Drawing.Bitmap 64, 64
    $g = [Drawing.Graphics]::FromImage($b)
    $g.SmoothingMode = 'AntiAlias'
    $g.Clear([Drawing.Color]::Transparent)
    $g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(122, 70, 210))), 0, 0, 63, 63)
    $kalem = New-Object Drawing.Pen ([Drawing.Color]::White), 5
    $g.DrawRectangle($kalem, 14, 18, 36, 24)
    $g.DrawLine($kalem, 24, 49, 40, 49)
    $g.Dispose()
    $s = [Drawing.Icon]::FromHandle($b.GetHicon())
    $f = [IO.File]::Create($ico); $s.Save($f); $f.Close()
}

$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /optimize+ /codepage:65001 /win32icon:"$ico" /out:"$K\TVKumanda.exe" `
    /r:System.Windows.Forms.dll /r:System.Drawing.dll "$K\TVKumanda.cs"
if ($LASTEXITCODE) { throw 'derleme basarisiz' }
"HAZIR: $K\TVKumanda.exe ($((Get-Item "$K\TVKumanda.exe").Length) bayt)"
