import type { NextAuthConfig } from "next-auth";

// Pages under /kensai are open: visitors get a guest session on the client.
// These APIs need a session (account or guest).
const protectedRoutes = [
  /^\/api\/runs(\/.*)?$/,
  /^\/api\/profile(\/.*)?$/,
  /^\/api\/guest\/token$/,
  /^\/api\/settings(\/.*)?$/,
  /^\/api\/account(\/.*)?$/,
  /^\/api\/auth\/resend-verification$/,
];

export default {
  providers: [],
  trustHost: true,
  pages: {
    signIn: "/sign-in",
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const pathname = nextUrl.pathname;
      const isProtected = protectedRoutes.some((pattern) => pattern.test(pathname));
      if (!isProtected || auth?.user) return true;
      // API callers get a JSON 401 instead of a redirect to the sign-in page.
      if (pathname.startsWith("/api/")) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return false;
    },
  },
} satisfies NextAuthConfig;
