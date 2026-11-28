"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormState = { status: "idle" } | { status: "sending" } | { status: "sent" } | { status: "error"; error: string };

export default function ForgotPasswordPage() {
  const [state, setState] = useState<FormState>({ status: "idle" });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email) return;
    setState({ status: "sending" });
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (response.status === 429) {
        setState({ status: "error", error: "Too many requests. Try again later." });
        return;
      }
      setState(response.ok ? { status: "sent" } : { status: "error", error: "Enter a valid email address." });
    } catch {
      setState({ status: "error", error: "Something went wrong. Please try again." });
    }
  }

  return (
    <div className="grid w-full grow items-center px-4 sm:justify-center">
      <Card className="w-full sm:w-96">
        <CardHeader>
          <CardTitle>Forgot your password?</CardTitle>
          <CardDescription>We&apos;ll email you a link to pick a new one.</CardDescription>
        </CardHeader>
        {state.status === "sent" ? (
          <CardContent className="space-y-4 text-sm">
            <p>If an account uses that email, a reset link is on its way. It expires in 1 hour.</p>
            <Link href="/sign-in" className="underline">
              Back to sign in
            </Link>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit}>
            <CardContent className="grid gap-y-4">
              {state.status === "error" && <p className="text-sm text-destructive">{state.error}</p>}
              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <Input id="email" name="email" type="email" required autoComplete="email" disabled={state.status === "sending"} />
              </div>
            </CardContent>
            <CardFooter>
              <div className="grid w-full gap-y-4">
                <Button type="submit" disabled={state.status === "sending"}>
                  Send reset link
                </Button>
                <Button variant="link" size="sm" asChild>
                  <Link href="/sign-in">Back to sign in</Link>
                </Button>
              </div>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
