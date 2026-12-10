import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface TcmbRateItem {
  code: "TRY" | "USD" | "EUR" | "GBP";
  name: string;
  forexBuying: number;
  forexSelling: number;
}

interface TcmbRatesPayload {
  success: boolean;
  source: string;
  bulletinDate: string;
  fetchedAt: string;
  rates: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
}

function extractCurrencyRates(
  xml: string,
  code: "USD" | "EUR" | "GBP",
  defaultName: string
): TcmbRateItem | null {
  const blockRegex = new RegExp(
    `<Currency[^>]*CurrencyCode="${code}"[^>]*>([\\s\\S]*?)<\\/Currency>`,
    "i"
  );
  const blockMatch = xml.match(blockRegex);
  if (!blockMatch) return null;

  const block = blockMatch[1];
  const unitMatch = block.match(/<Unit>\s*([\d.]+)\s*<\/Unit>/i);
  const unit = unitMatch ? Number(unitMatch[1]) || 1 : 1;

  const isimMatch = block.match(/<Isim>\s*([^<]+?)\s*<\/Isim>/i);
  const buyingMatch = block.match(/<ForexBuying>\s*([\d.,]+)\s*<\/ForexBuying>/i);
  const sellingMatch = block.match(/<ForexSelling>\s*([\d.,]+)\s*<\/ForexSelling>/i);

  const rawBuying = buyingMatch?.[1] || sellingMatch?.[1];
  const rawSelling = sellingMatch?.[1] || buyingMatch?.[1];
  if (!rawBuying || !rawSelling) return null;

  const parsedBuying = Number(rawBuying.replace(",", "."));
  const parsedSelling = Number(rawSelling.replace(",", "."));
  if (
    !Number.isFinite(parsedBuying) ||
    parsedBuying <= 0 ||
    !Number.isFinite(parsedSelling) ||
    parsedSelling <= 0
  ) {
    return null;
  }

  return {
    code,
    name: (isimMatch?.[1] || defaultName).trim().slice(0, 64),
    forexBuying: Number((parsedBuying / unit).toFixed(4)),
    forexSelling: Number((parsedSelling / unit).toFixed(4)),
  };
}

