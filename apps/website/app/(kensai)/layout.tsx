import { GuestSession } from "@/components/GuestSession";
import { KensaiShell } from "@/components/arcade/KensaiShell";
import { GameHost } from "@/components/GameHost";

export default function KensaiLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <KensaiShell>
      <GuestSession>
        {children}
        <GameHost />
      </GuestSession>
    </KensaiShell>
  );
}
