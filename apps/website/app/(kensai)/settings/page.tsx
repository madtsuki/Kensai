"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import {
  getSettings,
  saveSettings,
  loadSettingsFromApi,
  keyCodeToLabel,
  defaultSettings,
  AIM_MODE_TEXT,
  KEYBINDING_ACTIONS,
  KEYBINDING_LABELS,
  TOUCH_BUTTON_SIZE_TEXT,
  TOUCH_BUTTON_SIZES,
  type GameSettings,
  type KeybindingAction,
} from "@kensai/settings/settings";

export default function SettingsPage() {
  const [settings, setSettings] = useState<GameSettings>(() => getSettings());
  const [listeningFor, setListeningFor] = useState<KeybindingAction | null>(
    null
  );

  useEffect(() => {
    loadSettingsFromApi().then(() => {
      setSettings(getSettings());
    });
  }, []);

  const persist = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  useEffect(() => {
    if (!listeningFor) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const whichVal = Object.getOwnPropertyDescriptor(e, "which")?.value;
      const code =
        e.keyCode ?? (typeof whichVal === "number" ? whichVal : undefined);
      if (typeof code !== "number" || code === 0) return;
      if (code === 27) {
        setListeningFor(null);
        return;
      }
      persist({
        ...settings,
        keybindings: {
          ...settings.keybindings,
          [listeningFor]: code,
        },
      });
      setListeningFor(null);
    };
    window.addEventListener("keydown", handler, { once: true, capture: true });
    return () => window.removeEventListener("keydown", handler);
  }, [listeningFor, settings, persist]);

  const handleReset = () => {
    persist(defaultSettings());
    setListeningFor(null);
  };

  return (
    <div className="p-8 max-w-2xl space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Game Mode</CardTitle>
          <CardDescription>
            Choose how aiming works for slashes and throws
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Button
              variant={settings.aimMode === "aim" ? "default" : "outline"}
              onClick={() => persist({ ...settings, aimMode: "aim" })}
            >
              {AIM_MODE_TEXT.aim.label}
            </Button>
            <Button
              variant={settings.aimMode === "straight" ? "default" : "outline"}
              onClick={() => persist({ ...settings, aimMode: "straight" })}
            >
              {AIM_MODE_TEXT.straight.label}
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            {AIM_MODE_TEXT[settings.aimMode].description}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audio</CardTitle>
          <CardDescription>
            Adjust music and sound effects volume
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <Label>Music Volume</Label>
              <span className="text-sm text-muted-foreground w-12 text-right">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <Slider
              min={0}
              max={100}
              value={[Math.round(settings.musicVolume * 100)]}
              onValueChange={([v]) =>
                persist({
                  ...settings,
                  musicVolume: Math.max(0, Math.min(1, (v ?? 0) / 100)),
                })
              }
            />
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <Label>SFX Volume</Label>
              <span className="text-sm text-muted-foreground w-12 text-right">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <Slider
              min={0}
              max={100}
              value={[Math.round(settings.sfxVolume * 100)]}
              onValueChange={([v]) =>
                persist({
                  ...settings,
                  sfxVolume: Math.max(0, Math.min(1, (v ?? 0) / 100)),
                })
              }
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="screen-shake">Screen shake</Label>
            <Button
              id="screen-shake"
              variant={settings.screenShake ? "default" : "outline"}
              size="sm"
              aria-pressed={settings.screenShake}
              onClick={() => persist({ ...settings, screenShake: !settings.screenShake })}
            >
              {settings.screenShake ? "On" : "Off"}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="high-contrast">High-contrast attack warnings (colorblind friendly)</Label>
            <Button
              id="high-contrast"
              variant={settings.highContrastTelegraphs ? "default" : "outline"}
              size="sm"
              aria-pressed={settings.highContrastTelegraphs}
              onClick={() => persist({ ...settings, highContrastTelegraphs: !settings.highContrastTelegraphs })}
            >
              {settings.highContrastTelegraphs ? "On" : "Off"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Touch controls</CardTitle>
          <CardDescription>
            On-screen buttons on phones and tablets. Changes apply from your next run.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <Label>Button size</Label>
            <div className="flex gap-2">
              {TOUCH_BUTTON_SIZES.map((size) => (
                <Button
                  key={size}
                  variant={settings.touchButtonSize === size ? "default" : "outline"}
                  size="sm"
                  aria-pressed={settings.touchButtonSize === size}
                  onClick={() => persist({ ...settings, touchButtonSize: size })}
                >
                  {TOUCH_BUTTON_SIZE_TEXT[size].label}
                </Button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="left-handed">Left-handed (buttons left, joystick right)</Label>
            <Button
              id="left-handed"
              variant={settings.touchLeftHanded ? "default" : "outline"}
              size="sm"
              aria-pressed={settings.touchLeftHanded}
              onClick={() => persist({ ...settings, touchLeftHanded: !settings.touchLeftHanded })}
            >
              {settings.touchLeftHanded ? "On" : "Off"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Keybindings</CardTitle>
          <CardDescription>
            Customize your player controls. Click Change and press a key.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            {KEYBINDING_ACTIONS.map((action) => (
              <div
                key={action}
                className="flex items-center justify-between gap-4 py-2"
              >
                <Label className="shrink-0 w-24">
                  {KEYBINDING_LABELS[action]}
                </Label>
                <div className="flex items-center gap-2 flex-1">
                  <span className="min-w-24 px-3 py-1.5 rounded-md border border-input bg-muted/50 text-sm font-mono">
                    {listeningFor === action
                      ? "Press any key..."
                      : keyCodeToLabel(settings.keybindings[action])}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setListeningFor(listeningFor === action ? null : action)
                    }
                    disabled={listeningFor !== null && listeningFor !== action}
                  >
                    {listeningFor === action ? "Cancel" : "Change"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <Separator />
          <Button variant="secondary" onClick={handleReset}>
            Reset to defaults
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
