@echo off
chcp 65001 >nul
cd /d "C:\DECAMONDO-PMS"

:: Gecici .bak dosyalari varsa temizle
del /s /q src\*.bak >nul 2>&1

:: Degisiklik yoksa bosuna islem yapma
git add .
git diff --cached --quiet
if %errorlevel%==0 (
    echo [%date% %time:~0,5%] Yeni degisiklik yok, yedekleme atlandi. >> backup-log.txt
    exit /b 0
)

git commit -m "Otomatik gunluk yedek %date% %time:~0,5%"
git push >> backup-log.txt 2>&1
echo [%date% %time:~0,5%] GitHub yedeklemesi tamamlandi. >> backup-log.txt