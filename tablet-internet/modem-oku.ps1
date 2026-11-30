Add-Type -AssemblyName System.Security
$env:MK = [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes("$PSScriptRoot\sifre.dat"), $null, 'CurrentUser'))
try { node "$PSScriptRoot\modem-oku.mjs" @args } finally { $env:MK = $null }
