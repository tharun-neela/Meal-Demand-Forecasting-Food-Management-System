import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protect student, mess-admin, and mess-manager portal routes from unauthorized direct URL access
  if (
    pathname.startsWith("/student") ||
    pathname.startsWith("/mess-admin") ||
    pathname.startsWith("/mess-manager")
  ) {
    const token = request.cookies.get("lpu_mess_jwt")?.value;

    if (!token || token === "undefined" || token === "null" || token.trim() === "") {
      const loginUrl = new URL("/", request.url);
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete("lpu_mess_jwt");
      return response;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/student/:path*", "/mess-admin/:path*", "/mess-manager/:path*"],
};
