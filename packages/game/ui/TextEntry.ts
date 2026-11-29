import type * as Phaser from "phaser";

/** Characters a display name may contain (the server has the full rules). */
const NAME_CHARACTER = /^[A-Za-z0-9 _-]$/;

export interface TextEntryOptions {
  readonly initial: string;
  readonly maxLength: number;
  readonly onChange: (value: string) => void;
  readonly onSubmit: (value: string) => void;
  readonly onCancel: () => void;
}

/**
 * Keyboard text entry for menu scenes (Phaser has no text input): typed name
 * characters, Backspace, Enter to submit, Escape to cancel. Touch devices
 * without a keyboard use the browser prompt instead.
 */
export class TextEntry {
  private value: string;
  private readonly handler: (event: KeyboardEvent) => void;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly options: TextEntryOptions
  ) {
    this.value = options.initial;
    this.handler = (event) => this.onKey(event);
  }

  /** Starts listening; returns false when it used the browser prompt (already submitted or cancelled). */
  start(): boolean {
    if (this.scene.sys.game.device.input.touch && typeof window !== "undefined" && typeof window.prompt === "function") {
      const answer = window.prompt("New name", this.value);
      if (answer === null) this.options.onCancel();
      else this.options.onSubmit(answer.slice(0, this.options.maxLength));
      return false;
    }
    this.scene.input.keyboard?.on("keydown", this.handler);
    return true;
  }

  stop(): void {
    this.scene.input.keyboard?.off("keydown", this.handler);
  }

  private onKey(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      this.stop();
      this.options.onSubmit(this.value);
      return;
    }
    if (event.key === "Escape") {
      this.stop();
      this.options.onCancel();
      return;
    }
    if (event.key === "Backspace") {
      this.value = this.value.slice(0, -1);
    } else if (NAME_CHARACTER.test(event.key) && this.value.length < this.options.maxLength) {
      this.value += event.key;
    } else {
      return;
    }
    this.options.onChange(this.value);
  }
}
