import { Globe } from "lucide-react";
import { Icons } from "@/components/ui/icons";

/** Where Kensai lives outside the site: the studio's GitHub org, its website and the Discord server. */
export const COMMUNITY_LINKS = [
  { label: "GitHub", href: "https://github.com/madtsuki", Icon: Icons.gitHub },
  { label: "madtsuki.com", href: "https://madtsuki.com", Icon: Globe },
  { label: "Discord", href: "https://discord.gg/H2deENaYxz", Icon: Icons.discord },
] as const;

/** Icon links to the GitHub org, the madtsuki website and the Discord server. */
export function CommunityLinks({ className }: { readonly className?: string }) {
  return (
    <nav aria-label="Community" className={className ?? "flex items-center gap-3"}>
      {COMMUNITY_LINKS.map(({ label, href, Icon }) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          title={label}
          className="text-muted-foreground transition-colors hover:text-neon-cyan"
        >
          <Icon aria-hidden="true" className="size-5" />
        </a>
      ))}
    </nav>
  );
}
