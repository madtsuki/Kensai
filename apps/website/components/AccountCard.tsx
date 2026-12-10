"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, ApiService, type Profile } from "@kensai/game/services/ApiService";
import { authClient, authErrorMessage } from "@/lib/authClient";
import { oauthErrorMessage, VERIFY_EMAIL_CALLBACK } from "@/lib/authLinks";
import type { OAuthProviderOption } from "@/lib/oauthProviders";

const DELETE_CONFIRMATION = "DELETE";

/** Where a link-provider redirect comes back to (Better Auth appends `?error=<code>` on failure). */
const PROFILE_PATH = "/profile";

interface AccountCardProps {
  readonly profile: Profile;
  /** Sign-in methods the server has configured, for the "Link" buttons. */
  readonly oauthProviders: readonly OAuthProviderOption[];
  readonly onRenamed: (displayName: string) => void;
}

/** Email verification, display name, linked sign-in methods, other devices, data export and account deletion. */
export function AccountCard({ profile, oauthProviders, onRenamed }: AccountCardProps) {
  const linkError = useSearchParams().get("error");
  const [notice, setNotice] = useState<string | null>(linkError ? oauthErrorMessage(linkError) : null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const resend = async () => {
    setNotice(null);
    if (profile.email === null) return;
    const result = await authClient.sendVerificationEmail({ email: profile.email, callbackURL: VERIFY_EMAIL_CALLBACK });
    setNotice(result.error ? authErrorMessage(result.error, "Could not send the email.") : "Verification email sent. Check your inbox.");
  };

  const unlinkedProviders = oauthProviders.filter((provider) => !profile.linkedProviders.includes(provider.id));

  // Same-email accounts only: Better Auth links when the provider says the email is verified and it matches.
  const linkProvider = async (provider: OAuthProviderOption) => {
    setNotice(null);
    const result = await authClient.linkSocial({ provider: provider.id, callbackURL: PROFILE_PATH, errorCallbackURL: PROFILE_PATH });
    if (result.error) setNotice(authErrorMessage(result.error, `Could not start linking ${provider.name}.`));
  };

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
          {profile.isGuest ? "Guest progress is tied to this browser's session. Create an account to keep it." : profile.email ?? "Signed in"}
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

        {!profile.isGuest && unlinkedProviders.length > 0 && (
          <div className="space-y-2">
            <p className="font-medium">Sign-in methods</p>
            <p className="text-muted-foreground">Link another way to sign in. Its email must be verified and match this account&apos;s.</p>
            <div className="flex flex-wrap gap-2">
              {unlinkedProviders.map((provider) => (
                <Button key={provider.id} variant="outline" size="sm" onClick={() => void linkProvider(provider)}>
                  Link {provider.name}
                </Button>
              ))}
            </div>
          </div>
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
