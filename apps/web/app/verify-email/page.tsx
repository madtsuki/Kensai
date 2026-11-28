"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type VerifyState = { status: "verifying" } | { status: "verified" } | { status: "error"; error: string };

function VerifyEmailResult() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<VerifyState>(token ? { status: "verifying" } : { status: "error", error: "This link is missing its token." });
  // Tokens are single-use: redeem once even if the effect runs twice in dev.
  const redeemed = useRef(false);

  useEffect(() => {
    if (!token || redeemed.current) return;
    redeemed.current = true;
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        if (response.ok) {
          setState({ status: "verified" });
          return;
        }
        const body: unknown = await response.json().catch(() => null);
        const error =
          typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
            ? body.error
            : "Could not verify this email.";
        setState({ status: "error", error });
      })
      .catch(() => setState({ status: "error", error: "Something went wrong. Please try again." }));
  }, [token]);

  return (
    <CardContent className="space-y-4 text-sm">
      {state.status === "verifying" && <p>Verifying your email...</p>}
      {state.status === "verified" && <p>Your email is verified. Your name now shows on the leaderboards.</p>}
      {state.status === "error" && (
        <p className="text-destructive">{state.error} You can send a new link from your profile.</p>
      )}
      <Link href="/kensai/profile" className="underline">
        Go to your profile
      </Link>
    </CardContent>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="grid w-full grow items-center px-4 sm:justify-center">
      <Card className="w-full sm:w-96">
        <CardHeader>
          <CardTitle>Email verification</CardTitle>
        </CardHeader>
        <Suspense fallback={null}>
          <VerifyEmailResult />
        </Suspense>
      </Card>
    </div>
  );
}