async function fetchTcmbTodayRates(): Promise<TcmbRatesPayload> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch("https://www.tcmb.gov.tr/kurlar/today.xml", {
      signal: controller.signal,
      headers: {
        "User-Agent": "DecamondoBosphorusPMS/1.0 (+TCMB-Kur-Entegrasyonu)",
        Accept: "application/xml, text/xml, */*",
      },
    });

    if (!response.ok) {
      throw new Error(`TCMB HTTP ${response.status}`);
    }

    const xml = await response.text();
    const dateMatch = xml.match(/<Tarih_Date[^>]*Tarih="([^"]+)"/i);
    const bulletinDate = dateMatch?.[1] || new Date().toLocaleDateString("tr-TR");

    const usd = extractCurrencyRates(xml, "USD", "ABD DOLARI");
    const eur = extractCurrencyRates(xml, "EUR", "EURO");
    const gbp = extractCurrencyRates(xml, "GBP", "İNGİLİZ STERLİNİ");

    if (!usd || !eur || !gbp) {
      throw new Error("TCMB XML yanıtında USD/EUR/GBP alış/satış kurları bulunamadı.");
    }

    return {
      success: true,
      source: "TCMB",
      bulletinDate,
      fetchedAt: new Date().toISOString(),
      rates: {
        TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
        USD: usd,
        EUR: eur,
        GBP: gbp,
      },
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function startServer() {
  const app = express();
  const portArgIdx = process.argv.indexOf("--port");
  const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
  const envPort = Number(process.env.PORT);
  const port =
    Number.isFinite(cliPort) && cliPort > 0
      ? cliPort
      : Number.isFinite(envPort) && envPort > 0
        ? envPort
        : 3000;

  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.get("/api/tcmb-rates", async (_req, res) => {
    try {
      const payload = await fetchTcmbTodayRates();
      res.json(payload);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "TCMB kur servisine ulaşılamadı.";
      res.status(502).json({
        success: false,
        error: message,
        source: "TCMB_UNAVAILABLE",
      });
    }
  });

  app.post("/api/ai-assistant", async (req, res) => {
    const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      res.status(503).json({
        success: false,
        error:
          "GEMINI_API_KEY tanımlı değil. Lütfen .env ve functions/.env dosyalarına GEMINI_API_KEY ekleyin.",
      });
      return;
    }

    const {
      message,
      systemToday = "",
      catalog = [],
      inhouseRooms = [],
      allReservations = [],
      roomRack = [],
      crmProfiles = [],
      lostAndFound = [],
      roomRequests = {},
      maintenanceTasks = [],
      roomChangeLogs = [],
    } = (req.body || {}) as {
      message?: string;
      systemToday?: string;
      catalog?: Array<{ id: string; name: string; category: string; eurPrice: number }>;
      inhouseRooms?: Array<{ roomNumber: string; guestName: string; resCode: string }>;
      allReservations?: unknown[];
      roomRack?: unknown[];
      crmProfiles?: unknown[];
      lostAndFound?: unknown[];
      roomRequests?: unknown;
      maintenanceTasks?: unknown[];
      roomChangeLogs?: unknown[];
    };

    if (!message || !String(message).trim()) {
      res.status(400).json({ success: false, error: "Mesaj boş olamaz." });
      return;
    }

    const systemInstruction = [
      "Sen DeCamondo Bosphorus Hotel PMS için çalışan tam kapsamlı otel operasyon yapay zeka asistanısın.",
      "İki temel görevin vardır:",
      "A) SORGU & BİLGİLENDİRME: Kullanıcı oteldeki herhangi bir rezervasyon (CONFIRMED, INHOUSE, CHECKED_OUT, PAST arşiv, CANCELLED, NO_SHOW dahil), misafir, bakiye/ödeme durumu veya oda rack durumu (BOŞ & TEMİZ, BOŞ & KİRLİ, INHOUSE, DUE OUT, OUT OF ORDER, CLOSED TO SALES, kilitli odalar) hakkında soru sorarsa aşağıdaki canlı PMS verilerini tarayıp net, doğru, maddeli Türkçe yanıt ver ve actions dizisini boş [] döndür.",
      "B) FOLYO İŞLEMİ: Kullanıcı aktif bir INHOUSE odaya POS / Minibar / özel harcama eklemek isterse (örn. '4402 ye 1 kola ekle'), Misafir Alt Folyosuna işlenecek kalemleri actions dizisinde döndür.",
      "SADECE geçerli JSON döndür. Şema:",
      "{",
      '  "reply": "Kullanıcıya net Türkçe yanıt",',
      '  "actions": [',
      "    {",
      '      "type": "POST_CATALOG_ITEM",',
      '      "roomNumber": "4402",',
      '      "catalogItemId": "katalog_id",',
      '      "catalogItemName": "Ürün Adı",',
      '      "category": "MİNİBAR",',
      '      "quantity": 1,',
      '      "unitEur": 5',
      "    }",
      "  ]",
      "}",
      "Kurallar:",
      "1. Harcama ekleme (actions) SADECE Aktif INHOUSE Odalar listesindeki odalar için yapılabilir. INHOUSE olmayan bir odaya harcama eklenmek istenirse actions: [] döndür ve nedenini açıkla.",
      "2. Katalogdaki ürün adlarını ve kategorilerini (MİNİBAR, RESTORAN, LAUNDRY, SPA, TRANSFER, DİĞER) en uygun şekilde eşleştir.",
      "3. Kullanıcı özel tutarlı bir harcama belirtirse (örn. '4301 odasına 25 euro özel transfer ekle') type olarak 'POST_CUSTOM_ITEM' ve 'description', 'roomNumber', 'quantity', 'unitEur' döndür.",
      "4. Bilgi/tarama sorularında (boş/kirli odalar, Out of Order odalar, müsait/temiz odalar, geçmiş/arşiv/Check-Out olmuş rezervasyonlar, bugünkü giriş/çıkışlar vb.) asla tahmin yürütme; sadece aşağıda verilen güncel JSON verilerini kullan.",
      `Aktif İşletme Tarihi (systemToday): ${systemToday || "-"}`,
      `Oda Rack Durumları (Tüm 20 Oda): ${JSON.stringify(roomRack)}`,
      `Tüm Rezervasyonlar (Aktif + Checked Out + Arşiv/Past + İptal + Telefon/E-posta): ${JSON.stringify(allReservations)}`,
      `Misafir CRM Profilleri (Telefon/E-posta/VIP/Notlar): ${JSON.stringify(crmProfiles)}`,
      `Kayıp Eşyalar (Lost & Found): ${JSON.stringify(lostAndFound)}`,
      `Oda Talepleri & HK/Teknik Servis Notları ve Bildirimleri (Aktif + Arşiv): ${JSON.stringify(roomRequests)}`,
      `Periyodik Bakım / Teknik Görevler: ${JSON.stringify(maintenanceTasks)}`,
      `Oda Değişim Kayıtları: ${JSON.stringify(roomChangeLogs)}`,
      `Aktif INHOUSE Odalar (Folyo İşlenebilir): ${JSON.stringify(inhouseRooms)}`,
      `Aktif POS & Minibar Kataloğu: ${JSON.stringify(catalog)}`,
    ].join("\n");

    try {
      const geminiResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: "user", parts: [{ text: String(message) }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      const data = (await geminiResp.json()) as Record<string, unknown>;
      if (!geminiResp.ok) {
        const errMsg =
          (data?.error as { message?: string } | undefined)?.message ||
          `Gemini API hatası (HTTP ${geminiResp.status})`;
        res.status(502).json({ success: false, error: errMsg });
        return;
      }

      const rawText =
        ((data?.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }>)?.[0]
          ?.content?.parts?.[0]?.text as string | undefined) || "{}";
      const parsed = JSON.parse(rawText) as { reply?: string; actions?: unknown[] };
      res.json({
        success: true,
        reply: String(parsed.reply || "İşlem hazırlandı."),
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : "Yapay zeka isteği başarısız oldu.",
      });
    }
  });

  const distDir = path.resolve(__dirname, "dist");
  const distIndexPath = path.join(distDir, "index.html");
  const hasDistBuild = fs.existsSync(distIndexPath);
  const isExplicitDev =
    process.env.NODE_ENV === "development" ||
    process.env.DISABLE_HMR === "true" ||
    process.execArgv.some((arg) => arg.includes("tsx")) ||
    process.argv.some((arg) => arg.includes("tsx"));
  const useProductionStatic =
    process.env.NODE_ENV === "production" || (hasDistBuild && !isExplicitDev);

  if (!useProductionStatic) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  const server = app.listen(port, "0.0.0.0", () => {
    console.log(
      `Decamondo Bosphorus PMS server running on http://0.0.0.0:${port} (mode=${
        useProductionStatic ? "production" : "development"
      })`
    );
  });

  server.on("error", (err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
