Add-Type -AssemblyName System.Drawing

$sourcePath = Join-Path $PSScriptRoot '..\public\bg\7.png'
$outputDirectory = Join-Path $PSScriptRoot '..\public\bg\wallpapers'
New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null

$wallpapers = @(
    @{ Slug = 'forest-cabin'; Category = 'Nature'; Red = 0.88; Green = 1.08; Blue = 0.84; Brightness = -0.01; Tint = '#315c42'; TintAlpha = 24; Zoom = 1.00; PanX = 0.46; PanY = 0.50; Variant = 0 },
    @{ Slug = 'moss-and-oak'; Category = 'Nature'; Red = 0.82; Green = 1.03; Blue = 0.78; Brightness = 0.01; Tint = '#8a9b6a'; TintAlpha = 28; Zoom = 1.06; PanX = 0.35; PanY = 0.46; Variant = 1 },
    @{ Slug = 'deep-green'; Category = 'Nature'; Red = 0.72; Green = 0.96; Blue = 0.86; Brightness = -0.05; Tint = '#123f34'; TintAlpha = 35; Zoom = 1.11; PanX = 0.62; PanY = 0.52; Variant = 2 },
    @{ Slug = 'winter-window'; Category = 'Nature'; Red = 0.90; Green = 1.00; Blue = 1.12; Brightness = 0.02; Tint = '#b8d0da'; TintAlpha = 25; Zoom = 1.03; PanX = 0.55; PanY = 0.42; Variant = 3 },
    @{ Slug = 'amber-library'; Category = 'Cozy'; Red = 1.17; Green = 0.91; Blue = 0.68; Brightness = 0.01; Tint = '#d8863e'; TintAlpha = 31; Zoom = 1.02; PanX = 0.42; PanY = 0.50; Variant = 0 },
    @{ Slug = 'quiet-cafe'; Category = 'Cozy'; Red = 1.10; Green = 0.88; Blue = 0.73; Brightness = -0.01; Tint = '#a95f42'; TintAlpha = 25; Zoom = 1.08; PanX = 0.65; PanY = 0.47; Variant = 1 },
    @{ Slug = 'midnight-books'; Category = 'Cozy'; Red = 0.78; Green = 0.78; Blue = 0.96; Brightness = -0.09; Tint = '#242943'; TintAlpha = 42; Zoom = 1.04; PanX = 0.31; PanY = 0.53; Variant = 2 },
    @{ Slug = 'golden-study'; Category = 'Cozy'; Red = 1.23; Green = 1.00; Blue = 0.67; Brightness = 0.03; Tint = '#efaa46'; TintAlpha = 30; Zoom = 1.12; PanX = 0.52; PanY = 0.43; Variant = 3 },
    @{ Slug = 'rainy-window'; Category = 'City'; Red = 0.76; Green = 0.91; Blue = 1.08; Brightness = -0.06; Tint = '#31566d'; TintAlpha = 38; Zoom = 1.00; PanX = 0.50; PanY = 0.50; Variant = 0 },
    @{ Slug = 'blue-hour'; Category = 'City'; Red = 0.70; Green = 0.86; Blue = 1.19; Brightness = -0.04; Tint = '#285985'; TintAlpha = 35; Zoom = 1.07; PanX = 0.38; PanY = 0.45; Variant = 1 },
    @{ Slug = 'city-lights'; Category = 'City'; Red = 1.02; Green = 0.78; Blue = 1.05; Brightness = -0.07; Tint = '#56305f'; TintAlpha = 39; Zoom = 1.10; PanX = 0.68; PanY = 0.51; Variant = 2 },
    @{ Slug = 'northern-night'; Category = 'City'; Red = 0.64; Green = 1.00; Blue = 1.04; Brightness = -0.09; Tint = '#164e56'; TintAlpha = 43; Zoom = 1.04; PanX = 0.57; PanY = 0.48; Variant = 3 },
    @{ Slug = 'moonlit-desk'; Category = 'Space'; Red = 0.72; Green = 0.78; Blue = 1.16; Brightness = -0.10; Tint = '#242957'; TintAlpha = 45; Zoom = 1.01; PanX = 0.46; PanY = 0.49; Variant = 0 },
    @{ Slug = 'rose-dawn'; Category = 'Space'; Red = 1.08; Green = 0.72; Blue = 1.00; Brightness = -0.04; Tint = '#733b68'; TintAlpha = 38; Zoom = 1.06; PanX = 0.61; PanY = 0.44; Variant = 1 },
    @{ Slug = 'sunset-loft'; Category = 'Space'; Red = 1.18; Green = 0.69; Blue = 0.76; Brightness = -0.03; Tint = '#8b3e52'; TintAlpha = 40; Zoom = 1.11; PanX = 0.34; PanY = 0.52; Variant = 2 },
    @{ Slug = 'lavender-dusk'; Category = 'Space'; Red = 0.86; Green = 0.72; Blue = 1.17; Brightness = -0.07; Tint = '#4e427c'; TintAlpha = 42; Zoom = 1.04; PanX = 0.53; PanY = 0.46; Variant = 3 },
    @{ Slug = 'sage-studio'; Category = 'Minimal'; Red = 0.88; Green = 1.00; Blue = 0.90; Brightness = 0.04; Tint = '#8ca08d'; TintAlpha = 27; Zoom = 1.00; PanX = 0.50; PanY = 0.50; Variant = 0 },
    @{ Slug = 'cloudy-morning'; Category = 'Minimal'; Red = 0.96; Green = 1.00; Blue = 1.04; Brightness = 0.08; Tint = '#d4dee2'; TintAlpha = 22; Zoom = 1.05; PanX = 0.40; PanY = 0.43; Variant = 1 },
    @{ Slug = 'terracotta-room'; Category = 'Minimal'; Red = 1.12; Green = 0.84; Blue = 0.72; Brightness = 0.03; Tint = '#b66f57'; TintAlpha = 28; Zoom = 1.09; PanX = 0.63; PanY = 0.49; Variant = 2 },
    @{ Slug = 'soft-peach'; Category = 'Minimal'; Red = 1.10; Green = 0.94; Blue = 0.89; Brightness = 0.08; Tint = '#e5a893'; TintAlpha = 24; Zoom = 1.03; PanX = 0.55; PanY = 0.45; Variant = 3 }
)

