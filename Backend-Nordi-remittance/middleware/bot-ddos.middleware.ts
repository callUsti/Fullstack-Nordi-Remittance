// ============================================================================
// BOT, CRAWLER, EXPLOIT-PROBE & DDoS PROTECTION MIDDLEWARE
// ============================================================================
// Layered defense modeled on industry-standard edge + app protection and
// adapted from Fullstack-Atlas-Industries-llc/apps/api/src/middleware/bot-ddos.js.
//
// Features:
//   - Static IP blacklist & allowlist (env-configurable)
//   - Redis-backed escalating temporary bans across instances (with bounded
//     in-memory fallback so a single process never OOMs under flood traffic)
//   - Known exploit / credential-leak probe path blocking (.env, .git, wp-admin…)
//   - Known vulnerability scanner / abusive bot User-Agent blocking
//     (legitimate search/social crawlers like Googlebot/Bingbot are NOT blocked)
//   - Per-IP burst flood limiter (fixed 1s sliding-reset window, O(1) lookup)
//   - Hashed IP keys in Redis (SHA-256 truncated) to avoid storing raw IPs
// ============================================================================

import { createHash } from 'node:crypto';
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { env } from '../config/env.config.js';
import Logger from '../logs/logger.js';
import { getRedisClient, isRedisConnected } from '../services/redis.service.js';

// ============================================================================
// CONSTANTS
// ============================================================================

const MAX_MAP_SIZE = 10_000;
const BAN_ESCALATION_SECONDS = [5 * 60, 30 * 60, 2 * 60 * 60, 24 * 60 * 60];
const STRIKE_TTL_SECONDS = 15 * 60;
const OFFENSE_TTL_SECONDS = 7 * 24 * 60 * 60;
const BYPASS_PATHS = new Set(['/health', '/health/live', '/health/ready', '/api/health', '/metrics']);

// Known vulnerability scanners & abusive exploit bots (case-insensitive).
// Legitimate search/social crawlers (Googlebot, Bingbot, DuckDuckBot, Applebot, etc.)
// are intentionally NOT listed.
const BAD_BOT_UA_RE =
  /\b(sqlmap|nikto|nmap|masscan|zgrab|nuclei|dirbuster|gobuster|wpscan|acunetix|hydra|havij|morfeus|openvas|nessus|w3af|arachni|skipfish|burpsuite|dalfox|ffuf|feroxbuster|libwww-perl|python-mechanize|zmeu|grabber|paros|webinspect)\b/i;

// Common automated exploit / credential-leak probe paths that must never reach
// body parsing, session lookup, DB, or SSR.
const EXPLOIT_PATH_RE =
  /(?:^|\/)(?:\.env(?:\.[^/]*)?|\.git(?:\/|$)|\.htaccess|\.htpasswd|\.aws(?:\/|$)|\.ssh(?:\/|$)|wp-admin(?:\/|$)|wp-login\.php|wp-content(?:\/|$)|wp-includes(?:\/|$)|xmlrpc\.php|phpmyadmin(?:\/|$)|pma(?:\/|$)|adminer\.php|phpinfo\.php|cgi-bin(?:\/|$)|vendor\/phpunit|actuator(?:\/|$)|boaform(?:\/|$)|eval-stdin\.php|config\.php|shell\.php|autodiscover\/autodiscover\.xml|server-status(?:\/|$)|telescope\/requests)/i;

// ============================================================================
// BOUNDED IN-MEMORY STATE (used as fast L1 cache & fallback when Redis is down)
// ============================================================================

interface BanEntry {
  expiresAt: number;
  reason: string;
}

interface StrikeEntry {
  count: number;
  offenses: number;
  expiresAt: number;
}

interface BurstEntry {
  windowStart: number;
  count: number;
}

const localBans = new Map<string, BanEntry>();
const localStrikes = new Map<string, StrikeEntry>();
const localBursts = new Map<string, BurstEntry>();

// ============================================================================
// HELPERS
// ============================================================================

