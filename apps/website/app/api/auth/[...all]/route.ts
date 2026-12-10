import { handleRoute } from "@/lib/api";
import { getAuth } from "@/lib/auth";

/** Better Auth endpoints (madtsuki sign-in and callback, guests, sessions). 503 without a database. */
function forward(request: Request): Promise<Response> {
  return handleRoute(() => getAuth().handler(request));
}

export async function GET(request: Request) {
  return forward(request);
}

export async function POST(request: Request) {
  return forward(request);
}
