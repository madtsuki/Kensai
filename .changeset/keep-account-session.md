---
"@kensai/website": patch
"@kensai/kensai": patch
---

Signed-in players no longer come back as a guest. A failed session check (slow server, dropped connection) used to sign the browser in as a new guest, replacing the account's session; now it is retried, the server refuses a guest sign-in on top of an account, and portal builds keep their saved session. Guests see "Sign in to your account" in the user menu instead of a Sign out that only made a new guest.
