# SONER SMART HOME – NSPanel EU ekran resimlerini (480x320) üretir.
# Kaynak: tjc/arayuz.json (önce: node araclar/arayuz-yap.mjs). Çıktı: tjc/resimler/*.png
# Windows'un kendi System.Drawing'i kullanılır; indirme yok, cihaza bağlanmaz.
Add-Type -AssemblyName System.Drawing
$kok = Split-Path -Parent $PSScriptRoot
$ui = Get-Content -Raw -Encoding UTF8 (Join-Path $kok 'tjc\arayuz.json') | ConvertFrom-Json
$cikis = Join-Path $kok 'tjc\resimler'
New-Item -ItemType Directory -Force $cikis | Out-Null

function Renk($hex, $a = 255) { $n = [Convert]::ToInt32($hex.Substring(1), 16); [Drawing.Color]::FromArgb($a, ($n -shr 16) -band 255, ($n -shr 8) -band 255, $n -band 255) }
$C = @{}; foreach ($p in $ui.renk.PSObject.Properties) { $C[$p.Name] = $p.Value }
$FN = 'Segoe UI'

function Yuvarlak($x, $y, $w, $h, $r) {
  $p = New-Object Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90); $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90); $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure(); return $p
}
function Yazi($g, $s, $boy, $renk, $x, $y, $w, $h, $hiza = 'Center', $kalin = $false) {
  $st = if ($kalin) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
  $f = New-Object Drawing.Font($FN, $boy, $st, [Drawing.GraphicsUnit]::Pixel)
  $sf = New-Object Drawing.StringFormat; $sf.Alignment = $hiza; $sf.LineAlignment = 'Center'
  $g.DrawString($s, $f, (New-Object Drawing.SolidBrush($renk)), (New-Object Drawing.RectangleF($x, $y, $w, $h)), $sf)
}
function Parilti($g, $yol, $renk) {
  foreach ($k in @(10, 7, 4)) { $pen = New-Object Drawing.Pen((Renk $renk ([int](26 - $k * 2))), $k); $pen.LineJoin = 'Round'; $g.DrawPath($pen, $yol) }
}
function Zemin($g) {
  $b = New-Object Drawing.Drawing2D.LinearGradientBrush((New-Object Drawing.Rectangle(0, 0, 480, 320)), (Renk $C.zemin1), (Renk $C.zemin2), 35)
  $g.FillRectangle($b, 0, 0, 480, 320)
}
function Ust($g, $baslik) {
  if ($baslik) { Yazi $g $baslik 18 (Renk $C.beyaz) 110 6 220 36 'Center' $true }
  else {
    $b = New-Object Drawing.Drawing2D.LinearGradientBrush((New-Object Drawing.Rectangle(14, 4, 200, 22)), (Renk $C.mavi), (Renk $C.mor), 0)
    $f = New-Object Drawing.Font($FN, 16, [Drawing.FontStyle]::Bold, [Drawing.GraphicsUnit]::Pixel)
    $g.DrawString('SONER SMART HOME', $f, $b, 12, 4)
  }
  $lb = New-Object Drawing.Drawing2D.LinearGradientBrush((New-Object Drawing.Rectangle(12, 48, 456, 2)), (Renk $C.mavi 180), (Renk $C.mor 180), 0)
  $g.FillRectangle($lb, 12, 48, 456, 1.5)
}

