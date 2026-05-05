param(
    [string]$ExcelPath = "C:\Users\Kerden\Desktop\crm-system\data\Catalogue主要目录以此为准.xls",
    [string]$OutputDir = "C:\Users\Kerden\Desktop\crm-system\data\rendered_row_images\Catalogue主要目录以此为准",
    [switch]$Overwrite
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function Get-SafeFileName {
    param([string]$Value)
    $safe = ($Value -replace '[\\/:*?"<>|\r\n]+', '_').Trim()
    if ([string]::IsNullOrWhiteSpace($safe)) { return 'row' }
    return $safe
}

function Test-MeaningfulImage {
    param([string]$Path)

    $bitmap = [System.Drawing.Bitmap]::FromFile($Path)
    try {
        $stepX = [Math]::Max(1, [int]([Math]::Floor($bitmap.Width / 48)))
        $stepY = [Math]::Max(1, [int]([Math]::Floor($bitmap.Height / 48)))
        $sampleCount = 0
        $nonBackground = 0
        $darkPixels = 0

        for ($y = 0; $y -lt $bitmap.Height; $y += $stepY) {
            for ($x = 0; $x -lt $bitmap.Width; $x += $stepX) {
                $pixel = $bitmap.GetPixel($x, $y)
                $sampleCount++
                if ($pixel.A -lt 10) { continue }

                $isNearWhite = ($pixel.R -ge 242 -and $pixel.G -ge 242 -and $pixel.B -ge 242)
                $isGridGray = ([Math]::Abs($pixel.R - $pixel.G) -le 6 -and [Math]::Abs($pixel.G - $pixel.B) -le 6 -and $pixel.R -ge 180)
                $isDark = ($pixel.R + $pixel.G + $pixel.B) -le 540

                if (-not $isNearWhite -and -not $isGridGray) {
                    $nonBackground++
                }
                if ($isDark) {
                    $darkPixels++
                }
            }
        }

        if ($sampleCount -eq 0) { return $false }
        $detailRatio = $nonBackground / $sampleCount
        $darkRatio = $darkPixels / $sampleCount
        return ($detailRatio -ge 0.045 -or $darkRatio -ge 0.025)
    }
    finally {
        $bitmap.Dispose()
    }
}

function Get-RelativePath {
    param(
        [string]$BasePath,
        [string]$TargetPath
    )

    $baseUri = New-Object System.Uri(((Resolve-Path -LiteralPath $BasePath).Path.TrimEnd('\\') + '\\'))
    $targetUri = New-Object System.Uri((Resolve-Path -LiteralPath $TargetPath).Path)
    return $baseUri.MakeRelativeUri($targetUri).ToString().Replace('\\', '/')
}

if (-not (Test-Path -LiteralPath $ExcelPath)) {
    throw "Excel file not found: $ExcelPath"
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$excel = $null
$workbook = $null
$manifest = @()

try {
    $excel = New-Object -ComObject Excel.Application
    $excel.Visible = $false
    $excel.DisplayAlerts = $false
    $excel.ScreenUpdating = $false
    $workbook = $excel.Workbooks.Open($ExcelPath)

    foreach ($worksheet in $workbook.Worksheets) {
        $sheetName = [string]$worksheet.Name
        $sheetOutputDir = Join-Path $OutputDir (Get-SafeFileName $sheetName)
        New-Item -ItemType Directory -Force -Path $sheetOutputDir | Out-Null

        $usedRows = $worksheet.UsedRange.Rows.Count
        for ($row = 5; $row -le $usedRows; $row++) {
            $companyNo = [string]$worksheet.Cells.Item($row, 3).Text
            $productName = [string]$worksheet.Cells.Item($row, 4).Text
            $oemText = [string]$worksheet.Cells.Item($row, 6).Text
            if ([string]::IsNullOrWhiteSpace($companyNo) -or [string]::IsNullOrWhiteSpace($productName) -or [string]::IsNullOrWhiteSpace($oemText)) {
                continue
            }

            $targetPath = Join-Path $sheetOutputDir ("row_{0:D4}_{1}.png" -f $row, (Get-SafeFileName $companyNo))
            if ((-not $Overwrite) -and (Test-Path -LiteralPath $targetPath)) {
                $manifest += [pscustomobject]@{
                    sheetName = $sheetName
                    rowIndex = $row - 1
                    fileName = [System.IO.Path]::GetFileName($targetPath)
                    relativePath = Get-RelativePath $OutputDir $targetPath
                    companyNo = $companyNo
                    productName = $productName
                    oemText = $oemText
                }
                continue
            }

            $range = $worksheet.Range("E$row")
            [void]$range.CopyPicture(1, 2)
            $chartObject = $worksheet.ChartObjects().Add(0, 0, [Math]::Max(48, $range.Width * 3), [Math]::Max(48, $range.Height * 3))
            try {
                $chart = $chartObject.Chart
                $chart.Paste() | Out-Null
                [void]$chart.Export($targetPath, 'PNG')
            }
            finally {
                $chartObject.Delete()
            }

            if (-not (Test-Path -LiteralPath $targetPath)) {
                continue
            }

            if (-not (Test-MeaningfulImage $targetPath)) {
                Remove-Item -LiteralPath $targetPath -Force -ErrorAction SilentlyContinue
                continue
            }

            $manifest += [pscustomobject]@{
                sheetName = $sheetName
                rowIndex = $row - 1
                fileName = [System.IO.Path]::GetFileName($targetPath)
                relativePath = Get-RelativePath $OutputDir $targetPath
                companyNo = $companyNo
                productName = $productName
                oemText = $oemText
            }
        }
    }

    $manifestPath = Join-Path $OutputDir 'manifest.json'
    [pscustomobject]@{
        sourceFile = $ExcelPath
        generatedAt = (Get-Date).ToString('s')
        imageCount = $manifest.Count
        images = $manifest
    } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $manifestPath -Encoding UTF8

    Write-Output "excel=$ExcelPath"
    Write-Output "output_dir=$OutputDir"
    Write-Output "rendered_row_images=$($manifest.Count)"
    Write-Output "manifest=$manifestPath"
}
finally {
    if ($workbook -ne $null) { $workbook.Close($false) | Out-Null }
    if ($excel -ne $null) {
        $excel.Quit()
        [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($workbook)
        [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
    }
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
