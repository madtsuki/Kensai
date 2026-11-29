"use client";

import { useState } from "react";
import {
  formatTalentRanks,
  formatTalentValue,
  getTalentNode,
  TALENT_GRID_COLUMNS,
  TALENT_TIERS,
  type TalentNode,
  type TalentTree,
} from "@kensai/game/content/talents";
import { cn } from "@/lib/utils";

const SLOT = 56;
const COLUMN_GAP = 32;
const ROW_GAP = 44;
const GRID_WIDTH = TALENT_GRID_COLUMNS * SLOT + (TALENT_GRID_COLUMNS - 1) * COLUMN_GAP;
const GRID_HEIGHT = TALENT_TIERS.length * SLOT + (TALENT_TIERS.length - 1) * ROW_GAP;
const TIER_NUMERALS = ["I", "II", "III"] as const;

interface Point {
  readonly x: number;
  readonly y: number;
}

function iconUrl(icon: string): string {
  return `/assets/${encodeURI(icon)}`;
}

/** Arrows run down from a prerequisite; a column change becomes an elbow at the middle of the gap. */
function arrowPath(from: Point, to: Point): string {
  const startY = from.y + SLOT / 2 + 2;
  const endY = to.y - SLOT / 2 - 8;
  if (from.x === to.x) return `M ${from.x} ${startY} V ${endY}`;
  const elbowY = startY + (endY + 6 - startY) / 2;
  return `M ${from.x} ${startY} V ${elbowY} H ${to.x} V ${endY}`;
}

/**
 * A hero's talent tree, laid out like the in-game one (`TalentTreeOverlay`):
 * icon slots on a grid, tiers as rows, arrows from each prerequisite. Hover,
 * focus or tap a talent to read it in the side panel.
 */
