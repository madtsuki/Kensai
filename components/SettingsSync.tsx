"use client";

import { useEffect } from "react";
import { loadSettingsFromApi } from "@/lib/settings";

/** Syncs settings from API to localStorage on mount. Use in kensai layout. */
export function SettingsSync({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    loadSettingsFromApi();
  }, []);

  return <>{children}</>;
}
