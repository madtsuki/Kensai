"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { authClient } from "@/lib/authClient";

const statusSchema = z.object({ admin: z.boolean() });

/** One request per signed-in user, shared by every menu that asks. */
const adminChecks = new Map<string, Promise<boolean>>();

function checkAdmin(userId: string): Promise<boolean> {
  const cached = adminChecks.get(userId);
  if (cached !== undefined) return cached;
  const check = fetch("/api/admin/status", { credentials: "same-origin" })
    .then((response) => (response.ok ? response.json() : null))
    .then((body: unknown) => {
      const parsed = statusSchema.safeParse(body);
      return parsed.success && parsed.data.admin;
    })
    .catch(() => {
      adminChecks.delete(userId);
      return false;
    });
  adminChecks.set(userId, check);
  return check;
}

/**
 * Whether the signed-in user is an admin (users.is_admin, verified), asked from
 * /api/admin/status once per user. Guests and signed-out visitors never are.
 */
export function useIsAdmin(): boolean {
  const { data: session } = authClient.useSession();
  const userId = session !== null && session.user.isAnonymous !== true ? session.user.id : null;
  const [adminUserId, setAdminUserId] = useState<string | null>(null);

  useEffect(() => {
    if (userId === null) return;
    let cancelled = false;
    void checkAdmin(userId).then((admin) => {
      if (!cancelled && admin) setAdminUserId(userId);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return userId !== null && adminUserId === userId;
}
