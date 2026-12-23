# Windows PowerShell 5.1-compatible, no admin or installed Python required.
# Serves only this app directory on IPv4 loopback. No external connections.
$ErrorActionPreference = 'Stop'
$Root = [IO.Path]::GetFullPath($PSScriptRoot)
$Port = 8765
$Address = "http://127.0.0.1:$Port/"
$Mime = @{
 '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'
 '.css'='text/css; charset=utf-8'; '.wasm'='application/wasm'; '.task'='application/octet-stream'
 '.json'='application/json'; '.md'='text/plain; charset=utf-8'; '.txt'='text/plain; charset=utf-8'
}
$Listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$Port)
try { $Listener.Start(64) } catch {
 Write-Host "Port $Port is occupied. If RepCam is already running, use $Address. Otherwise close the application using that port and try again." -ForegroundColor Yellow
 exit 1
}
function Send-Reply($Stream, [int]$Code, [string]$Reason, [string]$Type, [byte[]]$Body, [bool]$HeadOnly) {
 $Header = "HTTP/1.1 $Code $Reason`r`nContent-Type: $Type`r`nContent-Length: $($Body.LongLength)`r`nConnection: close`r`nX-Content-Type-Options: nosniff`r`nCache-Control: no-cache`r`n`r`n"
 $Bytes = [Text.Encoding]::ASCII.GetBytes($Header)
 $Stream.Write($Bytes,0,$Bytes.Length)
 if(-not $HeadOnly -and $Body.Length -gt 0) { $Stream.Write($Body,0,$Body.Length) }
 $Stream.Flush()
}
try {
 Write-Host "RepCam Pro is running: $Address" -ForegroundColor Green
 Write-Host "Keep this window open while training. Close it after saving a workout."
 try { Start-Process $Address } catch { Write-Host "Open $Address manually in Chrome or Edge." }
 while($true) {
  $Client = $Listener.AcceptTcpClient()
  try {
   $Client.ReceiveTimeout = 5000; $Client.SendTimeout = 30000
   $Stream = $Client.GetStream()
   $Reader = [IO.StreamReader]::new($Stream,[Text.Encoding]::ASCII,$false,1024,$true)
   $Line = $Reader.ReadLine()
   if([string]::IsNullOrWhiteSpace($Line)) { continue }
   $Parts = $Line.Split(' ')
   if($Parts.Length -lt 3) { continue }
   $HeaderCount = 0
   do { $H = $Reader.ReadLine(); $HeaderCount++ } while($H -and $HeaderCount -lt 100)
   $HeadOnly = $Parts[0] -eq 'HEAD'
   if($Parts[0] -notin @('GET','HEAD')) { Send-Reply $Stream 405 'Method Not Allowed' 'text/plain' ([byte[]]@()) $HeadOnly; continue }
   $Path = [Uri]::UnescapeDataString(($Parts[1] -split '\?',2)[0])
   if($Path -eq '/') { $Path = '/index.html' }
   if(-not $Path.StartsWith('/') -or $Path.Contains('..') -or $Path.Contains('\') -or $Path.Contains(':')) { Send-Reply $Stream 403 'Forbidden' 'text/plain' ([byte[]]@()) $HeadOnly; continue }
   $File = [IO.Path]::GetFullPath([IO.Path]::Combine($Root,$Path.TrimStart([char]'/').Replace([char]'/',[IO.Path]::DirectorySeparatorChar)))
   if(-not $File.StartsWith($Root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or -not [IO.File]::Exists($File)) { Send-Reply $Stream 404 'Not Found' 'text/plain' ([byte[]]@()) $HeadOnly; continue }
   $Ext = [IO.Path]::GetExtension($File).ToLowerInvariant()
   $Type = $Mime[$Ext]; if(-not $Type) { $Type = 'application/octet-stream' }
   $Body = [IO.File]::ReadAllBytes($File)
   Send-Reply $Stream 200 'OK' $Type $Body $HeadOnly
  } catch { Write-Verbose $_ } finally { $Client.Close() }
 }
} finally { $Listener.Stop() }
