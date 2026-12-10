"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { authClient, signOutAndLeave } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { LogIn, LogOut, Shield, User } from "lucide-react";
import { useIsAdmin } from "@/components/useIsAdmin";

export function UserMenu() {
  const { data: session } = authClient.useSession();
  const isAdmin = useIsAdmin();
  const pathname = usePathname();

  if (!session?.user) {
    return null;
  }

  const isGuest = session.user.isAnonymous === true;
  // Guests only have a placeholder email.
  const email = isGuest ? null : session.user.email;
  const displayName = session.user.name || email || "User";
  const initials = displayName
    .split(" ")
    .map((s) => s[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <Avatar className="size-8">
            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="flex flex-col">
            <span className="font-medium">{displayName}</span>
            {email && <span className="text-xs text-muted-foreground font-normal">{email}</span>}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile" className="flex items-center gap-2">
            <User className="size-4" />
            Profile
          </Link>
        </DropdownMenuItem>
        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link href="/admin" className="flex items-center gap-2">
              <Shield className="size-4" />
              Admin
            </Link>
          </DropdownMenuItem>
        )}
        {isGuest ? (
          // A guest has nothing to sign out of (the game-shell pages would make a new guest at once):
          // signing in with madtsuki (which keeps the guest's progress) is the way out.
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={`/sign-in?callbackUrl=${encodeURIComponent(pathname)}`} className="flex items-center gap-2">
                <LogIn className="size-4" />
                Sign in with madtsuki (keep progress)
              </Link>
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => void signOutAndLeave("/")}
              className="flex items-center gap-2"
            >
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
