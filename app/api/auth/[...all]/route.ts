import { handleRoute } from "@/lib/api";
import { getAuth } from "@/lib/auth";

/** Better Auth endpoints (sign-in, sign-up, guests, OAuth callbacks, email links). 503 without a database. */
function forward(request: Request): Promise<Response> {
  return handleRoute(() => getAuth().handler(request));
}

export async function GET(request: Request) {
  return forward(request);
}

export async function POST(request: Request) {
  return forward(request);
}