function Get-Color([string]$hex, [int]$alpha = 255) {
    $value = $hex.TrimStart('#')
    return [System.Drawing.Color]::FromArgb($alpha, [Convert]::ToInt32($value.Substring(0, 2), 16), [Convert]::ToInt32($value.Substring(2, 2), 16), [Convert]::ToInt32($value.Substring(4, 2), 16))
}

function Add-Atmosphere($graphics, $wallpaper) {
    $tint = [System.Drawing.SolidBrush]::new((Get-Color $wallpaper.Tint $wallpaper.TintAlpha))
    $graphics.FillRectangle($tint, 0, 0, 1600, 1000)
    $tint.Dispose()

    $glowPath = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $glowX = 930 + (($wallpaper.Variant * 137) % 280)
    $glowPath.AddEllipse($glowX, 90, 610, 610)
    $glow = [System.Drawing.Drawing2D.PathGradientBrush]::new($glowPath)
    $glow.CenterColor = Get-Color $wallpaper.Tint 58
    $glow.SurroundColors = @((Get-Color $wallpaper.Tint 0))
    $graphics.FillEllipse($glow, $glowX, 90, 610, 610)
    $glow.Dispose()
    $glowPath.Dispose()

    if ($wallpaper.Category -eq 'City') {
        $rain = [System.Drawing.Pen]::new((Get-Color '#d8e8ef' 37), 2)
        for ($drop = 0; $drop -lt 34; $drop++) {
            $x = 760 + (($drop * 83 + $wallpaper.Variant * 41) % 800)
            $y = 40 + (($drop * 67) % 610)
            $graphics.DrawLine($rain, $x, $y, $x - 9, $y + 29)
        }
        $rain.Dispose()
    }

    if ($wallpaper.Category -eq 'Space') {
        $stars = [System.Drawing.SolidBrush]::new((Get-Color '#ffffff' 88))
        for ($star = 0; $star -lt 28; $star++) {
            $size = 2 + (($star + $wallpaper.Variant) % 3)
            $x = 830 + (($star * 109 + $wallpaper.Variant * 47) % 700)
            $y = 55 + (($star * 61) % 470)
            $graphics.FillEllipse($stars, $x, $y, $size, $size)
        }
        $stars.Dispose()
    }
}

function Add-Vignette($graphics) {
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddEllipse(-260, -230, 2120, 1460)
    $vignette = [System.Drawing.Drawing2D.PathGradientBrush]::new($path)
    $vignette.CenterColor = Get-Color '#000000' 0
    $vignette.SurroundColors = @((Get-Color '#000000' 105))
    $graphics.FillRectangle($vignette, 0, 0, 1600, 1000)
    $vignette.Dispose()
    $path.Dispose()
}

function Save-Jpeg($bitmap, [string]$path) {
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
    $parameters = [System.Drawing.Imaging.EncoderParameters]::new(1)
    $parameters.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]92)
    $bitmap.Save($path, $codec, $parameters)
    $parameters.Dispose()
}

$source = [System.Drawing.Image]::FromFile($sourcePath)

foreach ($wallpaper in $wallpapers) {
    $bitmap = [System.Drawing.Bitmap]::new(1600, 1000)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

    $targetRatio = 1.6
    $sourceRatio = $source.Width / $source.Height
    if ($sourceRatio -gt $targetRatio) {
        $baseHeight = $source.Height
        $baseWidth = [int]($source.Height * $targetRatio)
    } else {
        $baseWidth = $source.Width
        $baseHeight = [int]($source.Width / $targetRatio)
    }

    $cropWidth = [int]($baseWidth / $wallpaper.Zoom)
    $cropHeight = [int]($baseHeight / $wallpaper.Zoom)
    $cropX = [int](($source.Width - $cropWidth) * $wallpaper.PanX)
    $cropY = [int](($source.Height - $cropHeight) * $wallpaper.PanY)

    $matrix = [System.Drawing.Imaging.ColorMatrix]::new()
    $matrix.Matrix00 = [single]$wallpaper.Red
    $matrix.Matrix11 = [single]$wallpaper.Green
    $matrix.Matrix22 = [single]$wallpaper.Blue
    $matrix.Matrix40 = [single]$wallpaper.Brightness
    $matrix.Matrix41 = [single]$wallpaper.Brightness
    $matrix.Matrix42 = [single]$wallpaper.Brightness
    $attributes = [System.Drawing.Imaging.ImageAttributes]::new()
    $attributes.SetColorMatrix($matrix)

    $destination = [System.Drawing.Rectangle]::new(0, 0, 1600, 1000)
    $graphics.DrawImage($source, $destination, $cropX, $cropY, $cropWidth, $cropHeight, [System.Drawing.GraphicsUnit]::Pixel, $attributes)
    $attributes.Dispose()

    Add-Atmosphere $graphics $wallpaper
    Add-Vignette $graphics
    $graphics.Dispose()
    Save-Jpeg $bitmap (Join-Path $outputDirectory ($wallpaper.Slug + '.jpg'))
    $bitmap.Dispose()
}

$source.Dispose()
Write-Host "Generated $($wallpapers.Count) cinematic room wallpapers from the Classic room source."