@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==========================================
echo   DECAMONDO PMS - GITHUB ve FIREBASE DEPLOY
echo ==========================================
echo.

:: 1. Commit mesaji al (Bos birakilirsa otomatik tarihli mesaj kullanilir)
set /p MSG="Commit mesaji yazin (bos birakip Enter'a basabilirsiniz): "
if "%MSG%"=="" set MSG=PMS guncellemesi %date% %time:~0,5%

:: 2. Gecici .bak dosyalari varsa temizle
del /s /q src\*.bak >nul 2>&1

echo.
echo [1/3] GitHub'a yedekleniyor...
git add .
git commit -m "%MSG%"
git push
if errorlevel 1 (
    echo.
    echo UYARI: Git push sirasinda hata olustu veya gonderilecek yeni degisiklik yok.
)

echo.
echo [2/3] Uretim paketi (npm run build) olusturuluyor...
call npm run build
if errorlevel 1 (
    echo.
    echo HATA: Build basarisiz oldu! Firebase yayini iptal edildi.
    pause
    exit /b 1
)

echo.
echo [3/3] Firebase Hosting'e yayinlaniyor...
where firebase >nul 2>&1
if %errorlevel%==0 (
    call firebase deploy --only hosting
) else (
    call npx firebase-tools deploy --only hosting
)

echo.
echo ==========================================
echo   ISLEM TAMAMLANDI!
echo ==========================================
pause