export function TalentTreeView({ tree }: { readonly tree: TalentTree }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = selectedId === null ? undefined : getTalentNode(tree, selectedId);

  // Trees that use fewer columns sit centered on the grid.
  const usedColumns = Math.max(...tree.nodes.map((node) => node.column)) + 1;
  const columnOffset = ((TALENT_GRID_COLUMNS - usedColumns) * (SLOT + COLUMN_GAP)) / 2;
  const center = (node: TalentNode): Point => ({
    x: columnOffset + node.column * (SLOT + COLUMN_GAP) + SLOT / 2,
    y: (node.tier - 1) * (SLOT + ROW_GAP) + SLOT / 2,
  });
  const links = tree.nodes.flatMap((node) =>
    node.requires.flatMap((requirement) => {
      const required = getTalentNode(tree, requirement);
      return required === undefined ? [] : [{ id: `${requirement}-${node.id}`, from: required, to: node }];
    })
  );
  const isLinked = (link: (typeof links)[number]): boolean => selectedId !== null && (link.from.id === selectedId || link.to.id === selectedId);

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <div className="border-2 border-border bg-[#0b0716] p-5 shadow-[4px_4px_0_0_#000]">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <p className="font-display text-[9px] uppercase tracking-widest text-neon-pink">{tree.name}</p>
          <p className="font-arcade text-base text-muted-foreground">{tree.nodes.length} talents</p>
        </div>
        <div className="flex gap-3">
          <div className="flex flex-col justify-between font-display text-[10px] text-muted-foreground/60" style={{ height: GRID_HEIGHT }}>
            {TIER_NUMERALS.map((numeral) => (
              <span key={numeral} className="flex items-center" style={{ height: SLOT }}>
                {numeral}
              </span>
            ))}
          </div>
          <div className="relative" style={{ width: GRID_WIDTH, height: GRID_HEIGHT }}>
            {/* Tier dividers. */}
            {[1, 2].map((row) => (
              <div
                key={row}
                aria-hidden
                className="absolute inset-x-0 border-t border-border/50"
                style={{ top: row * (SLOT + ROW_GAP) - ROW_GAP / 2 }}
              />
            ))}
            <svg aria-hidden className="absolute inset-0 overflow-visible" width={GRID_WIDTH} height={GRID_HEIGHT}>
              {[...links]
                .sort((first, second) => Number(isLinked(first)) - Number(isLinked(second)))
                .map((link) => {
                  const lit = isLinked(link);
                  const color = lit ? "var(--neon-cyan)" : "#4a3a66";
                  const end = center(link.to);
                  const tipY = end.y - SLOT / 2 - 2;
                  return (
                    <g key={link.id} style={lit ? { filter: "drop-shadow(0 0 4px var(--neon-cyan))" } : undefined}>
                      <path d={arrowPath(center(link.from), end)} fill="none" stroke={color} strokeWidth={3} />
                      <polygon points={`${end.x - 6},${tipY - 8} ${end.x + 6},${tipY - 8} ${end.x},${tipY}`} fill={color} />
                    </g>
                  );
                })}
            </svg>
            {tree.nodes.map((node) => {
              const { x, y } = center(node);
              const active = node.id === selectedId;
              return (
                <button
                  key={node.id}
                  type="button"
                  aria-label={`${node.name}: ${node.description}, ${formatTalentRanks(node)}`}
                  aria-pressed={active}
                  onMouseEnter={() => setSelectedId(node.id)}
                  onFocus={() => setSelectedId(node.id)}
                  onClick={() => setSelectedId(node.id)}
                  className={cn(
                    "group absolute flex items-center justify-center border-2 bg-[#07060f] transition-shadow outline-none",
                    active
                      ? "border-neon-cyan shadow-[0_0_0_4px_rgb(34_227_255/0.18),0_0_18px_rgb(34_227_255/0.45)]"
                      : node.tier === 1
                        ? "border-neon-cyan/70 hover:border-neon-cyan"
                        : "border-[#6a4f99] hover:border-neon-cyan"
                  )}
                  style={{ left: x - SLOT / 2, top: y - SLOT / 2, width: SLOT, height: SLOT }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- 24px pixel art, no optimization needed */}
                  <img src={iconUrl(node.icon)} alt="" width={48} height={48} className="pixelated" />
                  <span
                    className={cn(
                      "absolute -right-2 -bottom-2 border bg-[#07060f] px-1 font-arcade text-sm leading-4",
                      active ? "border-neon-cyan text-neon-cyan" : "border-[#6a4f99] text-muted-foreground"
                    )}
                  >
                    0/{node.maxRanks}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <TalentDetail tree={tree} node={selected} />
    </div>
  );
}

function TalentDetail({ tree, node }: { readonly tree: TalentTree; readonly node: TalentNode | undefined }) {
  if (node === undefined) {
    return (
      <div className="flex-1 border-2 border-border bg-card p-5 lg:max-w-xs">
        <p className="font-display text-[10px] text-neon-pink">TALENTS</p>
        <ul className="mt-4 space-y-3 font-arcade text-lg leading-snug text-muted-foreground">
          <li>Every level up in a run gives a talent point.</li>
          <li>Tier I is open from the start. Each talent opens the ones its arrows point to.</li>
          <li>Talents reset every run, so each run is a new build.</li>
          <li className="text-foreground">Hover or tap a talent to see what it does.</li>
        </ul>
      </div>
    );
  }
  const requires = node.requires.map((id) => getTalentNode(tree, id)?.name ?? id);
  const opens = tree.nodes.filter((candidate) => candidate.requires.includes(node.id)).map((candidate) => candidate.name);
  return (
    <div className="flex-1 border-2 border-neon-cyan/70 bg-card p-5 shadow-[0_0_24px_rgb(34_227_255/0.15)] lg:max-w-xs" aria-live="polite">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- 24px pixel art, no optimization needed */}
        <img src={iconUrl(node.icon)} alt="" width={48} height={48} className="pixelated border-2 border-border bg-[#07060f]" />
        <div>
          <p className="font-display text-xs text-neon-cyan neon-text">{node.name.toUpperCase()}</p>
          <p className="mt-1 font-arcade text-base text-muted-foreground">
            Tier {TIER_NUMERALS[node.tier - 1]} · {node.maxRanks} ranks
          </p>
        </div>
      </div>
      <p className="mt-4 font-arcade text-xl">
        {node.description} <span className="text-neon-cyan">{formatTalentValue(node, 1)}</span>
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-arcade text-lg">
        {[...Array(node.maxRanks).keys()].map((index) => index + 1).map((rank) => (
          <div key={rank} className="contents">
            <dt className="text-muted-foreground">Rank {rank}</dt>
            <dd>{formatTalentValue(node, rank)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 space-y-1 font-arcade text-base text-muted-foreground">
        {requires.length > 0 ? <p>Requires a rank in {requires.join(" and ")}</p> : <p className="text-neon-green">Open from the start</p>}
        {opens.length > 0 && <p>Opens {opens.join(", ")}</p>}
      </div>
    </div>
  );
}
