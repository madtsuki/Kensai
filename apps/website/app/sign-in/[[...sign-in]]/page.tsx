import { Suspense } from "react";
import { madtsukiEnabled } from "@/lib/madtsukiOAuth";
import { SignInForm } from "./SignInForm";

export const dynamic = "force-dynamic";

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm madtsukiEnabled={madtsukiEnabled()} />
    </Suspense>
  );
}
