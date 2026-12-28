import { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  MapPin,
  RefreshCw,
  Sun,
  Moon,
  Wind,
} from "lucide-react";

interface WeatherDailyItem {
  date: string;
  label: string;
  code: number;
  max: number;
  min: number;
}

interface IstanbulWeatherData {
  fetchedAt: number;
  temperature: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  weatherCode: number;
  isDay: boolean;
  daily: WeatherDailyItem[];
}

const CACHE_KEY = "decamondo_istanbul_weather_v1";
const CACHE_TTL_MS = 15 * 60 * 1000;
const API_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=41.0082&longitude=28.9784&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Europe%2FIstanbul&forecast_days=4";

function getWeatherMeta(code: number, isDay: boolean) {
  if (code === 0) {
    return {
      label: isDay ? "Açık & Güneşli" : "Açık",
      icon: isDay ? Sun : Moon,
      color: isDay ? "text-amber-300" : "text-sky-200",
    };
  }
  if (code === 1 || code === 2) {
    return { label: "Parçalı Bulutlu", icon: CloudSun, color: "text-amber-200" };
  }
  if (code === 3) {
    return { label: "Çok Bulutlu", icon: Cloud, color: "text-slate-300" };
  }
  if (code === 45 || code === 48) {
    return { label: "Sisli", icon: CloudFog, color: "text-slate-300" };
  }
  if (code >= 51 && code <= 57) {
    return { label: "Çisenti", icon: CloudDrizzle, color: "text-cyan-300" };
  }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: "Yağmurlu", icon: CloudRain, color: "text-sky-300" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: "Karlı", icon: CloudSnow, color: "text-cyan-100" };
  }
  if (code >= 95) {
    return { label: "Fırtına / Gök Gürültülü", icon: CloudLightning, color: "text-amber-300" };
  }
  return { label: "Bulutlu", icon: Cloud, color: "text-slate-300" };
}

function formatDayShort(iso: string, idx: number): string {
  if (idx === 0) return "Bugün";
  if (idx === 1) return "Yarın";
  try {
    const d = new Date(`${iso}T12:00:00`);
    return new Intl.DateTimeFormat("tr-TR", { weekday: "short" }).format(d);
  } catch {
    return iso.slice(5);
  }
}

function loadCachedWeather(): IstanbulWeatherData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as IstanbulWeatherData;
    if (
      parsed &&
      typeof parsed.fetchedAt === "number" &&
      Date.now() - parsed.fetchedAt < CACHE_TTL_MS
    ) {
      return parsed;
    }
  } catch {
    // ignore cache errors
  }
  return null;
}

