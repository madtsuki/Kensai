"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Icons } from "@/components/ui/icons";
import { OAuthButtons } from "@/components/OAuthButtons";
import { authClient, authErrorMessage } from "@/lib/authClient";
import type { OAuthProviderOption } from "@/lib/oauthProviders";

export function SignInForm({ oauthProviders }: { readonly oauthProviders: readonly OAuthProviderOption[] }) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const requested = searchParams.get("callbackUrl") ?? "/kensai";
  // Only same-site paths, so the link can't send players elsewhere after sign-in.
  const callbackUrl = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/kensai";
  const errorParam = searchParams.get("error");

  const errorMessage =
    error ??
    (errorParam ? "Sign in failed. Please try again." : null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    if (!email || !password) {
      setError("Email and password are required");
      return;
    }

    setIsLoading(true);
    try {
      const result = await authClient.signIn.email({ email, password });
      if (result.error) {
        setError(authErrorMessage(result.error, "Invalid email or password"));
        return;
      }
      window.location.href = callbackUrl;
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="grid w-full grow items-center px-4 sm:justify-center">
      <Card className="w-full sm:w-96">
        <CardHeader>
          <CardTitle>Sign in to Kensai</CardTitle>
          <CardDescription>
            Welcome back! Please sign in to continue
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="grid gap-y-4">
            <OAuthButtons providers={oauthProviders} callbackUrl={callbackUrl} />
            {errorMessage && (
              <p className="text-sm text-destructive">{errorMessage}</p>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                disabled={isLoading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                disabled={isLoading}
              />
              <Link href="/forgot-password" className="text-xs text-muted-foreground underline">
                Forgot your password?
              </Link>
            </div>
          </CardContent>
          <CardFooter>
            <div className="grid w-full gap-y-4">
              <Button type="submit" disabled={isLoading}>
                {isLoading ? (
                  <Icons.spinner className="size-4 animate-spin" />
                ) : (
                  "Sign in"
                )}
              </Button>
              <Button variant="link" size="sm" asChild>
                <Link href="/sign-up">Don&apos;t have an account? Sign up</Link>
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
