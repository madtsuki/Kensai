"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearGuestToken } from "@/components/GuestSession";
import { ApiError, ApiService, type Profile } from "@kensai/game/services/ApiService";

const DELETE_CONFIRMATION = "DELETE";

interface AccountCardProps {
  readonly profile: Profile;
  readonly onRenamed: (displayName: string) => void;
}

/** Email verification, display name, data export and account deletion. */
export function AccountCard({ profile, onRenamed }: AccountCardProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const resend = async () => {
    setNotice(null);
    try {
      const result = await ApiService.resendVerification();
      setNotice(result?.alreadyVerified ? "Your email is already verified." : "Verification email sent. Check your inbox.");
    } catch (error) {
      setNotice(error instanceof ApiError && error.status === 429 ? "Too many emails. Try again in an hour." : "Could not send the email.");
    }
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
        clearGuestToken();
        await signOut({ callbackUrl: "/kensai" });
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
          {profile.isGuest ? "Guest data lives on our server under this browser's guest id." : profile.email ?? "Signed in"}
          {profile.linkedProviders.length > 0 && ` · linked: ${profile.linkedProviders.join(", ")}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 text-sm">
        {notice && <p>{notice}</p>}

        {!profile.isGuest && profile.email !== null && !profile.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
            <span>Verify your email to show your name on the leaderboards.</span>
            <Button size="sm" variant="outline" onClick={() => void resend()}>
              Resend email
            </Button>
          </div>
        )}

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
            Permanently deletes your account, runs, scores, souls, unlocks and settings. This cannot be undone. Type{" "}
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
