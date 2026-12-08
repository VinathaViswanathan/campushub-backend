import { describe, expect, it } from '@jest/globals';
import { parseOrigins } from '../index';

describe('parseOrigins (CLIENT_ORIGIN)', () => {
  it('returns [] when unset or blank', () => {
    expect(parseOrigins(undefined)).toEqual([]);
    expect(parseOrigins('  ')).toEqual([]);
  });

  it('normalizes a comma-separated list to bare origins', () => {
    expect(parseOrigins('https://a.example.com/, http://localhost:3000 ,https://b.example.com/path')).toEqual([
      'https://a.example.com',
      'http://localhost:3000',
      'https://b.example.com',
    ]);
  });

  it.each(['not a url', 'ftp://files.example.com'])('rejects %p', (raw) => {
    expect(() => parseOrigins(raw)).toThrow('CLIENT_ORIGIN');
  });
});
