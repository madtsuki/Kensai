"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, ApiService, type Profile } from "@kensai/game/services/ApiService";
import { MadtsukiSignInButton } from "@/components/MadtsukiSignInButton";
import { authClient, authErrorMessage } from "@/lib/authClient";
import { oauthErrorMessage } from "@/lib/authLinks";

const DELETE_CONFIRMATION = "DELETE";

interface AccountCardProps {
  readonly profile: Profile;
  /** Whether madtsuki sign-in is configured (the guest's sign-in button). */
  readonly madtsukiEnabled: boolean;
  readonly onRenamed: (displayName: string) => void;
}

/** Sign-in (guests), display name, other devices, data export and account deletion. Accounts are madtsuki accounts. */
export function AccountCard({ profile, madtsukiEnabled, onRenamed }: AccountCardProps) {
  const signInError = useSearchParams().get("error");
  const [notice, setNotice] = useState<string | null>(signInError ? oauthErrorMessage(signInError) : null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const signOutOtherDevices = async () => {
    setNotice(null);
    const result = await authClient.revokeOtherSessions();
    setNotice(result.error ? authErrorMessage(result.error, "Could not sign out other devices.") : "Signed out on every other device.");
  };

  const rename = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNameError(null);
    const displayName = String(new FormData(event.currentTarget).get("displayName") ?? "");
    try {
      const saved = await ApiService.renameAccount(displayName);
      if (saved !== null) onRenamed(saved);
    } catch (error) {
      setNameError(error instanceof ApiError && error.message ? error.message : "Could not change the name.");
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      if (await ApiService.deleteAccount()) {
        // The sessions are gone with the account; this clears the cookies.
        await authClient.signOut();
        window.location.href = "/game";
      }
    } catch {
      setNotice("Could not delete the account. Please try again.");
      setDeleting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account</CardTitle>
        <CardDescription>
          {profile.isGuest
            ? "Guest progress is tied to this browser's session. Sign in with madtsuki to keep it."
            : `Signed in with madtsuki${profile.email === null ? "" : ` · ${profile.email}`}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 text-sm">
        {notice && <p>{notice}</p>}

        {profile.isGuest && <MadtsukiSignInButton callbackUrl="/profile" enabled={madtsukiEnabled} />}

        {!profile.isGuest && (
          <form onSubmit={(event) => void rename(event)} className="space-y-2">
            <Label htmlFor="displayName">Display name</Label>
            <div className="flex gap-2">
              <Input id="displayName" name="displayName" defaultValue={profile.displayName} minLength={3} maxLength={20} required />
              <Button type="submit" variant="outline">
                Save
              </Button>
            </div>
            {nameError && <p className="text-destructive">{nameError}</p>}
          </form>
        )}

        {!profile.isGuest && (
          <div className="space-y-2">
            <p className="font-medium">Devices</p>
            <Button variant="outline" size="sm" onClick={() => void signOutOtherDevices()}>
              Sign out other devices
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <p className="font-medium">Your data</p>
          <Button variant="outline" size="sm" asChild>
            <a href="/api/account/export" download>
              Download my data (JSON)
            </a>
          </Button>
        </div>

        <div className="space-y-2 rounded-md border border-destructive/50 p-3">
          <p className="font-medium text-destructive">Delete account</p>
          <p className="text-muted-foreground">
            Permanently deletes your Kensai account, runs, scores, souls, unlocks and settings (your madtsuki account stays). This cannot be undone. Type{" "}
            {DELETE_CONFIRMATION} to confirm.
          </p>
          <div className="flex gap-2">
            <Input
              aria-label="Type DELETE to confirm"
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              placeholder={DELETE_CONFIRMATION}
            />
            <Button
              variant="destructive"
              disabled={confirmText !== DELETE_CONFIRMATION || deleting}
              onClick={() => void deleteAccount()}
            >
              Delete
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
