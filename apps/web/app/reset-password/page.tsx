"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormState = { status: "idle" } | { status: "saving" } | { status: "done" } | { status: "error"; error: string };

async function errorMessage(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") return body.error;
  return "Could not reset the password.";
}

function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<FormState>({ status: "idle" });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirm") ?? "")) {
      setState({ status: "error", error: "Passwords don't match." });
      return;
    }
    setState({ status: "saving" });
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      setState(response.ok ? { status: "done" } : { status: "error", error: await errorMessage(response) });
    } catch {
      setState({ status: "error", error: "Something went wrong. Please try again." });
    }
  }

  if (!token) {
    return (
      <CardContent className="space-y-4 text-sm">
        <p>This reset link is missing its token.</p>
        <Link href="/forgot-password" className="underline">
          Request a new link
        </Link>
      </CardContent>
    );
  }
  if (state.status === "done") {
    return (
      <CardContent className="space-y-4 text-sm">
        <p>Your password has been changed.</p>
        <Link href="/sign-in" className="underline">
          Sign in
        </Link>
      </CardContent>
    );
  }
  return (
    <form onSubmit={handleSubmit}>
      <CardContent className="grid gap-y-4">
        {state.status === "error" && (
          <p className="text-sm text-destructive">
            {state.error}{" "}
            <Link href="/forgot-password" className="underline">
              Get a new link
            </Link>
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <Input id="password" name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirm password</Label>
          <Input id="confirm" name="confirm" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
        </div>
      </CardContent>
      <CardFooter>
        <Button type="submit" className="w-full" disabled={state.status === "saving"}>
          Set new password
        </Button>
      </CardFooter>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="grid w-full grow items-center px-4 sm:justify-center">
      <Card className="w-full sm:w-96">
        <CardHeader>
          <CardTitle>Pick a new password</CardTitle>
          <CardDescription>At least 8 characters.</CardDescription>
        </CardHeader>
        <Suspense fallback={null}>
          <ResetPasswordForm />
        </Suspense>
      </Card>
    </div>
  );
}
