import { enabledOAuthProviders } from "@/lib/oauthProviders";
import { SignUpForm } from "./SignUpForm";

export const dynamic = "force-dynamic";

export default function SignUpPage() {
  return <SignUpForm oauthProviders={enabledOAuthProviders()} />;
}
