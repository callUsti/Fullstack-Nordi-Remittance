import { SystemSettings, AdminActionLogs } from "./admin.model.js";
import { broadcast } from "../../services/websocket.service.js";
import { WS } from "../../core/constants/ws-events.js";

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

export const BRANDING_SETTING_KEY = "site_branding";

export const DEFAULT_BRANDING: SiteBranding = {
  brandName: "Nordea",
  shortName: "RemitWave",
  fullName: "Nordea RemitWave",
  logoUrl: "",
  faviconUrl: "",
  tagline: "Global Banking & Instant Remittance",
  supportEmail: "support@remitwave.com",
};

export class SystemSettingsService {
  /**
   * Get all system settings
   */
  static async getSystemSettings() {
    const settings = await SystemSettings.find().lean();

    const settingsMap = settings.reduce((acc: Record<string, any>, s) => {
      acc[s.key] = {
        value: s.value,
        dataType: s.dataType,
        category: s.category,
        description: s.description,
      };
      return acc;
    }, {});

    return { settings: settingsMap };
  }

  /**
   * Update a system setting (safe upsert with required schema defaults)
   */
  static async updateSystemSetting(
    currentUserId: string,
    key: string,
    value: any,
    ip: string,
    userAgent: string,
    meta?: {
      category?: "general" | "security" | "payment" | "compliance" | "notification" | "feature";
      description?: string;
      dataType?: "string" | "number" | "boolean" | "json";
    },
  ) {
    const inferredType: "string" | "number" | "boolean" | "json" =
      meta?.dataType ??
      (typeof value === "boolean"
        ? "boolean"
        : typeof value === "number"
          ? "number"
          : typeof value === "string"
            ? "string"
            : "json");

    const setting = await SystemSettings.findOneAndUpdate(
      { key },
      {
        $set: {
          value,
          updatedBy: currentUserId,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          key,
          category: meta?.category ?? "general",
          description: meta?.description ?? `System setting: ${key}`,
          dataType: inferredType,
          isEditable: true,
          createdAt: new Date(),
        },
      },
      { new: true, upsert: true },
    );

    await AdminActionLogs.create({
      admin: currentUserId,
      action: "UPDATE_SETTING",
      resource: "setting",
      resourceId: setting._id.toString(),
      changes: { key, newValue: value },
      ipAddress: ip || "",
      userAgent: userAgent || "",
      status: "success",
    });

    broadcast(WS.ADMIN.SETTING_UPDATED, {
      key,
      value,
      updatedBy: currentUserId,
      timestamp: new Date().toISOString(),
    });

    return { setting };
  }

  /**
   * Public: Get platform branding (logo, brand name, tagline, etc.)
   */
  static async getSiteBranding(): Promise<SiteBranding> {
    const doc = await SystemSettings.findOne({ key: BRANDING_SETTING_KEY }).lean();
    const saved = (doc?.value && typeof doc.value === "object" ? doc.value : {}) as Partial<SiteBranding>;

    const brandName = (saved.brandName || DEFAULT_BRANDING.brandName).trim();
    const shortName = (saved.shortName || DEFAULT_BRANDING.shortName).trim();
    const fullName = (saved.fullName || `${brandName} ${shortName}`).trim();

    return {
      brandName,
      shortName,
      fullName,
      logoUrl: saved.logoUrl ?? DEFAULT_BRANDING.logoUrl,
      faviconUrl: saved.faviconUrl ?? DEFAULT_BRANDING.faviconUrl,
      tagline: saved.tagline ?? DEFAULT_BRANDING.tagline,
      supportEmail: saved.supportEmail ?? DEFAULT_BRANDING.supportEmail,
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
    };
  }

  /**
   * Admin: Update platform branding (logo URL / uploaded logo & brand name)
   */
  static async updateSiteBranding(
    currentUserId: string,
    updates: Partial<SiteBranding>,
    ip: string,
    userAgent: string,
  ): Promise<SiteBranding> {
    const current = await this.getSiteBranding();

    const brandName =
      typeof updates.brandName === "string" && updates.brandName.trim()
        ? updates.brandName.trim()
        : current.brandName;
    const shortName =
      typeof updates.shortName === "string" && updates.shortName.trim()
        ? updates.shortName.trim()
        : current.shortName;
    const fullName =
      typeof updates.fullName === "string" && updates.fullName.trim()
        ? updates.fullName.trim()
        : `${brandName} ${shortName}`.trim();

    const nextBranding: SiteBranding = {
      brandName,
      shortName,
      fullName,
      logoUrl: typeof updates.logoUrl === "string" ? updates.logoUrl.trim() : current.logoUrl,
      faviconUrl: typeof updates.faviconUrl === "string" ? updates.faviconUrl.trim() : current.faviconUrl,
      tagline: typeof updates.tagline === "string" ? updates.tagline.trim() : current.tagline,
      supportEmail: typeof updates.supportEmail === "string" ? updates.supportEmail.trim() : current.supportEmail,
    };

    const { setting } = await this.updateSystemSetting(
      currentUserId,
      BRANDING_SETTING_KEY,
      nextBranding,
      ip,
      userAgent,
      {
        category: "general",
        description: "Global platform branding: brand name, short name, full name, logo URL, favicon, tagline, and support email.",
        dataType: "json",
      },
    );

    return {
      ...nextBranding,
      updatedAt: setting.updatedAt ? new Date(setting.updatedAt).toISOString() : new Date().toISOString(),
    };
  }
}