# ---- Simgeler (merkez cx,cy; boy s) ----
function Ikon($g, $tur, $cx, $cy, $s, $renk) {
  $pen = New-Object Drawing.Pen($renk, [Math]::Max(2, $s / 9)); $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
  $br = New-Object Drawing.SolidBrush($renk)
  switch ($tur) {
    'ampul' {
      $g.DrawEllipse($pen, $cx - $s * .32, $cy - $s * .45, $s * .64, $s * .64)
      $g.DrawLine($pen, $cx - $s * .16, $cy + $s * .28, $cx + $s * .16, $cy + $s * .28)
      $g.DrawLine($pen, $cx - $s * .12, $cy + $s * .42, $cx + $s * .12, $cy + $s * .42)
    }
    'avize' {
      $g.DrawLine($pen, $cx, $cy - $s * .5, $cx, $cy - $s * .2)
      $g.DrawArc($pen, $cx - $s * .45, $cy - $s * .45, $s * .9, $s * .5, 20, 140)
      foreach ($dx in @(-.38, 0, .38)) { $g.FillEllipse($br, $cx + $dx * $s - $s * .09, $cy + $s * .12 - ($(if ($dx -eq 0) { -$s * .06 } else { 0 })), $s * .18, $s * .26) }
    }
    'perde' {
      $g.DrawLine($pen, $cx - $s * .5, $cy - $s * .42, $cx + $s * .5, $cy - $s * .42)
      $sol = New-Object Drawing.Drawing2D.GraphicsPath; $sol.AddBezier($cx - $s * .42, $cy - $s * .38, $cx - $s * .3, $cy, $cx - $s * .1, $cy + $s * .2, $cx - $s * .3, $cy + $s * .45)
      $sag = New-Object Drawing.Drawing2D.GraphicsPath; $sag.AddBezier($cx + $s * .42, $cy - $s * .38, $cx + $s * .3, $cy, $cx + $s * .1, $cy + $s * .2, $cx + $s * .3, $cy + $s * .45)
      $g.DrawPath($pen, $sol); $g.DrawPath($pen, $sag)
      $g.DrawLine($pen, $cx - $s * .42, $cy - $s * .38, $cx - $s * .42, $cy + $s * .45); $g.DrawLine($pen, $cx + $s * .42, $cy - $s * .38, $cx + $s * .42, $cy + $s * .45)
    }
    'led' {
      $g.DrawLine($pen, $cx - $s * .5, $cy + $s * .15, $cx + $s * .5, $cy + $s * .15)
      foreach ($dx in @(-.33, 0, .33)) {
        $g.FillEllipse($br, $cx + $dx * $s - $s * .08, $cy + $s * .07, $s * .16, $s * .16)
        $g.DrawLine($pen, $cx + $dx * $s, $cy - $s * .1, $cx + $dx * $s, $cy - $s * .35)
      }
    }
    'guc' {
      $g.DrawArc($pen, $cx - $s * .38, $cy - $s * .34, $s * .76, $s * .76, -60, 300)
      $g.DrawLine($pen, $cx, $cy - $s * .48, $cx, $cy - $s * .05)
    }
    'geri' { $g.DrawLines($pen, [Drawing.PointF[]]@((New-Object Drawing.PointF(($cx + $s * .15), ($cy - $s * .3))), (New-Object Drawing.PointF(($cx - $s * .15), $cy)), (New-Object Drawing.PointF(($cx + $s * .15), ($cy + $s * .3))))) }
    'yukari' { $g.FillPolygon($br, [Drawing.PointF[]]@((New-Object Drawing.PointF($cx, ($cy - $s * .3))), (New-Object Drawing.PointF(($cx - $s * .32), ($cy + $s * .22))), (New-Object Drawing.PointF(($cx + $s * .32), ($cy + $s * .22))))) }
    'asagi' { $g.FillPolygon($br, [Drawing.PointF[]]@((New-Object Drawing.PointF($cx, ($cy + $s * .3))), (New-Object Drawing.PointF(($cx - $s * .32), ($cy - $s * .22))), (New-Object Drawing.PointF(($cx + $s * .32), ($cy - $s * .22))))) }
    'dur' { $g.FillRectangle($br, $cx - $s * .24, $cy - $s * .24, $s * .48, $s * .48) }
    'termo' {
      $g.DrawLine($pen, $cx, $cy - $s * .45, $cx, $cy + $s * .15)
      $g.DrawEllipse($pen, $cx - $s * .18, $cy + $s * .12, $s * .36, $s * .36)
      $g.FillEllipse($br, $cx - $s * .1, $cy + $s * .2, $s * .2, $s * .2)
    }
  }
}

