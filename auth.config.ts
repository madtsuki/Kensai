import type { NextAuthConfig } from "next-auth";

const protectedRoutes = [
  /^\/kensai(\/.*)?$/,
  /^\/api\/sessions(\/.*)?$/,
  /^\/api\/scores(\/.*)?$/,
  /^\/api\/rounds(\/.*)?$/,
  /^\/api\/settings(\/.*)?$/,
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
