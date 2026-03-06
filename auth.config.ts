import type { NextAuthConfig } from "next-auth";

const protectedRoutes = [
  /^\/kensai(\/.*)?$/,
  /^\/api\/sessions(\/.*)?$/,
  /^\/api\/scores(\/.*)?$/,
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
      if (isProtected) {
        return !!auth?.user;
      }
      return true;
    },
  },
} satisfies NextAuthConfig;