# ---- Kutu türleri ----
function Kutu($g, $b, $acik) {
  $cz = $b.cizim; $x = $b.x; $y = $b.y; $w = $b.w; $h = $b.h
  $yol = Yuvarlak $x $y $w $h 12
  $vurgu = if ($cz.renk -eq 'mavi') { $C.mavi } else { $C.mor }
  if ($acik) {
    Parilti $g $yol $vurgu
    $ust = if ($cz.renk -eq 'mavi') { '#0b2a3d' } else { '#24164d' }
    $g.FillPath((New-Object Drawing.Drawing2D.LinearGradientBrush((New-Object Drawing.Rectangle($x, $y, $w, $h)), (Renk $ust), (Renk $C.kart), 90)), $yol)
    $g.DrawPath((New-Object Drawing.Pen((Renk $vurgu), 2)), $yol)
  } else {
    $g.FillPath((New-Object Drawing.SolidBrush((Renk $C.kart))), $yol)
    if ($cz.renk -eq 'kesik') { $pen = New-Object Drawing.Pen((Renk $C.mor 160), 1.5); $pen.DashPattern = @(4, 3); $g.DrawPath($pen, $yol) }
    else { $g.DrawPath((New-Object Drawing.Pen((Renk $C.cizgi), 1)), $yol) }
  }
  $cx = $x + $w / 2; $cy = $y + 40
  if ($acik) { $g.FillEllipse((New-Object Drawing.SolidBrush((Renk $vurgu))), $cx - 22, $cy - 22, 44, 44); $ir = Renk $C.beyaz }
  else { $g.FillEllipse((New-Object Drawing.SolidBrush((Renk '#1d2045'))), $cx - 22, $cy - 22, 44, 44); $ir = Renk $C.gri }
  Ikon $g $cz.ikon $cx $cy 26 $ir
  $satir = $cz.etiket -split '\|'
  if ($satir.Count -eq 1) { Yazi $g $satir[0] 12 (Renk $C.beyaz) $x ($y + 72) $w 22 'Center' $acik }
  else { Yazi $g $satir[0] 12 (Renk $C.beyaz) $x ($y + 66) $w 18 'Center' $acik; Yazi $g $satir[1] 12 (Renk $C.beyaz) $x ($y + 82) $w 18 'Center' $acik }
}
function LedKutu($g, $b, $acik) {
  $x = $b.x; $y = $b.y; $w = $b.w; $h = $b.h; $yol = Yuvarlak $x $y $w $h 12
  if ($acik) {
    Parilti $g $yol $C.mavi
    $g.FillPath((New-Object Drawing.Drawing2D.LinearGradientBrush((New-Object Drawing.Rectangle($x, $y, $w, $h)), (Renk '#0b2a3d'), (Renk '#1a1440'), 0)), $yol)
    $g.DrawPath((New-Object Drawing.Pen((New-Object Drawing.Drawing2D.LinearGradientBrush((New-Object Drawing.Rectangle($x, $y, $w, $h)), (Renk $C.mavi), (Renk $C.mor), 0)), 2)), $yol)
    $g.FillEllipse((New-Object Drawing.SolidBrush((Renk $C.mavi))), $x + 10, $y + 30, 40, 40); $ir = Renk $C.beyaz
  } else {
    $g.FillPath((New-Object Drawing.SolidBrush((Renk $C.kart))), $yol); $g.DrawPath((New-Object Drawing.Pen((Renk $C.cizgi), 1)), $yol)
    $g.FillEllipse((New-Object Drawing.SolidBrush((Renk '#1d2045'))), $x + 10, $y + 30, 40, 40); $ir = Renk $C.gri
  }
  Ikon $g 'led' ($x + 30) ($y + 50) 24 $ir
  Yazi $g $b.cizim.etiket 13 (Renk $C.beyaz) ($x + 58) ($y + 12) ($w - 62) 44 'Near' $true
}
function Tus($g, $b, $basili) {
  $x = $b.x; $y = $b.y; $w = $b.w; $h = $b.h; $yol = Yuvarlak $x $y $w $h 10
  if ($basili) {
    Parilti $g $yol $C.mavi
    $g.FillPath((New-Object Drawing.Drawing2D.LinearGradientBrush((New-Object Drawing.Rectangle($x, $y, $w, $h)), (Renk $C.mavi), (Renk $C.mor), 0)), $yol); $renk = Renk $C.beyaz
  } else {
    $g.FillPath((New-Object Drawing.SolidBrush((Renk '#181b3a'))), $yol); $g.DrawPath((New-Object Drawing.Pen((Renk $C.cizgi), 1)), $yol); $renk = Renk $C.acikmavi
  }
  if ($b.cizim.tip -eq 'geri') { Ikon $g 'geri' ($x + 22) ($y + $h / 2) 22 $renk; Yazi $g 'GERİ' 14 $renk ($x + 30) $y ($w - 34) $h 'Near' $true; return }
  $metinW = $g.MeasureString($b.cizim.etiket, (New-Object Drawing.Font($FN, 14, [Drawing.FontStyle]::Bold, [Drawing.GraphicsUnit]::Pixel))).Width
  $bas = $x + ($w - ($metinW + 26)) / 2
  Ikon $g $b.cizim.ikon ($bas + 9) ($y + $h / 2) 18 $renk
  Yazi $g $b.cizim.etiket 14 $renk ($bas + 22) $y ($metinW + 8) $h 'Near' $true
}

