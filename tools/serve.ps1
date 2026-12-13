param([string]$File = '', [string]$Root = '', [string]$VrmDir = '', [int]$Port = 8765)
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Output "Serving on http://localhost:$Port/"
while ($l.IsListening) {
  $ctx = $l.GetContext()
  $path = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
  $res = $ctx.Response
  try {
    if (-not $Root -and ($path -eq '/' -or $path -eq '/index.html')) {
      $bytes = [System.IO.File]::ReadAllBytes($File); $res.ContentType = 'text/html; charset=utf-8'
    } elseif ($Root -and ($path -eq '/' -or $path -match '^/[A-Za-z0-9_-]+\.html$')) {
      $n = if ($path -eq '/') { 'index.html' } else { $path.TrimStart('/') }
      $bytes = [System.IO.File]::ReadAllBytes((Join-Path $Root $n)); $res.ContentType = 'text/html; charset=utf-8'
    } elseif ($Root -and $path -match '^/sdk/[A-Za-z0-9_-]+\.(js|md)$') {
      $bytes = [System.IO.File]::ReadAllBytes((Join-Path $Root $path.TrimStart('/')))
      $res.ContentType = if ($path -like '*.js') { 'text/javascript; charset=utf-8' } else { 'text/markdown; charset=utf-8' }
    } elseif ($Root -and $path -match '^/[A-Za-z0-9_-]+\.js$') {
      $bytes = [System.IO.File]::ReadAllBytes((Join-Path $Root $path.TrimStart('/'))); $res.ContentType = 'text/javascript; charset=utf-8'
    } elseif ($Root -and $path -match '^/img/[A-Za-z0-9_-]+\.(png|jpg|svg)$') {
      $bytes = [System.IO.File]::ReadAllBytes((Join-Path $Root $path.TrimStart('/')))
      $res.ContentType = switch ($Matches[1]) { 'png' { 'image/png' } 'jpg' { 'image/jpeg' } default { 'image/svg+xml' } }
    } elseif ($Root -and $path -match '^/fontes/[A-Za-z0-9_-]+\.(css|ttf)$') {
      $bytes = [System.IO.File]::ReadAllBytes((Join-Path $Root $path.TrimStart('/'))); $res.ContentType = if ($path -like '*.css') { 'text/css; charset=utf-8' } else { 'font/ttf' }
    } elseif ($VrmDir -and $path -eq '/vrm/lista.json') {
      $names = @(Get-ChildItem $VrmDir -Filter *.vrm | ForEach-Object { '"' + $_.Name + '"' })
      $bytes = [System.Text.Encoding]::UTF8.GetBytes('[' + ($names -join ',') + ']'); $res.ContentType = 'application/json'
    } elseif ($VrmDir -and $path -like '/vrm/*.vrm') {
      $name = [System.IO.Path]::GetFileName($path)
      $bytes = [System.IO.File]::ReadAllBytes((Join-Path $VrmDir $name)); $res.ContentType = 'application/octet-stream'
    } else { $res.StatusCode = 404; $bytes = [byte[]]@() }
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  } catch { $res.StatusCode = 500 }
  $res.Close()
}
