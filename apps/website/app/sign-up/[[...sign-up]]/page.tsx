import { redirect } from "next/navigation";

/** Accounts are madtsuki accounts: signing up and signing in are the same page. */
export default function SignUpPage() {
  redirect("/sign-in");
}
