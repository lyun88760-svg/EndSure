Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$iconDir = Join-Path $root "public\icons"
New-Item -ItemType Directory -Force -Path $iconDir | Out-Null

$baseSize = 1024
$basePath = Join-Path $iconDir "icon-1024.png"

$bmp = New-Object System.Drawing.Bitmap($baseSize, $baseSize)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

$rect = New-Object System.Drawing.Rectangle(0, 0, $baseSize, $baseSize)
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  $rect,
  [System.Drawing.Color]::FromArgb(255, 255, 108, 53),
  [System.Drawing.Color]::FromArgb(255, 15, 157, 140),
  135.0
)
$g.FillRectangle($bg, $rect)
$bg.Dispose()

$ringPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(120, 255, 255, 255), 28)
$g.DrawEllipse($ringPen, 110, 110, 804, 804)
$ringPen.Dispose()

$cardRect = New-Object System.Drawing.RectangleF(180, 220, 664, 604)
$cardPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$radius = 86.0
$x = $cardRect.X
$y = $cardRect.Y
$w = $cardRect.Width
$h = $cardRect.Height
$cardPath.AddArc($x, $y, $radius, $radius, 180, 90)
$cardPath.AddArc($x + $w - $radius, $y, $radius, $radius, 270, 90)
$cardPath.AddArc($x + $w - $radius, $y + $h - $radius, $radius, $radius, 0, 90)
$cardPath.AddArc($x, $y + $h - $radius, $radius, $radius, 90, 90)
$cardPath.CloseFigure()

$cardBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(225, 255, 255, 255))
$g.FillPath($cardBrush, $cardPath)
$cardBrush.Dispose()
$cardPath.Dispose()

$font = New-Object System.Drawing.Font("Segoe UI", 140, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 22, 32, 39))
$fmt = New-Object System.Drawing.StringFormat
$fmt.Alignment = [System.Drawing.StringAlignment]::Center
$fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
$g.DrawString("NO", $font, $textBrush, [System.Drawing.RectangleF]::new(180, 275, 664, 190), $fmt)
$g.DrawString("PANIC", $font, $textBrush, [System.Drawing.RectangleF]::new(180, 430, 664, 250), $fmt)

$smallFont = New-Object System.Drawing.Font("Segoe UI", 52, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$smallBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 15, 157, 140))
$g.DrawString("ENDSURE", $smallFont, $smallBrush, [System.Drawing.RectangleF]::new(180, 235, 664, 90), $fmt)

$font.Dispose()
$textBrush.Dispose()
$smallFont.Dispose()
$smallBrush.Dispose()
$fmt.Dispose()

$bmp.Save($basePath, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()

function Save-ResizedPng {
  param(
    [string]$Source,
    [string]$Target,
    [int]$Size
  )
  $src = [System.Drawing.Image]::FromFile($Source)
  $dst = New-Object System.Drawing.Bitmap($Size, $Size)
  $g2 = [System.Drawing.Graphics]::FromImage($dst)
  $g2.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g2.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g2.DrawImage($src, 0, 0, $Size, $Size)
  $dst.Save($Target, [System.Drawing.Imaging.ImageFormat]::Png)
  $g2.Dispose()
  $dst.Dispose()
  $src.Dispose()
}

Save-ResizedPng -Source $basePath -Target (Join-Path $iconDir "icon-512.png") -Size 512
Save-ResizedPng -Source $basePath -Target (Join-Path $iconDir "icon-192.png") -Size 192

Write-Output "icons_generated=$iconDir"
