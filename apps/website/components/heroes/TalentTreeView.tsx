"use client";

import { useState } from "react";
import {
  describeTalent,
  findTalentNode,
  formatTalentRanks,
  getTalentTree,
  OFF_PATH_MAX_TIER,
  pathAbility,
  TALENT_POINT_CAP,
  TALENT_TIERS,
  talentKindLabel,
  TIER_GATES,
  type TalentNode,
  type TalentPath,
} from "@kensai/game/content/talents";
import { ABILITIES } from "@kensai/game/content/abilities";
import { cn } from "@/lib/utils";

const SLOT = 52;
const COLUMN_GAP = 32;
const ROW_GAP = 26;
const CHOICE_GAP = 8;
const GRID_WIDTH = 2 * SLOT + COLUMN_GAP;
const GRID_HEIGHT = TALENT_TIERS.length * SLOT + (TALENT_TIERS.length - 1) * ROW_GAP;
const TIER_NUMERALS = ["I", "II", "III", "IV", "V"] as const;

interface Selection {
  readonly nodeId: string;
  readonly choiceId?: string;
}

function iconUrl(icon: string): string {
  return `/assets/${encodeURI(icon)}`;
}

function slotLeft(node: TalentNode): number {
  return node.column * (SLOT + COLUMN_GAP);
}

function slotTop(node: TalentNode): number {
  return (node.tier - 1) * (SLOT + ROW_GAP);
}

/**
 * A hero's talent tree, laid out like the in-game one (`TalentTreeOverlay`): the
 * two paths side by side, tiers as rows with the points each one needs, split
 * slots for either/or choices and the capstone ability at the bottom. Hover,
 * focus or tap a talent to read it in the side panel. Takes the tree's id: trees
 * hold their talents' behavior as functions, which server pages can't pass down.
 */
export function TalentTreeView({ treeId }: { readonly treeId: string }) {
  const tree = getTalentTree(treeId);
  const [selected, setSelected] = useState<Selection | null>(null);
  const found = selected === null ? undefined : findTalentNode(tree, selected.nodeId);

  return (
    <div className="flex flex-col gap-4 xl:flex-row">
      <div className="flex flex-col gap-4 md:flex-row">
        {tree.paths.map((path) => (
          <PathView key={path.id} path={path} selected={selected} onSelect={setSelected} />
        ))}
      </div>
      <TalentDetail node={found?.node} path={found?.path} choiceId={selected?.choiceId} />
    </div>
  );
}

