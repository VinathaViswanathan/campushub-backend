import { describe, expect, it } from '@jest/globals';
import { isUnsafeKey, stripUnsafeKeys } from '../sanitize';

describe('stripUnsafeKeys', () => {
  it('removes operator, dotted, and prototype keys at any depth and keeps safe data', () => {
    const input = JSON.parse(
      '{"userId": {"$ne": null}, "a.b": 1, "__proto__": {"x": 1}, "list": [{"$gt": 1, "ok": 2}], "keep": "yes"}',
    ) as unknown;
    expect(stripUnsafeKeys(input)).toEqual({ userId: {}, list: [{ ok: 2 }], keep: 'yes' });
  });

  it('leaves primitives alone', () => {
    expect(stripUnsafeKeys('text')).toBe('text');
    expect(stripUnsafeKeys(42)).toBe(42);
    expect(stripUnsafeKeys(null)).toBeNull();
  });

  it('drops anything nested deeper than the limit', () => {
    let deep: unknown = 'bottom';
    for (let i = 0; i < 15; i += 1) deep = { next: deep };
    expect(JSON.stringify(stripUnsafeKeys(deep))).not.toContain('bottom');
  });
});

describe('isUnsafeKey', () => {
  it.each(['$where', 'type[$ne]', 'a.b', '__proto__', 'constructor', 'prototype'])('flags %p', (k) =>
    expect(isUnsafeKey(k)).toBe(true));
  it.each(['userId', 'startTime', 'type'])('allows %p', (k) => expect(isUnsafeKey(k)).toBe(false));
});
