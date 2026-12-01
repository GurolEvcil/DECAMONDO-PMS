@echo off
chcp 65001 >nul
cd /d "C:\DECAMONDO-PMS"

:: Gecici .bak dosyalari varsa temizle
del /s /q src\*.bak >nul 2>&1

:: Degisiklik yoksa bosuna islem yapma
git add .
git diff --cached --quiet
if %errorlevel%==0 (
    echo [%date% %time:~0,5%] Yeni degisiklik yok, yedekleme ve deploy atlandi. >> backup-log.txt
    exit /b 0
)

echo [%date% %time:~0,5%] === OTOMATIK YEDEK VE DEPLOY BASLADI === >> backup-log.txt

:: 1. GitHub Yedekleme
git commit -m "Otomatik gunluk yedek %date% %time:~0,5%" >> backup-log.txt 2>&1
git push >> backup-log.txt 2>&1
echo [%date% %time:~0,5%] GitHub yedeklemesi tamamlandi. >> backup-log.txt

:: 2. Uretim Paketi (Build)
call npm run build >> backup-log.txt 2>&1
if errorlevel 1 (
    echo [%date% %time:~0,5%] HATA: Build basarisiz oldu, Firebase deploy iptal edildi. >> backup-log.txt
    exit /b 1
)

:: 3. Firebase Hosting Deploy
where firebase >nul 2>&1
if %errorlevel%==0 (
    call firebase deploy --only hosting >> backup-log.txt 2>&1
) else (
    call npx firebase-tools deploy --only hosting >> backup-log.txt 2>&1
)

if errorlevel 1 (
    echo [%date% %time:~0,5%] HATA: Firebase deploy sirasinda sorun olustu. >> backup-log.txt
) else (
    echo [%date% %time:~0,5%] Firebase Hosting yayini tamamlandi. >> backup-log.txt
)