function PathView({ path, selected, onSelect }: { readonly path: TalentPath; readonly selected: Selection | null; readonly onSelect: (selection: Selection) => void }) {
  const ability = pathAbility(path);
  return (
    <div className="border-2 border-border bg-[#0b0716] p-5 shadow-[4px_4px_0_0_#000]">
      <div className="mb-1 flex items-baseline justify-between gap-4">
        <p className="font-display text-[9px] uppercase tracking-widest text-neon-pink">{path.name}</p>
        {ability !== undefined && <p className="font-arcade text-base text-neon-yellow">{ABILITIES[ability].name}</p>}
      </div>
      <p className="mb-4 max-w-[15rem] font-arcade text-base leading-tight text-muted-foreground">{path.description}</p>
      <div className="flex gap-3">
        <div className="flex flex-col justify-between font-display text-[9px] text-muted-foreground/60" style={{ height: GRID_HEIGHT }}>
          {TALENT_TIERS.map((tier) => (
            <span key={tier} className="flex flex-col justify-center" style={{ height: SLOT }}>
              <span>{TIER_NUMERALS[tier - 1]}</span>
              {TIER_GATES[tier] > 0 && <span className="mt-1 font-arcade text-sm normal-case">{TIER_GATES[tier]} pts</span>}
            </span>
          ))}
        </div>
        <div className="relative" style={{ width: GRID_WIDTH, height: GRID_HEIGHT }}>
          {TALENT_TIERS.slice(1).map((tier) => (
            <div key={tier} aria-hidden className="absolute inset-x-0 border-t border-border/50" style={{ top: (tier - 1) * (SLOT + ROW_GAP) - ROW_GAP / 2 }} />
          ))}
          {path.nodes.map((node) =>
            node.kind === "choice" ? (
              node.options.map((option, index) => {
                const offset = (SLOT + CHOICE_GAP) / 2;
                const centerX = slotLeft(node) + SLOT / 2 + (index === 0 ? -offset : offset);
                const active = selected?.nodeId === node.id && selected.choiceId === option.id;
                return (
                  <TalentSlot
                    key={option.id}
                    label={`${node.name}, choice: ${option.name}. ${option.description}`}
                    icon={option.icon}
                    active={active}
                    left={centerX - SLOT / 2}
                    top={slotTop(node)}
                    badge={null}
                    accent="cyan"
                    onSelect={() => onSelect({ nodeId: node.id, choiceId: option.id })}
                  />
                );
              })
            ) : (
              <TalentSlot
                key={node.id}
                label={`${node.name}: ${describeTalent(node, 1)}`}
                icon={node.icon}
                active={selected?.nodeId === node.id}
                left={slotLeft(node)}
                top={slotTop(node)}
                badge={node.kind === "ability" ? null : `0/${node.maxRanks}`}
                accent={node.kind === "ability" ? "yellow" : "cyan"}
                onSelect={() => onSelect({ nodeId: node.id })}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}

function TalentSlot(props: {
  readonly label: string;
  readonly icon: string;
  readonly active: boolean;
  readonly left: number;
  readonly top: number;
  readonly badge: string | null;
  readonly accent: "cyan" | "yellow";
  readonly onSelect: () => void;
}) {
  const { label, icon, active, left, top, badge, accent, onSelect } = props;
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onMouseEnter={onSelect}
      onFocus={onSelect}
      onClick={onSelect}
      className={cn(
        "absolute flex items-center justify-center border-2 bg-[#07060f] transition-shadow outline-none",
        active
          ? "border-neon-cyan shadow-[0_0_0_4px_rgb(34_227_255/0.18),0_0_18px_rgb(34_227_255/0.45)]"
          : accent === "yellow"
            ? "border-neon-yellow/80 hover:border-neon-yellow"
            : "border-[#6a4f99] hover:border-neon-cyan"
      )}
      style={{ left, top, width: SLOT, height: SLOT }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- 24px pixel art, no optimization needed */}
      <img src={iconUrl(icon)} alt="" width={44} height={44} className="pixelated" />
      {badge !== null && (
        <span
          className={cn(
            "absolute -right-2 -bottom-2 border bg-[#07060f] px-1 font-arcade text-sm leading-4",
            active ? "border-neon-cyan text-neon-cyan" : "border-[#6a4f99] text-muted-foreground"
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

function TalentDetail(props: { readonly node: TalentNode | undefined; readonly path: TalentPath | undefined; readonly choiceId: string | undefined }) {
  const { node, path, choiceId } = props;
  if (node === undefined || path === undefined) {
    return (
      <div className="flex-1 border-2 border-border bg-card p-5 xl:max-w-xs">
        <p className="font-display text-[10px] text-neon-pink">TALENTS</p>
        <ul className="mt-4 space-y-3 font-arcade text-lg leading-snug text-muted-foreground">
          <li>Pick one path as your spec in hero select. Every level up in a run gives a talent point, up to {TALENT_POINT_CAP} a run.</li>
          <li>Your spec opens tier by tier as you spend points in it. The other path only opens up to tier {TIER_NUMERALS[OFF_PATH_MAX_TIER - 1]}.</li>
          <li>Tier III is a choice: take one side for the run. Tier V is your ability, on the secondary button.</li>
          <li className="text-foreground">Hover or tap a talent to see what it does.</li>
        </ul>
      </div>
    );
  }
  const option = node.kind === "choice" ? node.options.find((candidate) => candidate.id === choiceId) : undefined;
  return (
    <div className="flex-1 border-2 border-neon-cyan/70 bg-card p-5 shadow-[0_0_24px_rgb(34_227_255/0.15)] xl:max-w-xs" aria-live="polite">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- 24px pixel art, no optimization needed */}
        <img src={iconUrl(option?.icon ?? node.icon)} alt="" width={48} height={48} className="pixelated border-2 border-border bg-[#07060f]" />
        <div>
          <p className="font-display text-xs text-neon-cyan neon-text">{(option?.name ?? node.name).toUpperCase()}</p>
          <p className="mt-1 font-arcade text-base text-muted-foreground">
            {talentKindLabel(node)} · {path.name} {TIER_NUMERALS[node.tier - 1]}
          </p>
        </div>
      </div>
      <TalentBody node={node} />
      <p className="mt-4 font-arcade text-base text-muted-foreground">
        {TIER_GATES[node.tier] === 0 ? "Open from the start" : `Needs ${TIER_GATES[node.tier]} points in ${path.name}`}
        {node.tier > OFF_PATH_MAX_TIER ? `, and ${path.name} as your spec` : ""}
      </p>
    </div>
  );
}

function TalentBody({ node }: { readonly node: TalentNode }) {
  switch (node.kind) {
    case "stat":
      return (
        <>
          <p className="mt-4 font-arcade text-xl">{describeTalent(node, 1)}</p>
          <p className="mt-2 font-arcade text-lg text-muted-foreground">Ranks: {formatTalentRanks(node)}</p>
        </>
      );
    case "effect":
      return (
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-arcade text-lg">
          {node.rankDescriptions.map((description, index) => (
            <div key={description} className="contents">
              <dt className="text-muted-foreground">Rank {index + 1}</dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      );
    case "choice":
      return (
        <ul className="mt-4 space-y-2 font-arcade text-lg">
          {node.options.map((side) => (
            <li key={side.id}>
              <span className="text-neon-cyan">{side.name}:</span> {side.description}
            </li>
          ))}
          <li className="text-muted-foreground">Pick one side for the rest of the run.</li>
        </ul>
      );
    case "ability": {
      const ability = ABILITIES[node.ability];
      return (
        <>
          <p className="mt-4 font-arcade text-xl">{ability.description}</p>
          <p className="mt-2 font-arcade text-lg text-muted-foreground">Cooldown {ability.cooldownMs / 1000}s · secondary button</p>
        </>
      );
    }
    default: {
      const exhaustiveCheck: never = node;
      throw new Error(`Unhandled talent node: ${JSON.stringify(exhaustiveCheck)}`);
    }
  }
}
