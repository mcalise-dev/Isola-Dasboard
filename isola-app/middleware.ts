import { NextResponse, type NextRequest } from "next/server";

// PREVIEW ONLY (made-up data): no sign-in, and nothing server-side can run. Never merge to main.
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (process.env.VERCEL_ENV === "production") return new NextResponse("Preview only", { status: 404 });
  if (path.startsWith("/api") || path.startsWith("/cal/") || (request.method !== "GET" && request.method !== "HEAD")) return new NextResponse("Off in the sample preview", { status: 403 });
  if (path.startsWith("/login")) return NextResponse.redirect(new URL("/home", request.url));
  const as = request.nextUrl.searchParams.get("as"); const res = NextResponse.next({ request });
  if (as) { request.cookies.set("sample-as", as); const r = NextResponse.next({ request }); r.cookies.set("sample-as", as); return r; }
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|json|js)$).*)"] };