export default function IstanbulWeatherWidget() {
  const [data, setData] = useState<IstanbulWeatherData | null>(() => loadCachedWeather());
  const [loading, setLoading] = useState<boolean>(!loadCachedWeather());
  const [error, setError] = useState<string | null>(null);

  const fetchWeather = useCallback(async (force = false) => {
    if (!force) {
      const cached = loadCachedWeather();
      if (cached) {
        setData(cached);
        setLoading(false);
        return;
      }
    }
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(API_URL, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        current?: {
          temperature_2m: number;
          relative_humidity_2m: number;
          apparent_temperature: number;
          weather_code: number;
          wind_speed_10m: number;
          is_day: number;
        };
        daily?: {
          time: string[];
          weather_code: number[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
        };
      };
      if (!json.current || !json.daily) {
        throw new Error("Eksik hava durumu verisi");
      }
      const next: IstanbulWeatherData = {
        fetchedAt: Date.now(),
        temperature: Math.round(json.current.temperature_2m),
        feelsLike: Math.round(json.current.apparent_temperature),
        humidity: Math.round(json.current.relative_humidity_2m),
        windSpeed: Math.round(json.current.wind_speed_10m),
        weatherCode: json.current.weather_code,
        isDay: json.current.is_day === 1,
        daily: json.daily.time.slice(0, 4).map((t, i) => ({
          date: t,
          label: formatDayShort(t, i),
          code: json.daily!.weather_code[i] ?? 0,
          max: Math.round(json.daily!.temperature_2m_max[i] ?? 0),
          min: Math.round(json.daily!.temperature_2m_min[i] ?? 0),
        })),
      };
      setData(next);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
    } catch (err) {
      setError(
        err instanceof Error ? `Bağlantı hatası: ${err.message}` : "Hava durumu alınamadı"
      );
    } finally {
      clearTimeout(tid);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWeather(false);
  }, [fetchWeather]);

  const meta = data ? getWeatherMeta(data.weatherCode, data.isDay) : null;
  const MainIcon = meta?.icon || Cloud;

  return (
    <div className="bg-gradient-to-br from-[#0b1324] via-[#101c34] to-[#0a1120] text-slate-100 border border-cyan-400/25 rounded-xl p-4 shadow-lg flex flex-col gap-3 h-full">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-cyan-400/15">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-extrabold tracking-wider uppercase text-cyan-200 truncate">
              İstanbul Hava Durumu
            </h3>
            <p className="text-[10px] text-slate-400 truncate">
              Karaköy / Bosphorus · Canlı Telemetri
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void fetchWeather(true)}
          disabled={loading}
          title="Hava durumunu yenile"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/25 text-[11px] font-bold text-cyan-200 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          <span>Yenile</span>
        </button>
      </div>

      {error && !data ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 gap-2">
          <Cloud className="w-8 h-8 text-slate-500" />
          <p className="text-xs text-rose-300 font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => void fetchWeather(true)}
            className="px-3 py-1 rounded-md bg-cyan-500/20 border border-cyan-400/30 text-[11px] font-bold text-cyan-200 cursor-pointer"
          >
            Tekrar Dene
          </button>
        </div>
      ) : !data ? (
        <div className="flex-1 flex items-center justify-center py-8 text-xs text-cyan-200/70 gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>İstanbul hava durumu yükleniyor...</span>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-4 px-1">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-white/5 border border-cyan-400/20 flex items-center justify-center">
                <MainIcon className={`w-8 h-8 ${meta?.color}`} />
              </div>
              <div>
                <div className="text-4xl font-black font-mono tabular-nums tracking-tight text-white">
                  {data.temperature}°
                  <span className="text-lg font-bold text-cyan-300">C</span>
                </div>
                <div className="text-xs font-bold text-cyan-200/90 mt-0.5">
                  {meta?.label}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 text-[11px] font-mono tabular-nums bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 min-w-[140px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400 font-sans">Hissedilen</span>
                <span className="font-bold text-slate-100">{data.feelsLike}°C</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1 text-slate-400 font-sans">
                  <Droplets className="w-3 h-3 text-cyan-400" />
                  Nem
                </span>
                <span className="font-bold text-cyan-200">%{data.humidity}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1 text-slate-400 font-sans">
                  <Wind className="w-3 h-3 text-sky-400" />
                  Rüzgar
                </span>
                <span className="font-bold text-sky-200">{data.windSpeed} km/s</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-cyan-400/15 mt-auto">
            {data.daily.map((d) => {
              const dm = getWeatherMeta(d.code, true);
              const DayIcon = dm.icon;
              return (
                <div
                  key={d.date}
                  className="rounded-lg bg-white/[0.04] border border-white/10 px-2 py-2 flex flex-col items-center gap-1 text-center"
                >
                  <span className="text-[10px] font-bold text-slate-300 uppercase">
                    {d.label}
                  </span>
                  <DayIcon className={`w-4 h-4 ${dm.color}`} />
                  <div className="text-[11px] font-mono tabular-nums">
                    <span className="font-extrabold text-white">{d.max}°</span>
                    <span className="text-slate-400 ml-1">{d.min}°</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
