import { Suspense } from "react";
import type { Metadata } from "next";
import NotFoundExperience from "@/components/NotFoundExperience";

export const metadata: Metadata = {
  title: "404 - Page Not Found | LPU Mess",
  description:
    "Could not find the requested page or resource on the LPU Mess portal.",
};

export default function NotFound() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f8fafc] p-6">
          <div className="text-center">
            <h1 className="text-3xl font-bold text-slate-900">404 - Not Found</h1>
            <p className="mt-2 text-sm text-slate-600">
              Could not find the requested page or resource.
            </p>
          </div>
        </main>
      }
    >
      <NotFoundExperience />
    </Suspense>
  );
}
