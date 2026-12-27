// ============================================================================
// BRANDING REPOSITORY — Public fetch & Admin update for global logo & name
// ============================================================================

import apiClient from "@core/api/client";

export interface SiteBranding {
  brandName: string;
  shortName: string;
  fullName: string;
  logoUrl: string;
  faviconUrl: string;
  tagline: string;
  supportEmail: string;
  updatedAt?: string;
}

export const DEFAULT_BRANDING: SiteBranding = {
  brandName: "Nordea",
  shortName: "RemitWave",
  fullName: "Nordea RemitWave",
  logoUrl: "",
  faviconUrl: "",
  tagline: "Global Banking & Instant Remittance",
  supportEmail: "support@remitwave.com",
};

export interface UpdateBrandingPayload {
  brandName?: string;
  shortName?: string;
  fullName?: string;
  logoUrl?: string;
  faviconUrl?: string;
  tagline?: string;
  supportEmail?: string;
  logoFile?: File | null;
}

function unwrapBranding(data: unknown): SiteBranding {
  const obj = data as { data?: { branding?: Partial<SiteBranding> }; branding?: Partial<SiteBranding> } | null;
  const raw = obj?.data?.branding ?? obj?.branding ?? {};
  const brandName = (raw.brandName || DEFAULT_BRANDING.brandName).trim();
  const shortName = (raw.shortName || DEFAULT_BRANDING.shortName).trim();
  return {
    brandName,
    shortName,
    fullName: (raw.fullName || `${brandName} ${shortName}`).trim(),
    logoUrl: raw.logoUrl ?? DEFAULT_BRANDING.logoUrl,
    faviconUrl: raw.faviconUrl ?? DEFAULT_BRANDING.faviconUrl,
    tagline: raw.tagline ?? DEFAULT_BRANDING.tagline,
    supportEmail: raw.supportEmail ?? DEFAULT_BRANDING.supportEmail,
    updatedAt: raw.updatedAt,
  };
}

export const brandingRepository = {
  async getBranding(): Promise<SiteBranding> {
    const res = await apiClient.get("/admin/branding");
    return unwrapBranding(res.data);
  },

  async updateBranding(payload: UpdateBrandingPayload): Promise<SiteBranding> {
    if (payload.logoFile) {
      const formData = new FormData();
      formData.append("logo", payload.logoFile);
      if (payload.brandName !== undefined) formData.append("brandName", payload.brandName);
      if (payload.shortName !== undefined) formData.append("shortName", payload.shortName);
      if (payload.fullName !== undefined) formData.append("fullName", payload.fullName);
      if (payload.logoUrl !== undefined) formData.append("logoUrl", payload.logoUrl);
      if (payload.faviconUrl !== undefined) formData.append("faviconUrl", payload.faviconUrl);
      if (payload.tagline !== undefined) formData.append("tagline", payload.tagline);
      if (payload.supportEmail !== undefined) formData.append("supportEmail", payload.supportEmail);

      const res = await apiClient.put("/admin/branding", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return unwrapBranding(res.data);
    }

    const { logoFile: _ignored, ...jsonPayload } = payload;
    const res = await apiClient.put("/admin/branding", jsonPayload);
    return unwrapBranding(res.data);
  },
};
