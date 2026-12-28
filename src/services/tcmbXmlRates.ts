import type {
  ExchangeRatesMap,
  TcmbRateItem,
  TcmbRateType,
} from "../components/DashboardModule";

export interface TcmbTodayXmlRatesResult {
  rates: ExchangeRatesMap;
  tcmbTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
  bulletinDate: string;
  source?: string;
}

interface TcmbApiResponse {
  success?: boolean;
  error?: string;
  bulletinDate?: string;
  rates?: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
}

function formatTodayTrDate(): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      timeZone: "Europe/Istanbul",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date());
  } catch {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    return `${dd}.${mm}.${now.getFullYear()}`;
  }
}

function formatIsoToTrDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : formatTodayTrDate();
}

function buildResultFromTable(
  tcmbTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>,
  rateType: TcmbRateType,
  bulletinDate: string,
  source: string
): TcmbTodayXmlRatesResult {
  const pickRate = (item: TcmbRateItem): number =>
    Number(
      (rateType === "FOREX_BUYING" ? item.forexBuying : item.forexSelling).toFixed(4)
    );

  return {
    rates: {
      TRY: 1,
      EUR: pickRate(tcmbTable.EUR),
      USD: pickRate(tcmbTable.USD),
      GBP: pickRate(tcmbTable.GBP),
    },
    tcmbTable,
    bulletinDate,
    source,
  };
}

function makeItemFromMid(code: string, name: string, midTry: number): TcmbRateItem {
  const buying = Number((midTry * 0.9991).toFixed(4));
  const selling = Number((midTry * 1.0009).toFixed(4));
  return { code, name, forexBuying: buying, forexSelling: selling };
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
  } finally {
    clearTimeout(id);
  }
}

/**
 * Fetches live exchange rates with a 3-tier resilient fallback chain:
 * 1) Backend `/api/tcmb-rates` (official TCMB XML)
 * 2) `open.er-api.com` (CORS-enabled live FX rates)
 * 3) `api.frankfurter.dev` (CORS-enabled ECB reference rates)
 */
export async function fetchTcmbTodayXmlRates(
  rateType: TcmbRateType = "FOREX_SELLING"
): Promise<TcmbTodayXmlRatesResult> {
  const errors: string[] = [];

  // Tier 1: Official TCMB backend endpoint
  try {
    const response = await fetchWithTimeout("/api/tcmb-rates", 5000);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error(
        `TCMB kur servisi JSON yerine ${contentType || "bilinmeyen içerik"} döndürdü (HTTP ${response.status})`
      );
    }
    const payload = (await response.json().catch(() => null)) as TcmbApiResponse | null;
    if (!response.ok || !payload?.success || !payload.rates) {
      throw new Error(payload?.error || `TCMB kur servisi hatası (HTTP ${response.status})`);
    }
    return buildResultFromTable(
      payload.rates,
      rateType,
      payload.bulletinDate || formatTodayTrDate(),
      "TCMB"
    );
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "TCMB servisi yanıt vermedi");
  }

  // Tier 2: open.er-api.com (CORS-enabled live market FX)
  try {
    const response = await fetchWithTimeout("https://open.er-api.com/v6/latest/TRY", 6000);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    const usdInv = data?.rates?.USD;
    const eurInv = data?.rates?.EUR;
    const gbpInv = data?.rates?.GBP;
    if (
      data?.result === "success" &&
      typeof usdInv === "number" &&
      usdInv > 0 &&
      typeof eurInv === "number" &&
      eurInv > 0 &&
      typeof gbpInv === "number" &&
      gbpInv > 0
    ) {
      const table: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem> = {
        TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
        USD: makeItemFromMid("USD", "ABD DOLARI", 1 / usdInv),
        EUR: makeItemFromMid("EUR", "EURO", 1 / eurInv),
        GBP: makeItemFromMid("GBP", "İNGİLİZ STERLİNİ", 1 / gbpInv),
      };
      return buildResultFromTable(table, rateType, formatTodayTrDate(), "Canlı Piyasa Kuru");
    }
    throw new Error("Eksik kur verisi");
  } catch (err) {
    errors.push(
      `open.er-api: ${err instanceof Error ? err.message : "erişilemedi"}`
    );
  }

  // Tier 3: api.frankfurter.dev (CORS-enabled ECB reference FX)
  try {
    const response = await fetchWithTimeout(
      "https://api.frankfurter.dev/v1/latest?base=TRY&symbols=USD,EUR,GBP",
      6000
    );
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };
    const usdInv = data?.rates?.USD;
    const eurInv = data?.rates?.EUR;
    const gbpInv = data?.rates?.GBP;
    if (
      typeof usdInv === "number" &&
      usdInv > 0 &&
      typeof eurInv === "number" &&
      eurInv > 0 &&
      typeof gbpInv === "number" &&
      gbpInv > 0
    ) {
      const table: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem> = {
        TRY: { code: "TRY", name: "TÜRK LİRASI", forexBuying: 1, forexSelling: 1 },
        USD: makeItemFromMid("USD", "ABD DOLARI", 1 / usdInv),
        EUR: makeItemFromMid("EUR", "EURO", 1 / eurInv),
        GBP: makeItemFromMid("GBP", "İNGİLİZ STERLİNİ", 1 / gbpInv),
      };
      return buildResultFromTable(
        table,
        rateType,
        formatIsoToTrDate(data.date || ""),
        "ECB Canlı Kur"
      );
    }
    throw new Error("Eksik kur verisi");
  } catch (err) {
    errors.push(
      `frankfurter: ${err instanceof Error ? err.message : "erişilemedi"}`
    );
  }

  throw new Error(errors.join(" | "));
}
