@echo off
cd /d "%~dp0"
echo SONER SMART HOME arayuzu: http://127.0.0.1:8788
start "" http://127.0.0.1:8788
node sunucu.mjs
