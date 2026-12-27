// ============================================================================
// BRANDING STORE — Global cached brand name, logo URL, tagline, support email
// ============================================================================

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_BRANDING, type SiteBranding } from "@core/api/repositories/branding.repository";

interface BrandingState {
  branding: SiteBranding;
  setBranding: (branding: SiteBranding) => void;
  resetBranding: () => void;
}

export const useBrandingStore = create<BrandingState>()(
  persist(
    (set) => ({
      branding: DEFAULT_BRANDING,
      setBranding: (branding) => set({ branding }),
      resetBranding: () => set({ branding: DEFAULT_BRANDING }),
    }),
    {
      name: "nordi-site-branding",
    },
  ),
);
