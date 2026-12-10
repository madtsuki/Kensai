import { madtsukiEnabled } from "@/lib/madtsukiOAuth";
import { ProfileView } from "./ProfileView";

// Reads at request time whether madtsuki sign-in is configured (the guest's sign-in button).
export const dynamic = "force-dynamic";

export default function ProfilePage() {
  return <ProfileView madtsukiEnabled={madtsukiEnabled()} />;
}
