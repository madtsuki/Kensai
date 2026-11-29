import type { MedalCounts } from "../shared/medals";
import type { ItemRoll } from "../shared/loot/items";
import type { RoomDrop } from "../shared/loot/rollDrops";
import type { CheckpointKind, CheckpointRequest } from "../shared/validation/checkpoints";

export interface CheckpointReply {
  readonly nextFloorSeed?: string | undefined;
  /** A boss clear on a standard run: the floor's banked drops. */
  readonly floorDrops?: readonly ItemRoll[] | undefined;
  /** A room enter on a standard run: the items the room's enemies carry. */
  readonly roomDrops?: readonly RoomDrop[] | undefined;
  /** The server refused the checkpoint (run rejected or out of sync): retrying cannot help. */
  readonly refused?: boolean;
}

export type SendCheckpoint = (checkpoint: CheckpointRequest) => Promise<CheckpointReply | null>;

export interface CheckpointQueueOptions {
  readonly send: SendCheckpoint;
  /** A boss clear revealed the seed of `floor`. */
  readonly onFloorSeed: (floor: number, seed: string) => void;
  /** A boss clear banked the drops of `floor`. */
  readonly onFloorDrops?: (floor: number, drops: readonly ItemRoll[]) => void;
  /** A room enter revealed the items its enemies carry. */
  readonly onRoomDrops?: (floor: number, roomId: string, drops: readonly RoomDrop[]) => void;
  /** A checkpoint could not be delivered: the run can no longer be ranked. */
  readonly onFailure: () => void;
  /** Waits between retries; tests pass an instant one. */
  readonly wait?: (ms: number) => Promise<void>;
}

/** Waits before each retry of a failed checkpoint. */
export const CHECKPOINT_RETRY_DELAYS_MS = [500, 1500, 3000] as const;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sends checkpoints one at a time, in order, retrying each a few times. The
 * game never waits on it except before the next floor and before submitting.
 * If a checkpoint still fails, the queue stops and the run becomes unranked
 * (a late checkpoint would carry the wrong server time anyway).
 */
export class CheckpointQueue {
  private seq = 0;
  private chain: Promise<void> = Promise.resolve();
  private failed = false;
  private readonly wait: (ms: number) => Promise<void>;

  constructor(private readonly options: CheckpointQueueOptions) {
    this.wait = options.wait ?? delay;
  }

  get hasFailed(): boolean {
    return this.failed;
  }

  push(kind: CheckpointKind, floor: number, roomId: string, medals?: MedalCounts): void {
    if (this.failed) return;
    const checkpoint: CheckpointRequest =
      medals === undefined ? { seq: this.seq, kind, floor, roomId } : { seq: this.seq, kind, floor, roomId, medals };
    this.seq += 1;
    this.chain = this.chain.then(() => this.deliver(checkpoint));
  }

  /** Resolves once every queued checkpoint was delivered or the queue failed. */
  flush(): Promise<void> {
    return this.chain;
  }

  private async deliver(checkpoint: CheckpointRequest): Promise<void> {
    if (this.failed) return;
    for (let attempt = 0; attempt <= CHECKPOINT_RETRY_DELAYS_MS.length; attempt += 1) {
      try {
        const reply = await this.options.send(checkpoint);
        if (reply?.refused === true) break;
        if (reply !== null) {
          if (reply.nextFloorSeed !== undefined) this.options.onFloorSeed(checkpoint.floor + 1, reply.nextFloorSeed);
          if (reply.floorDrops !== undefined) this.options.onFloorDrops?.(checkpoint.floor, reply.floorDrops);
          if (reply.roomDrops !== undefined) this.options.onRoomDrops?.(checkpoint.floor, checkpoint.roomId, reply.roomDrops);
          return;
        }
      } catch {
        // Retry below; the server answers a resent checkpoint the same way.
      }
      const wait = CHECKPOINT_RETRY_DELAYS_MS[attempt];
      if (wait !== undefined) await this.wait(wait);
    }
    this.failed = true;
    this.options.onFailure();
  }
}
