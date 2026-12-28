import {
  ANCHOR_STATUSES,
  BATCH_STATUSES,
  CUSTODY_EVENT_TYPES,
  ORG_STATUSES,
  ORG_TYPES,
  PUBLIC_VERIFY_REASONS,
  QR_STATUSES,
  TRANSFER_STATUSES,
} from '@supply-chain/contracts';
import { describe, expect, it } from 'vitest';
import {
  ANCHOR_STATUS_META,
  BATCH_STATUS_META,
  EVENT_TYPE_META,
  extractQrPayload,
  formatCountry,
  formatDate,
  getStageLabel,
  isExpired,
  isExpiringSoon,
  makeIdempotencyKey,
  NEXT_ORG_TYPE_LINEAR,
  ORG_STATUS_META,
  ORG_TYPE_META,
  PUBLIC_REASON_META,
  QR_STATUS_META,
  truncateHash,
  TRANSFER_STATUS_META,
} from '../format';

describe('format.ts', () => {
  it('covers every contract enum value with display metadata', () => {
    for (const s of BATCH_STATUSES) expect(BATCH_STATUS_META[s]).toBeDefined();
    for (const s of ORG_TYPES) expect(ORG_TYPE_META[s]).toBeDefined();
    for (const s of ORG_STATUSES) expect(ORG_STATUS_META[s]).toBeDefined();
    for (const s of TRANSFER_STATUSES) expect(TRANSFER_STATUS_META[s]).toBeDefined();
    for (const s of QR_STATUSES) expect(QR_STATUS_META[s]).toBeDefined();
    for (const s of ANCHOR_STATUSES) expect(ANCHOR_STATUS_META[s]).toBeDefined();
    for (const e of CUSTODY_EVENT_TYPES) expect(EVENT_TYPE_META[e]).toBeDefined();
    for (const r of PUBLIC_VERIFY_REASONS) expect(PUBLIC_REASON_META[r]).toBeDefined();
  });

  it('marks only SOLD and RECALLED as terminal batch statuses', () => {
    expect(BATCH_STATUS_META.ACTIVE.terminal).toBe(false);
    expect(BATCH_STATUS_META.IN_TRANSIT.terminal).toBe(false);
    expect(BATCH_STATUS_META.SOLD.terminal).toBe(true);
    expect(BATCH_STATUS_META.RECALLED.terminal).toBe(true);
  });

  it('enforces linear custody progression order', () => {
    expect(NEXT_ORG_TYPE_LINEAR.MANUFACTURER).toBe('DISTRIBUTOR');
    expect(NEXT_ORG_TYPE_LINEAR.DISTRIBUTOR).toBe('WAREHOUSE');
    expect(NEXT_ORG_TYPE_LINEAR.WAREHOUSE).toBe('RETAILER');
    expect(NEXT_ORG_TYPE_LINEAR.RETAILER).toBeNull();
  });

  it('extracts QR payloads from raw strings, full URLs, query strings, and encoded segments', () => {
    expect(extractQrPayload('  ')).toBe('');
    expect(extractQrPayload('abc.def')).toBe('abc.def');
    expect(extractQrPayload('http://localhost:3000/v/abc.def')).toBe('abc.def');
    expect(extractQrPayload('https://app.example/v/abc%2Bdef?utm=scan#top')).toBe('abc+def');
    expect(extractQrPayload('http://localhost:3000/v/not-a-valid-payload')).toBe(
      'not-a-valid-payload',
    );
  });

  it('evaluates expiry and expiring-soon windows accurately', () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const soon = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const far = new Date(Date.now() + 90 * 86_400_000).toISOString();

    expect(isExpired(past)).toBe(true);
    expect(isExpired(soon)).toBe(false);
    expect(isExpiringSoon(soon, 30)).toBe(true);
    expect(isExpiringSoon(far, 30)).toBe(false);
    expect(isExpiringSoon(past, 30)).toBe(false);
  });

  it('formats dates, hashes, countries, stages, and idempotency keys safely', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('invalid-date')).toBe('—');
    expect(formatDate('2026-01-10T08:00:00.000Z')).toContain('2026');

    expect(truncateHash('0123456789abcdef0123456789abcdef', 8, 6)).toBe('01234567…abcdef');
    expect(truncateHash('short', 8, 6)).toBe('short');

    expect(formatCountry('in')).toContain('IN');
    expect(formatCountry(null)).toBe('—');

    expect(getStageLabel('AT_RETAILER')).toBe('At Retailer');
    expect(getStageLabel('RECALLED')).toContain('Recalled');
    expect(getStageLabel(null)).toBe('Unknown Stage');

    const k1 = makeIdempotencyKey();
    const k2 = makeIdempotencyKey();
    expect(k1.length).toBeGreaterThan(10);
    expect(k1).not.toBe(k2);
  });
});
