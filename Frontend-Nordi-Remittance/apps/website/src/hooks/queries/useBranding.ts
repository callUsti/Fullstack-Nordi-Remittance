// ============================================================================
// BRANDING HOOKS — Fetches & updates global site branding via React Query
// ============================================================================

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Images from "@constants/images";
import {
  brandingRepository,
  DEFAULT_BRANDING,
  type SiteBranding,
  type UpdateBrandingPayload,
} from "@core/api/repositories/branding.repository";
import { useBrandingStore } from "@store/branding.store";

export const BRANDING_QUERY_KEY = ["branding"] as const;

export function useBranding() {
  const stored = useBrandingStore((s) => s.branding);
  const setBranding = useBrandingStore((s) => s.setBranding);

  const query = useQuery<SiteBranding>({
    queryKey: BRANDING_QUERY_KEY,
    queryFn: () => brandingRepository.getBranding(),
    staleTime: 1000 * 60 * 5,
    retry: 1,
    initialData: stored ?? DEFAULT_BRANDING,
  });

  const branding = query.data ?? stored ?? DEFAULT_BRANDING;
  const logoSrc = branding.logoUrl?.trim() ? branding.logoUrl.trim() : Images.headerLogo;

  useEffect(() => {
    if (query.data && query.isFetchedAfterMount) {
      setBranding(query.data);
    }
  }, [query.data, query.isFetchedAfterMount, setBranding]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (branding.fullName) {
      document.title = branding.fullName;
    }
    if (branding.faviconUrl?.trim()) {
      let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!link) {
        link = document.createElement("link");
        link.rel = "icon";
        document.head.appendChild(link);
      }
      link.href = branding.faviconUrl.trim();
    }
  }, [branding.fullName, branding.faviconUrl]);

  return {
    ...query,
    branding,
    logoSrc,
  };
}

export function useUpdateBranding() {
  const queryClient = useQueryClient();
  const setBranding = useBrandingStore((s) => s.setBranding);

  return useMutation<SiteBranding, Error, UpdateBrandingPayload>({
    mutationFn: (payload) => brandingRepository.updateBranding(payload),
    onSuccess: (updated) => {
      setBranding(updated);
      queryClient.setQueryData(BRANDING_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: BRANDING_QUERY_KEY });
    },
  });
}
