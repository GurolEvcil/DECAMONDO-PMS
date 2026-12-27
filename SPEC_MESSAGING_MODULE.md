# DECAMONDO-PMS — Resepsiyon & Teknik Servis Mesajlaşma Modülü Spesifikasyonu

## 1. Proje ve Entegrasyon Hedefi
- **Ana Uygulama:** DECAMONDO-PMS (Firebase Proje ID: `stayflow-pms-9add4`)
- **Faz 1 (Aktif):** Mevcut Web PMS (Resepsiyon arayüzü + Mobil/Saha `TECHNICIAN` görünümü) içine tam entegrasyon.
- **Faz 2 (Planlanan):** Aynı Firestore veri modeli üzerinden ayrı Android APK (Flutter / React Native) istemcisi ve Blaze planı sonrası Cloud Functions + Cloud Storage geçişi.
- **Çift Yönlü Senkronizasyon:**
  - Resepsiyon arıza bildirdiğinde ilgili oda otomatik olarak **Arızalı (`OUT_OF_ORDER` / Out of Service)** statüsüne geçer.
  - Teknisyen **"Arıza Giderildi (Housekeeping'e Aktar)"** butonuna bastığında ticket `Çözüldü` (`RESOLVED`) olur ve oda doğrudan müsait yapılmak yerine **Housekeeping temizlik kontrol kuyruğuna** (`AVAILABLE` + `hkStatus: "KIRLI"`) aktarılır.

## 2. Sistem Mimarisi ve UI Tasarımı
- **Kanal Yapısı:** Oda bazlı thread modeli (ör. `Oda 304 • Dolu`, `Ticket #TK-1042`).
- **Resepsiyon Arıza Bildirim Ekranı:**
  - `PMS Oda Rack Senkronize` durum göstergesi
  - Oda / doluluk etiketi (`Dolu`, `Boş`, `Due Out` vb.)
  - Tek dokunuşlu kategori chipleri: `Klima/HVAC`, `Elektrik`, `Tesisat`, `Kilit` (ve `Diğer`)
  - Aciliyet / SLA seçici: `Acil (15 dk SLA)`, `Yüksek (45 dk SLA)`, `Normal (2 saat SLA)`, `Düşük (24 saat SLA)`
  - Kısa açıklama, sıkıştırılmış fotoğraf önizleme/ekleme (Spark uyumlu base64 data URL; Blaze sonrası Storage URL)
  - Açılışta odayı otomatik `OUT_OF_ORDER` yapma seçeneği (varsayılan açık)
- **Teknisyen Arıza Sohbet Ekranı:**
  - Sabit üst bilgi + canlı SLA geri sayım rozeti
  - `PMS Durumu: Arızalı (Out of Service)` bilgi çubuğu
  - WhatsApp sadeliğinde, Firestore offline persistence destekli mesaj akışı
  - Onarım sonrası kanıt fotoğrafı (sıkıştırılmış base64 / Blaze sonrası Storage)
  - Okundu bilgisi (`readBy`)
  - Tek dokunuşla **"Arıza Giderildi (Housekeeping'e Aktar)"** butonu

## 3. Veri Modeli (Cloud Firestore)
- **`tickets/{ticketId}`**
  - `ticketCode`: string (ör. `TK-1042`)
  - `roomNumber`: string
  - `occupancyLabel`: string (`Dolu`, `Boş`, `Çıkış Bekliyor`, vb.)
  - `category`: `"HVAC" | "ELECTRICAL" | "PLUMBING" | "LOCK" | "OTHER"`
  - `priority`: `"URGENT" | "HIGH" | "NORMAL" | "LOW"`
  - `slaMinutes`: number
  - `slaDeadlineAt`: string (ISO timestamp)
  - `status`: `"OPEN" | "IN_PROGRESS" | "RESOLVED"`
  - `title` / `description`: string
  - `assignedTechnician`: string | null
  - `pmsRoomRefId`: string
  - `pmsRoomStatus`: string
  - `createdByRole`: `"RECEPTION" | "MANAGER" | "HOUSEKEEPING" | "TECHNICIAN"`
  - `createdByName`: string
  - `createdAt` / `updatedAt` / `resolvedAt`: ISO string / serverTimestamp
  - `lastMessageText` / `lastMessageAt`: string
- **`tickets/{ticketId}/messages/{messageId}`**
  - `senderRole`: `"RECEPTION" | "TECHNICIAN" | "HOUSEKEEPING" | "MANAGER" | "SYSTEM"`
  - `senderName`: string
  - `text`: string
  - `imageDataUrl`: string | null (Spark planı için sıkıştırılmış JPEG; Blaze sonrası Storage URL)
  - `audioNoteLabel`: string | null (Blaze Storage hazır olduğunda ses URL'i ile genişletilecek)
  - `createdAt`: ISO string / serverTimestamp
  - `readBy`: string[] (roller veya kullanıcı adları)

## 4. Firebase Plan ve Kota Notları (Spark -> Blaze)
- **Spark Planı:** Firestore okuma/yazma (50K/20K günlük) ve offline persistence aktif çalışır.
- **Blaze Planı Gereksinimleri:** Cloud Functions (otomatik FCM push, SLA webhook/tetikleyicileri) ve Cloud Storage (büyük fotoğraf/sesli not dosyaları) için faturalandırma hesabı bağlanarak Blaze'e yükseltme yapılmalıdır.