function Ciz($ad, [scriptblock]$is) {
  $bmp = New-Object Drawing.Bitmap(480, 320, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
  & $is $g
  $bmp.Save((Join-Path $cikis "$ad.png"), [Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
  "$ad.png"
}
$SAYFA = @{}; foreach ($sy in $ui.sayfalar) { $SAYFA[$sy.ad] = $sy }

foreach ($acik in @($false, $true)) {
  Ciz $(if ($acik) { 'ana_acik' } else { 'ana_kapali' }) {
    param($g); Zemin $g; Ust $g $null
    $kart = Yuvarlak 10 56 120 256 12
    $g.FillPath((New-Object Drawing.SolidBrush((Renk $C.kart))), $kart); $g.DrawPath((New-Object Drawing.Pen((Renk $C.mavi 120), 1)), $kart)
    Yazi $g 'OTURMA ODASI' 11 (Renk $C.gri) 10 64 120 18 'Center' $true
    Ikon $g 'termo' 70 100 26 (Renk $C.mavi)
    $g.FillRectangle((New-Object Drawing.SolidBrush((Renk $C.cizgi))), 30, 220, 80, 1)
    Yazi $g 'Cosa termostat' 10 (Renk $C.gri) 10 228 120 16
    foreach ($b in $SAYFA.ana.bilesen) { if ($b.cizim.tip -eq 'kutu') { Kutu $g $b $acik } }
  }
  Ciz $(if ($acik) { 'perde_basili' } else { 'perde_normal' }) {
    param($g); Zemin $g; Ust $g 'PERDELER'
    foreach ($b in $SAYFA.perde.bilesen) {
      if ($b.tur -eq 'not') {
        $k = $b.kart; $yol = Yuvarlak $k.x $k.y $k.w $k.h 12
        $g.FillPath((New-Object Drawing.SolidBrush((Renk $C.kart))), $yol); $g.DrawPath((New-Object Drawing.Pen((Renk $C.cizgi), 1)), $yol)
        Yazi $g $k.baslik 13 (Renk $C.beyaz) $k.x ($k.y + 4) $k.w 26 'Center' $true
        if ($k.baslik -like 'İKİSİ*') { Ikon $g 'perde' ($k.x + $k.w / 2) ($k.y + 58) 30 (Renk $C.mor); Yazi $g 'Perde 1 + Perde 2' 11 (Renk $C.gri) $k.x ($k.y + 74) $k.w 18 }
      }
    }
    foreach ($b in $SAYFA.perde.bilesen) { if ($b.tur -eq 'b') { Tus $g $b $acik } }
  }
  Ciz $(if ($acik) { 'led_acik' } else { 'led_kapali' }) {
    param($g); Zemin $g; Ust $g "LED'LER"
    foreach ($b in $SAYFA.led.bilesen) { if ($b.cizim.tip -eq 'ledkutu') { LedKutu $g $b $acik } elseif ($b.tur -eq 'b') { Tus $g $b $acik } }
  }
}
Ciz 'gece' {
  param($g)
  $g.Clear((Renk '#000000'))
  $yol = New-Object Drawing.Drawing2D.GraphicsPath; $yol.AddEllipse(40, 20, 400, 260)
  $pb = New-Object Drawing.Drawing2D.PathGradientBrush($yol); $pb.CenterColor = (Renk '#140a2e'); $pb.SurroundColors = @((Renk '#000000'))
  $g.FillPath($pb, $yol)
  Yazi $g 'SONER SMART HOME' 11 (Renk $C.mor 110) 0 268 480 18 'Center' $true
  Yazi $g 'Uyandırmak için dokunun' 10 (Renk $C.gecegri 150) 0 288 480 18
}
