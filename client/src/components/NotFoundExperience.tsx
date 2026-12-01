"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Flame,
  Home,
  LayoutDashboard,
  SearchX,
  Sparkles,
} from "lucide-react";
import { Dithered404 } from "@/components/ui/dithered-404";

const subscribeNoop = () => () => {};

function useRequestedPath(): string | null {
  const pathname = usePathname();
  const browserPath = useSyncExternalStore(
    subscribeNoop,
    () => (typeof window !== "undefined" ? window.location.pathname : null),
    () => null
  );

  const candidate =
    browserPath ?? (pathname && pathname !== "/_not-found" ? pathname : null);
  return candidate && candidate !== "/_not-found" ? candidate : null;
}

function resolvePortalHome(pathname: string | null): {
  href: string;
  label: string;
} | null {
  if (!pathname) return null;
  if (pathname.startsWith("/mess-admin")) {
    return { href: "/mess-admin/dashboard", label: "Mess Admin Dashboard" };
  }
  if (pathname.startsWith("/mess-manager")) {
    return { href: "/mess-manager/dashboard", label: "Mess Manager Dashboard" };
  }
  if (pathname.startsWith("/student")) {
    return { href: "/student/dashboard", label: "Student Dashboard" };
  }
  return null;
}

export default function NotFoundExperience() {
  const requestedPath = useRequestedPath();
  const router = useRouter();
  const [ditherMode, setDitherMode] = useState(true);

  const portalHome = resolvePortalHome(requestedPath);

  return (
    <main
      className={`flex w-full items-center justify-center bg-[#f8fafc] px-4 py-8 ${
        portalHome ? "min-h-[calc(100vh-84px)]" : "min-h-screen"
      }`}
    >
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Interactive Dithered 404 Canvas Stage */}
        <div className="relative h-[270px] w-full overflow-hidden border-b border-slate-200 bg-white sm:h-[330px]">
          <Dithered404
            className="absolute inset-0"
            pixelSize={4}
            brush={30}
            dither={ditherMode}
            interactive={true}
            theme="light"
          />

          {/* Top-left Status Badge */}
          <div className="pointer-events-none absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-xs font-semibold text-slate-700 backdrop-blur-sm">
            <SearchX className="h-3.5 w-3.5 text-[#f36f21]" />
            <span>Error 404</span>
          </div>

          {/* Top-right Effect Style Switcher */}
          <button
            type="button"
            onClick={() => setDitherMode((prev) => !prev)}
            className="absolute right-4 top-4 z-10 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-xs font-semibold text-slate-700 backdrop-blur-sm transition hover:border-slate-300 hover:bg-slate-50"
            title="Switch between Bayer Dither and Soft Fire rendering"
          >
            {ditherMode ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-[#f36f21]" />
                <span>Dithered Fire</span>
              </>
            ) : (
              <>
                <Flame className="h-3.5 w-3.5 text-[#f36f21]" />
                <span>Soft Fire</span>
              </>
            )}
          </button>

          {/* Bottom Interaction Hint */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-slate-200/80 bg-white/85 px-3 py-1 text-[11px] font-medium text-slate-500 backdrop-blur-sm">
            Move your cursor over 404 to ignite &amp; reform
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col items-center gap-5 px-6 py-6 text-center sm:px-10">
          {requestedPath && (
            <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-lg border border-orange-200 bg-orange-50/70 px-3.5 py-2 text-xs text-slate-700">
              <span className="font-semibold text-slate-600">Requested path:</span>
              <code className="break-all rounded bg-white px-2 py-0.5 font-mono text-xs font-semibold text-[#c2410c] ring-1 ring-orange-200">
                {requestedPath}
              </code>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Go Back</span>
            </button>

            {portalHome ? (
              <>
                <Link
                  href={portalHome.href}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#f36f21] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#d95811]"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  <span>{portalHome.label}</span>
                </Link>

                <Link
                  href="/"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <Home className="h-4 w-4" />
                  <span>Sign In / Home</span>
                </Link>
              </>
            ) : (
              <Link
                href="/"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#f36f21] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#d95811]"
              >
                <Home className="h-4 w-4" />
                <span>Return Home</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
