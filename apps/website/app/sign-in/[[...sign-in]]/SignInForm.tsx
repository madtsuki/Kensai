"use client";

import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MadtsukiSignInButton } from "@/components/MadtsukiSignInButton";
import { oauthErrorMessage, safeCallbackPath } from "@/lib/authLinks";

/** Sign in (and sign up) with a madtsuki account; a guest's progress moves to the account. */
export function SignInForm({ madtsukiEnabled }: { readonly madtsukiEnabled: boolean }) {
  const searchParams = useSearchParams();
  // Only same-site paths, so the link can't send players elsewhere after sign-in.
  const callbackUrl = safeCallbackPath(searchParams.get("callbackUrl"));
  const errorParam = searchParams.get("error");

  return (
    <div className="grid w-full grow items-center px-4 sm:justify-center">
      <Card className="w-full sm:w-96">
        <CardHeader>
          <CardTitle>Sign in to Kensai</CardTitle>
          <CardDescription>Use your madtsuki account. New to madtsuki? You can create one on the next page.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-y-4">
          {errorParam && <p className="text-sm text-destructive">{oauthErrorMessage(errorParam)}</p>}
          <MadtsukiSignInButton callbackUrl={callbackUrl} enabled={madtsukiEnabled} />
        </CardContent>
      </Card>
    </div>
  );
}
