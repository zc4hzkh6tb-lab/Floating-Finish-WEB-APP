import { NextResponse, type NextRequest } from "next/server";
import { BACKOFFICE_ROLES, PATH_HEADER, SESSION_COOKIE, verifySession } from "@/lib/session";

// Schützt Backoffice und Werbungstool (Admin, Planung) und Team-App (alle angemeldeten Nutzer).
export async function middleware(req: NextRequest) {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const path = req.nextUrl.pathname;
  if (!session) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (!path.startsWith("/app") && !BACKOFFICE_ROLES.includes(session.role)) {
    return NextResponse.redirect(new URL("/app", req.url));
  }
  // Adresse an den Server weitergeben: requireUser() prüft damit in der Team-App den Hinweis zur Mitarbeit.
  const headers = new Headers(req.headers);
  headers.set(PATH_HEADER, path + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/backoffice/:path*", "/werbetool/:path*", "/app/:path*"] };
