import { useEffect, useState } from "react";
import type { AppLanguage } from "../types/app";
import { DEFAULT_LANGUAGE } from "./i18n";
import { readAppState } from "./storage";

export function useAppLanguage() {
  const [language, setLanguage] = useState<AppLanguage>(DEFAULT_LANGUAGE);

  useEffect(() => {
    let active = true;
    void readAppState().then((state) => {
      if (!active) return;
      const selected = state.profiles.find((profile) => profile.id === state.currentProfileId) ?? state.profiles[0];
      setLanguage(selected?.language ?? DEFAULT_LANGUAGE);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  return language;
}
