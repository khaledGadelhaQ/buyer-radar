import { describe, expect, it } from 'vitest';
import { csvCell, leadsToCsv } from './csv';
import type { Lead } from './types';

describe('csvCell', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('defuses formula cells', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(csvCell(87)).toBe('87');
  });
});

describe('leadsToCsv', () => {
  it('writes one row per lead with joined multi-value cells', () => {
    const lead: Lead = {
      id: 'a.example',
      url: 'https://a.example',
      company: 'A, Inc.',
      country: 'United States',
      buyerType: 'importer',
      sells: 'Towels',
      fitScore: 90,
      reasons: ['r1', 'r2'],
      evidence: [{ quote: 'We import towels', url: 'https://a.example/about' }],
      foundVia: 'q',
      customs: {
        url: 'https://records.example/a',
        address: null,
        totalShipments: 40,
        lastShipment: '2026-11-01',
        matchedSuppliers: [{ name: 'Rival Mills (sample)', country: 'Pakistan', shipments: 12, url: 'https://records.example/s' }],
        topSuppliers: [],
        importsFromPakistan: true,
      },
      contact: { emails: ['x@a.example', 'y@a.example'], phones: [], socials: [], contactPage: null },
      people: [{ name: 'Pat Example', title: 'Buyer', linkedinUrl: 'https://linkedin.example/in/pat', location: null }],
      draft: { subject: 'Hello', body: 'Hi,\nthere' },
    };
    const lines = leadsToCsv([lead]).split('\r\n');
    expect(lines[0]).toMatch(/^rank,company,url,/);
    expect(lines[1]).toBe(
      '1,"A, Inc.",https://a.example,United States,importer,90,Towels,"r1\nr2","""We import towels"" (https://a.example/about)",Rival Mills (sample): 12 shipments,40,2026-11-01,yes,https://records.example/a,x@a.example; y@a.example,"Pat Example, Buyer (https://linkedin.example/in/pat)",Hello,"Hi,\nthere"',
    );
  });
});
