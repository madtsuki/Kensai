import { enabledOAuthProviders } from "@/lib/oauthProviders";
import { ProfileView } from "./ProfileView";

// Reads the configured OAuth providers at request time (the "Link" buttons on the account card).
export const dynamic = "force-dynamic";

export default function ProfilePage() {
  return <ProfileView oauthProviders={enabledOAuthProviders()} />;
}
