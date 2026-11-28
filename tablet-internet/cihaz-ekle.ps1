# Ornek: .\cihaz-ekle.ps1 12:16:0A:C0:47:A1 "Zeynep Betul Telefon" Android   (arg yoksa listeler)
Add-Type -AssemblyName System.Security
$env:MK = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes("$PSScriptRoot\sifre.dat"), $null, 'CurrentUser'))
try { node "$PSScriptRoot\cihaz-ekle.mjs" @args } finally { $env:MK = $null }
