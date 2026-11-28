import { Suspense } from "react";
import { enabledOAuthProviders } from "@/lib/oauthProviders";
import { SignInForm } from "./SignInForm";

export const dynamic = "force-dynamic";

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm oauthProviders={enabledOAuthProviders()} />
    </Suspense>
  );
}
