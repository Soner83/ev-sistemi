# TabletInternet.cs -> TabletInternet.exe (Windows'taki hazir .NET Framework derleyicisi; indirme yok)
$ErrorActionPreference = 'Stop'
$K = $PSScriptRoot
Add-Type -AssemblyName System.Drawing

$ico = "$K\tablet.ico"
if (-not (Test-Path $ico)) {
    $b = New-Object Drawing.Bitmap 64, 64
    $g = [Drawing.Graphics]::FromImage($b)
    $g.SmoothingMode = 'AntiAlias'
    $g.Clear([Drawing.Color]::Transparent)
    $g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(210, 50, 50))), 0, 0, 63, 63)
    $kalem = New-Object Drawing.Pen ([Drawing.Color]::White), 5
    $g.DrawRectangle($kalem, 20, 12, 24, 38)
    $g.FillEllipse([Drawing.Brushes]::White, 29, 42, 6, 6)
    $g.Dispose()
    $s = [Drawing.Icon]::FromHandle($b.GetHicon())
    $f = [IO.File]::Create($ico); $s.Save($f); $f.Close()
}

$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /optimize+ /codepage:65001 /win32icon:"$ico" /out:"$K\TabletInternet.exe" `
    /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Numerics.dll /r:System.Security.dll "$K\TabletInternet.cs"
if ($LASTEXITCODE) { throw 'derleme basarisiz' }
"HAZIR: $K\TabletInternet.exe ($((Get-Item "$K\TabletInternet.exe").Length) bayt)"