export function normalizeIp(raw: unknown): string {
  if (!raw) return '';
  const value = String(raw).split(',')[0].trim().toLowerCase();
  return value.startsWith('::ffff:') ? value.slice(7) : value;
}

function ipKeyHash(ip: string): string {
  return createHash('sha256').update(ip).digest('hex').slice(0, 32);
}

function pruneMap<V>(
  map: Map<string, V>,
  now: number,
  isExpired: (value: V, now: number) => boolean,
): void {
  if (map.size < MAX_MAP_SIZE) return;
  for (const [k, v] of map) {
    if (isExpired(v, now)) map.delete(k);
  }
  if (map.size >= MAX_MAP_SIZE) {
    const excess = Math.ceil(MAX_MAP_SIZE * 0.1);
    let removed = 0;
    for (const k of map.keys()) {
      map.delete(k);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export function isExploitPath(urlOrPath: unknown): boolean {
  if (!urlOrPath) return false;
  const pathname = String(urlOrPath).split('?')[0];
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // Malformed percent-encoding — inspect raw path
  }
  return (
    EXPLOIT_PATH_RE.test(decoded) ||
    decoded.includes('\0') ||
    decoded.includes('../') ||
    decoded.includes('..\\')
  );
}

export function isBadBotUserAgent(userAgent: unknown): boolean {
  if (!userAgent) return false;
  return BAD_BOT_UA_RE.test(String(userAgent));
}

function getLocalBan(ip: string, now = Date.now()): BanEntry | null {
  const entry = localBans.get(ip);
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    localBans.delete(ip);
    return null;
  }
  return entry;
}

function setLocalBan(
  ip: string,
  durationSeconds: number,
  reason: string,
  now = Date.now(),
): { expiresAt: number; durationSeconds: number; reason: string } {
  pruneMap(localBans, now, (v, t) => v.expiresAt <= t);
  const expiresAt = now + durationSeconds * 1000;
  localBans.set(ip, { expiresAt, reason });
  return { expiresAt, durationSeconds, reason };
}

function checkBurst(
  ip: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): { allowed: boolean; count: number; retryAfterSec: number } {
  const existing = localBursts.get(ip);
  if (!existing || now - existing.windowStart >= windowMs) {
    pruneMap(localBursts, now, (v, t) => t - v.windowStart >= windowMs);
    localBursts.set(ip, { windowStart: now, count: 1 });
    return { allowed: true, count: 1, retryAfterSec: 1 };
  }
  existing.count += 1;
  const retryAfterSec = Math.max(
    1,
    Math.ceil((windowMs - (now - existing.windowStart)) / 1000),
  );
  return { allowed: existing.count <= limit, count: existing.count, retryAfterSec };
}

async function getActiveRedisClient() {
  if (!isRedisConnected()) return null;
  try {
    return await getRedisClient();
  } catch {
    return null;
  }
}

// ============================================================================
// VIOLATION RECORDING & ESCALATING BANS
// ============================================================================

export interface RecordViolationOptions {
  ip: string;
  weight?: number;
  reason?: string;
  strikeThreshold?: number;
  allowlist?: Set<string> | null;
}

export async function recordViolation({
  ip,
  weight = 1,
  reason = 'abuse',
  strikeThreshold = env.IP_BAN_STRIKE_THRESHOLD,
  allowlist = null,
}: RecordViolationOptions): Promise<{ expiresAt: number; durationSeconds: number; reason: string } | null> {
  const normalized = normalizeIp(ip);
  if (!normalized || allowlist?.has(normalized)) return null;

  const now = Date.now();
  const hash = ipKeyHash(normalized);
  const strikeKey = `nordi:strikes:ip:${hash}`;
  const banKey = `nordi:ban:ip:${hash}`;
  const offenseKey = `nordi:offenses:ip:${hash}`;

  const redis = await getActiveRedisClient();
  let strikes = 0;
  let offenseLevel = 0;

  if (redis) {
    try {
      strikes = await redis.incrBy(strikeKey, weight);
      if (strikes === weight) {
        await redis.expire(strikeKey, STRIKE_TTL_SECONDS);
      }
    } catch {
      strikes = 0;
    }
  }

  if (strikes === 0) {
    pruneMap(localStrikes, now, (v, t) => v.expiresAt <= t);
    const current = localStrikes.get(normalized);
    if (!current || current.expiresAt <= now) {
      strikes = weight;
      localStrikes.set(normalized, {
        count: strikes,
        offenses: current?.offenses ?? 0,
        expiresAt: now + STRIKE_TTL_SECONDS * 1000,
      });
    } else {
      current.count += weight;
      strikes = current.count;
      offenseLevel = current.offenses;
    }
  }

  if (strikes < strikeThreshold) return null;

  if (redis) {
    try {
      offenseLevel = Math.max(0, (await redis.incr(offenseKey)) - 1);
      await redis.expire(offenseKey, OFFENSE_TTL_SECONDS);
    } catch {
      offenseLevel = Math.max(0, offenseLevel);
    }
  } else {
    const entry = localStrikes.get(normalized);
    if (entry) {
      offenseLevel = entry.offenses;
      entry.offenses += 1;
      entry.count = 0;
    }
  }

  const durationSeconds =
    BAN_ESCALATION_SECONDS[Math.min(offenseLevel, BAN_ESCALATION_SECONDS.length - 1)];
  const ban = setLocalBan(normalized, durationSeconds, reason, now);

  if (redis) {
    try {
      await redis.setEx(
        banKey,
        durationSeconds,
        JSON.stringify({ reason, expiresAt: ban.expiresAt }),
      );
      await redis.del(strikeKey);
    } catch {
      // Bounded local ban remains active on this instance.
    }
  }

  Logger.warn('[BotDDoS] IP temporarily banned due to violations', {
    ipHash: hash.slice(0, 12),
    reason,
    durationSeconds,
    offenseLevel,
  });

  return ban;
}

export async function isIpTemporarilyBanned(
  ip: string,
  now = Date.now(),
): Promise<BanEntry | null> {
  const local = getLocalBan(ip, now);
  if (local) return local;

  const redis = await getActiveRedisClient();
  if (!redis) return null;

  try {
    const raw = await redis.get(`nordi:ban:ip:${ipKeyHash(ip)}`);
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as Partial<BanEntry>;
    if (!parsed?.expiresAt || parsed.expiresAt <= now) return null;
    const remainingSec = Math.max(1, Math.ceil((parsed.expiresAt - now) / 1000));
    return setLocalBan(ip, remainingSec, parsed.reason || 'banned', now);
  } catch {
    return null;
  }
}

export function banIpManually(
  ip: string,
  durationSeconds = BAN_ESCALATION_SECONDS[BAN_ESCALATION_SECONDS.length - 1],
  reason = 'manual_ban',
): void {
  const normalized = normalizeIp(ip);
  if (!normalized) return;
  const ban = setLocalBan(normalized, durationSeconds, reason);
  void getActiveRedisClient().then((redis) => {
    if (!redis) return;
    redis
      .setEx(
        `nordi:ban:ip:${ipKeyHash(normalized)}`,
        durationSeconds,
        JSON.stringify({ reason, expiresAt: ban.expiresAt }),
      )
      .catch(() => {
        // Local ban remains active
      });
  });
}

export function unbanIpManually(ip: string): void {
  const normalized = normalizeIp(ip);
  if (!normalized) return;
  localBans.delete(normalized);
  localStrikes.delete(normalized);
  void getActiveRedisClient().then((redis) => {
    if (!redis) return;
    const hash = ipKeyHash(normalized);
    Promise.all([
      redis.del(`nordi:ban:ip:${hash}`),
      redis.del(`nordi:strikes:ip:${hash}`),
    ]).catch(() => {
      // Ignore Redis cleanup failure
    });
  });
}

export function resetBotDdosState(): void {
  localBans.clear();
  localStrikes.clear();
  localBursts.clear();
}

export function getBotDdosStats(): {
  localBans: number;
  localStrikes: number;
  localBursts: number;
} {
  return {
    localBans: localBans.size,
    localStrikes: localStrikes.size,
    localBursts: localBursts.size,
  };
}

// ============================================================================
// RESPONSE HELPER
// ============================================================================

function rejectRequest(
  res: Response,
  status: number,
  code: string,
  message: string,
  retryAfterSec: number | null = null,
): void {
  if (retryAfterSec) {
    res.setHeader('Retry-After', String(retryAfterSec));
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json({
    success: false,
    error: {
      code,
      message,
    },
  });
}

// ============================================================================
// MIDDLEWARE FACTORY
// ============================================================================

export interface BotDdosOptions {
  enabled?: boolean;
  blacklist?: string[];
  allowlist?: string[];
  burstLimit?: number;
  burstWindowMs?: number;
  strikeThreshold?: number;
}

export function createBotDdosProtection(options: BotDdosOptions = {}): RequestHandler {
  const {
    enabled = env.BOT_PROTECTION_ENABLED,
    blacklist = env.IP_BLACKLIST,
    allowlist = env.IP_ALLOWLIST,
    burstLimit = env.DDOS_BURST_LIMIT,
    burstWindowMs = env.DDOS_BURST_WINDOW_MS,
    strikeThreshold = env.IP_BAN_STRIKE_THRESHOLD,
  } = options;

  const blacklistSet = new Set((blacklist || []).map(normalizeIp).filter(Boolean));
  const allowlistSet = new Set((allowlist || []).map(normalizeIp).filter(Boolean));

  return async function botDdosProtection(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (!enabled) {
      next();
      return;
    }

    const rawUrl = req.originalUrl || req.url || '/';
    const pathname = rawUrl.split('?')[0];
    if (BYPASS_PATHS.has(pathname)) {
      next();
      return;
    }

    const ip = normalizeIp(req.ip || req.socket?.remoteAddress);
    if (ip && allowlistSet.has(ip)) {
      next();
      return;
    }

    // 1. Static blacklist (instant O(1))
    if (ip && blacklistSet.has(ip)) {
      rejectRequest(res, 403, 'E8004', 'Access denied.');
      return;
    }

    // 2. Temporary / escalating ban (L1 Map, then Redis)
    if (ip) {
      const ban = await isIpTemporarilyBanned(ip);
      if (ban) {
        const retryAfterSec = Math.max(1, Math.ceil((ban.expiresAt - Date.now()) / 1000));
        rejectRequest(
          res,
          403,
          'E8004',
          'Access temporarily blocked due to suspicious activity.',
          retryAfterSec,
        );
        return;
      }
    }

    // 3. Automated exploit / credential-leak probe path
    if (isExploitPath(rawUrl)) {
      if (ip) {
        void recordViolation({
          ip,
          weight: strikeThreshold,
          reason: 'exploit_probe',
          strikeThreshold,
          allowlist: allowlistSet,
        });
      }
      rejectRequest(res, 403, 'E8004', 'Request blocked.');
      return;
    }

    // 4. Known vulnerability scanner / abusive bot User-Agent
    const userAgent = req.headers['user-agent'] || '';
    if (isBadBotUserAgent(userAgent)) {
      if (ip) {
        void recordViolation({
          ip,
          weight: strikeThreshold,
          reason: 'bad_bot_ua',
          strikeThreshold,
          allowlist: allowlistSet,
        });
      }
      rejectRequest(res, 403, 'E8004', 'Automated scanner traffic is not permitted.');
      return;
    }

    // 5. Burst flood protection (DDoS Layer 7)
    if (ip && burstLimit > 0) {
      const burst = checkBurst(ip, burstLimit, burstWindowMs);
      if (!burst.allowed) {
        void recordViolation({
          ip,
          weight: 1,
          reason: 'ddos_burst',
          strikeThreshold,
          allowlist: allowlistSet,
        });
        rejectRequest(
          res,
          429,
          'E8001',
          'Too many requests in a short period. Slow down and retry shortly.',
          burst.retryAfterSec,
        );
        return;
      }
    }

    next();
  };
}

export const botDdosMiddleware = createBotDdosProtection();
export default botDdosMiddleware;
