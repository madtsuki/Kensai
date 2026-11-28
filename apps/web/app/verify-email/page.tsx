"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { emailLinkError } from "@/lib/authLinks";

/** Landing page after Better Auth handles the email link (GET /api/auth/verify-email). */
function VerifyEmailResult() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");
  const verified = searchParams.get("verified") === "1";

  return (
    <CardContent className="space-y-4 text-sm">
      {error !== null && <p className="text-destructive">{emailLinkError(error)} You can send a new link from your profile.</p>}
      {error === null && verified && <p>Your email is verified. Your name now shows on the leaderboards.</p>}
      {error === null && !verified && <p>Open the link in the email we sent you to verify your address.</p>}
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
