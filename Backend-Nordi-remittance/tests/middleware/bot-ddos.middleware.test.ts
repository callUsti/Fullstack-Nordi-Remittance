import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import {
  createBotDdosProtection,
  isBadBotUserAgent,
  isExploitPath,
  normalizeIp,
  resetBotDdosState,
  recordViolation,
} from '../../middleware/bot-ddos.middleware.js';

function mockReq(overrides: Partial<Request> = {}): Request {
  return {
    ip: '203.0.113.10',
    originalUrl: '/api/v1/users/me',
    url: '/api/v1/users/me',
    headers: { 'user-agent': 'Mozilla/5.0' },
    socket: { remoteAddress: '203.0.113.10' } as Request['socket'],
    ...overrides,
  } as Request;
}

function mockRes() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    setHeader: vi.fn((k: string, v: string) => {
      headers[k.toLowerCase()] = v;
      return res;
    }),
    status: vi.fn((code: number) => {
      res.statusCode = code;
      return res;
    }),
    json: vi.fn((payload: unknown) => {
      res.body = payload;
      return res;
    }),
    getHeader: (k: string) => headers[k.toLowerCase()],
  };
  return res as unknown as Response & {
    statusCode: number;
    body: { success: boolean; error: { code: string; message: string } };
    getHeader: (k: string) => string | undefined;
  };
}

describe('bot-ddos.middleware', () => {
  beforeEach(() => {
    resetBotDdosState();
  });

  it('normalizes IPv4-mapped IPv6 and comma-separated forwarded IPs', () => {
    expect(normalizeIp('::ffff:198.51.100.5')).toBe('198.51.100.5');
    expect(normalizeIp(' 198.51.100.5, 10.0.0.1 ')).toBe('198.51.100.5');
  });

  it('detects exploit probe paths including encoded traversal', () => {
    expect(isExploitPath('/.env')).toBe(true);
    expect(isExploitPath('/.git/config')).toBe(true);
    expect(isExploitPath('/wp-admin/install.php')).toBe(true);
    expect(isExploitPath('/api/v1/%2e%2e/etc/passwd')).toBe(true);
    expect(isExploitPath('/api/v1/transactions')).toBe(false);
  });

  it('blocks known bad bots without blocking legitimate crawlers', () => {
    expect(isBadBotUserAgent('sqlmap/1.7')).toBe(true);
    expect(isBadBotUserAgent('Nikto/2.1.6')).toBe(true);
    expect(isBadBotUserAgent('Googlebot/2.1')).toBe(false);
    expect(isBadBotUserAgent('Bingbot/2.0')).toBe(false);
    expect(isBadBotUserAgent('Mozilla/5.0')).toBe(false);
  });

  it('bypasses health/metrics paths', async () => {
    const mw = createBotDdosProtection({ blacklist: ['203.0.113.10'] });
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await mw(mockReq({ originalUrl: '/health', url: '/health' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it('blocks statically blacklisted IPs', async () => {
    const mw = createBotDdosProtection({ blacklist: ['203.0.113.10'] });
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await mw(mockReq(), res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(403);
    expect(res.body.error.code).toBe('E8004');
  });

  it('allows allowlisted IPs even if hitting exploit paths', async () => {
    const mw = createBotDdosProtection({ allowlist: ['203.0.113.10'] });
    const next = vi.fn() as NextFunction;
    const res = mockRes();
    await mw(mockReq({ originalUrl: '/.env' }), res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('immediately bans IPs probing exploit paths', async () => {
    const mw = createBotDdosProtection({ strikeThreshold: 3 });
    const next1 = vi.fn() as NextFunction;
    const res1 = mockRes();
    await mw(mockReq({ originalUrl: '/wp-login.php' }), res1, next1);
    expect(res1.statusCode).toBe(403);
    expect(next1).not.toHaveBeenCalled();

    // Subsequent benign request from same IP should now be blocked
    const next2 = vi.fn() as NextFunction;
    const res2 = mockRes();
    await mw(mockReq({ originalUrl: '/api/v1/users/me' }), res2, next2);
    expect(res2.statusCode).toBe(403);
    expect(res2.getHeader('retry-after')).toBeDefined();
    expect(next2).not.toHaveBeenCalled();
  });

  it('rate-limits burst floods and bans after strike threshold', async () => {
    const mw = createBotDdosProtection({
      burstLimit: 2,
      burstWindowMs: 5000,
      strikeThreshold: 3,
    });

    for (let i = 0; i < 2; i++) {
      const next = vi.fn() as NextFunction;
      const res = mockRes();
      await mw(mockReq(), res, next);
      expect(next).toHaveBeenCalledTimes(1);
    }

    const res3 = mockRes();
    const next3 = vi.fn() as NextFunction;
    await mw(mockReq(), res3, next3);
    expect(res3.statusCode).toBe(429);
    expect(res3.body.error.code).toBe('E8001');
    expect(next3).not.toHaveBeenCalled();
  });

  it('escalates ban duration across repeat offenses', async () => {
    const first = await recordViolation({
      ip: '198.51.100.20',
      weight: 3,
      strikeThreshold: 3,
      reason: 'test',
    });
    const second = await recordViolation({
      ip: '198.51.100.20',
      weight: 3,
      strikeThreshold: 3,
      reason: 'test',
    });
    expect(first?.durationSeconds).toBe(5 * 60);
    expect(second?.durationSeconds).toBe(30 * 60);
  });
});
