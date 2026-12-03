"use client";

import { useEffect, useRef } from "react";

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "compact" | "flexible";
  appearance?: "always" | "execute" | "interaction-only";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    __lpuTurnstileLoader?: Promise<TurnstileApi>;
  }
}

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Turnstile runs only in browser"));
  }
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (window.__lpuTurnstileLoader) {
    return window.__lpuTurnstileLoader;
  }

  window.__lpuTurnstileLoader = new Promise<TurnstileApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]'
    );
    const waitForReady = () => {
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        setTimeout(() => {
          if (window.turnstile) resolve(window.turnstile);
          else reject(new Error("Cloudflare Turnstile script failed to initialize"));
        }, 100);
      }
    };

    if (existing) {
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        existing.addEventListener("load", waitForReady, { once: true });
        existing.addEventListener(
          "error",
          () => reject(new Error("Failed to load Cloudflare Turnstile")),
          { once: true }
        );
      }
      return;
    }

    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = waitForReady;
    script.onerror = () =>
      reject(new Error("Failed to load Cloudflare Turnstile script"));
    document.head.appendChild(script);
  });

  return window.__lpuTurnstileLoader;
}

interface TurnstileWidgetProps {
  siteKey: string;
  onTokenChange: (token: string | null) => void;
  onErrorChange?: (errorMsg: string | null) => void;
  resetCounter?: number;
}

export default function TurnstileWidget({
  siteKey,
  onTokenChange,
  onErrorChange,
  resetCounter = 0,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const tokenCbRef = useRef(onTokenChange);
  const errorCbRef = useRef(onErrorChange);

  useEffect(() => {
    tokenCbRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    errorCbRef.current = onErrorChange;
  }, [onErrorChange]);

  useEffect(() => {
    if (!siteKey) return;
    let active = true;

    loadTurnstileScript()
      .then((api) => {
        if (!active || !containerRef.current) return;
        if (widgetIdRef.current) {
          try {
            api.remove(widgetIdRef.current);
          } catch {
            // ignore cleanup errors
          }
          widgetIdRef.current = null;
        }

        widgetIdRef.current = api.render(containerRef.current, {
          sitekey: siteKey,
          theme: "light",
          size: "flexible",
          appearance: "always",
          callback: (token: string) => {
            if (!active) return;
            errorCbRef.current?.(null);
            tokenCbRef.current(token);
          },
          "expired-callback": () => {
            if (!active) return;
            tokenCbRef.current(null);
          },
          "error-callback": () => {
            if (!active) return;
            tokenCbRef.current(null);
            errorCbRef.current?.(
              "Cloudflare Turnstile could not verify this domain/network."
            );
          },
        });
      })
      .catch((err) => {
        if (!active) return;
        tokenCbRef.current(null);
        errorCbRef.current?.(
          err instanceof Error ? err.message : "Failed to load security check."
        );
      });

    return () => {
      active = false;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore unmount cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetCounter > 0 && widgetIdRef.current && window.turnstile) {
      try {
        tokenCbRef.current(null);
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore reset errors
      }
    }
  }, [resetCounter]);

  if (!siteKey) return null;

  return (
    <div
      style={{
        minHeight: "66px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        marginTop: "0.25rem",
      }}
      aria-label="Cloudflare security verification"
    >
      <div ref={containerRef} style={{ width: "100%" }} />
    </div>
  );
}
