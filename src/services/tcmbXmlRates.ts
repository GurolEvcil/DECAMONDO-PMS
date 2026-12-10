import type {
  ExchangeRatesMap,
  TcmbRateItem,
  TcmbRateType,
} from "../components/DashboardModule";

export interface TcmbTodayXmlRatesResult {
  rates: ExchangeRatesMap;
  tcmbTable: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
  bulletinDate: string;
}

interface TcmbApiResponse {
  success?: boolean;
  error?: string;
  bulletinDate?: string;
  rates?: Record<"TRY" | "USD" | "EUR" | "GBP", TcmbRateItem>;
}

/**
 * Fetches today's TCMB exchange rates via the backend `/api/tcmb-rates` endpoint
 * and computes the active `ExchangeRatesMap` for the requested rate type.
 */
export async function fetchTcmbTodayXmlRates(
  rateType: TcmbRateType = "FOREX_SELLING"
): Promise<TcmbTodayXmlRatesResult> {
  const response = await fetch("/api/tcmb-rates", {
    headers: { Accept: "application/json" },
  });

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(`TCMB kur servisi JSON yerine ${contentType || "bilinmeyen içerik"} döndürdü (HTTP ${response.status})`);
  }

  const payload = (await response.json().catch(() => null)) as TcmbApiResponse | null;
  if (!response.ok || !payload?.success || !payload.rates) {
    throw new Error(payload?.error || `TCMB kur servisi hatası (HTTP ${response.status})`);
  }

  const tcmbTable = payload.rates;
  const pickRate = (item: TcmbRateItem): number =>
    Number((rateType === "FOREX_BUYING" ? item.forexBuying : item.forexSelling).toFixed(4));

  return {
    rates: {
      TRY: 1,
      EUR: pickRate(tcmbTable.EUR),
      USD: pickRate(tcmbTable.USD),
      GBP: pickRate(tcmbTable.GBP),
    },
    tcmbTable,
    bulletinDate: payload.bulletinDate || "",
  };
}
