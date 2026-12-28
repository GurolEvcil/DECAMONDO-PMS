import { useEffect, useState } from "react";

function detectMobileDeviceOrViewport(breakpointPx: number): boolean {
  if (typeof window === "undefined") return false;
  const narrowViewport =
    typeof window.matchMedia === "function" &&
    window.matchMedia(`(max-width: ${breakpointPx}px)`).matches;
  if (narrowViewport) return true;
  // Chrome "Masaüstü sitesi" açık kalsa bile fiziksel dokunmatik telefonu algıla
  const isTouch = (navigator.maxTouchPoints || 0) > 0;
  const minScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
  const isMobileUa = /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent || "");
  return isTouch && (minScreen <= 540 || isMobileUa);
}

export function useIsMobileViewport(breakpointPx = 767): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    detectMobileDeviceOrViewport(breakpointPx)
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setIsMobile(detectMobileDeviceOrViewport(breakpointPx));
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [breakpointPx]);

  return isMobile;
}
