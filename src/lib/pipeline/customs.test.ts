import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { competitorQueries, domainMatches, emailsIn, quoteInText, sameAddress, sameRegisterPlace, titleRank, usState } from './run';
import { monthLabel, parseCanadaReport, ukCandidates, ukScore, type UkImportRow } from './registers';
import { formatDate, fitScore, looksLikeBuyer, monthsSince, parseTradePage, productClaim, productMatch, productMatcher, productProof } from './customs';

const fixture = (name: string) => readFileSync(path.join(__dirname, '__fixtures__', name), 'utf8');

describe('parseTradePage', () => {
  it('reads the customers of a supplier page', () => {
    const page = parseTradePage(fixture('supplier.md'), 'company');
    expect(page.name).toBe('Jasmine Towels');
    expect(page.totalShipments).toBe(1109);
    expect(page.lastShipment).toBe('12/07/2026');
    expect(page.rows[0]).toEqual({
      name: 'American Dawn',
      path: '/company/american-dawn',
      country: 'United States of America',
      shipments: 812,
    });
    expect(page.rows.map((r) => r.name)).toContain('Jay Franco And Sons');
    expect(page.rows.length).toBeGreaterThanOrEqual(7);
  });

  it('reads the suppliers of a company page', () => {
    const page = parseTradePage(fixture('company.md'), 'supplier');
    expect(page.name).toBe('American Dawn');
    expect(page.address).toContain('Compton');
    expect(page.totalShipments).toBe(11220);
    expect(page.rows[0]).toEqual({
      name: 'United Towel Exporters',
      path: '/supplier/united-towel-exporters',
      country: 'Pakistan',
      shipments: 2976,
    });
  });

  it('reads product lines and matches them to the exporter products', () => {
    const page = parseTradePage(fixture('company.md'), 'supplier');
    expect(page.products[0]).toMatchObject({ code: '6304.92.00.00', shipments: 172, sample: 'Cotton White Towels' });
    const m = productMatcher(['terry towels', 'bathrobes']);
    const { lines, share } = productMatch(page, m);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(share).toBeGreaterThan(0.2);
    expect(productProof(lines[0], m)).toBe('Cotton White Towels');
    expect(m.any.test('polyester material')).toBe(false);
    expect(m.any.test('Dyed Terry Hand Towels')).toBe(true);
    expect(m.primary.test('linen, of terry toweling')).toBe(true);
    // A broad tariff heading that merely lists bathrobes is not proof of the main product.
    const underwear = { code: '6107', description: 'underpants, pajamas, bathrobes, knitted', shipments: 5, sample: 'Boxer briefs' };
    expect(productMatch({ ...page, products: [underwear] }, m).lines).toEqual([]);
  });

  it('claims the full product name only when a shipment line has every word', () => {
    const m = productMatcher(['terry towels']);
    const line = (sample: string) => ({ code: '6302', description: '', shipments: 1, sample });
    expect(productClaim([line('100% Cotton Terry Towels Hs Code 6302.60')], ['terry towels'], m)).toBe('terry towels');
    expect(productClaim([line('Microfiber Towel Wash Brush')], ['terry towels'], m)).toBe('towels');
    expect(productClaim([], ['terry towels'], m)).toBeNull();
  });

  it('ignores the recent-shipments table, where the number is a weight', () => {
    const md = fixture('supplier.md');
    const page = parseTradePage(md, 'company');
    const total = page.totalShipments ?? 0;
    expect(page.rows.every((r) => r.shipments <= total)).toBe(true);
  });

  it('falls back to the heading when the title line is missing', () => {
    const md = fixture('supplier.md').split('\n').slice(1).join('\n');
    expect(parseTradePage(md, 'company').name).toBe('Jasmine Towels');
  });

  it('returns no rows for an unrelated page', () => {
    expect(parseTradePage('Just a moment...\n\nChecking your browser', 'company').rows).toEqual([]);
  });
});

describe('scoring', () => {
  const now = new Date(2026, 11, 12);
  const base = { url: 'u', address: null, totalShipments: 100, topSuppliers: [] };

  it('ranks a recent, repeat buyer from two competitors above a stale one-off', () => {
    const strong = fitScore(
      {
        ...base,
        lastShipment: '12/07/2026',
        importsFromHome: true,
        matchedSuppliers: [
          { name: 'A', country: 'India', shipments: 812, url: 'a' },
          { name: 'B', country: 'Pakistan', shipments: 90, url: 'b' },
        ],
      },
      true,
      now,
    );
    const weak = fitScore(
      {
        ...base,
        lastShipment: '03/01/2019',
        importsFromHome: false,
        matchedSuppliers: [{ name: 'A', country: 'India', shipments: 1, url: 'a' }],
      },
      false,
      now,
    );
    expect(strong).toBe(99); // 30 + 24 + 10 + 15 + 10 + 10
    expect(weak).toBe(22); // 30 + 2 - 10 (stale)
  });

  it('measures recency', () => {
    expect(monthsSince('12/07/2026', now)).toBeLessThan(1);
    expect(monthsSince(null, now)).toBe(Infinity);
    expect(formatDate('12/07/2026')).toBe('7 Dec 2026');
  });

  it('drops freight forwarders', () => {
    expect(looksLikeBuyer('Expeditors International')).toBe(false);
    expect(looksLikeBuyer('Global Freight Forwarding')).toBe(false);
    expect(looksLikeBuyer('American Dawn')).toBe(true);
  });
});

describe('guards against wrong matches', () => {
  it('accepts a website only when the domain is the company name', () => {
    expect(domainMatches('American Dawn', 'https://americandawn.com/contact')).toBe(true);
    expect(domainMatches('Kassatex', 'https://kassatex.com')).toBe(true);
    expect(domainMatches('Macy S Merchandising Group', 'https://macysinc.com')).toBe(true);
    expect(domainMatches('Monarch Brands', 'https://themonarchgroup.com')).toBe(false);
    expect(domainMatches('Dillards Inc', 'https://tripadvisor.com')).toBe(false);
  });

  it('rejects a namesake company abroad unless the postal code matches', () => {
    expect(sameAddress('401 W Artesia Blvd, Los Angeles, CA, 90220, US', null)).toBe(true);
    expect(usState('4625 E 49TH ST, VERNON, California, 90058, US')).toBe('ca');
    expect(usState('710 Union St 586-948, Montebello, Ca 90640, Us')).toBe('ca');
    expect(usState('906 Hillcrest Drive North Sulphur Springs Tx-75482 - Usa')).toBe('tx');
    // State names inside street and city names do not count.
    expect(usState('1200 Washington Ave, Houston, TX, 77002, US')).toBe('tx');
    expect(usState('200 N Michigan Ave, Chicago, IL 60611')).toBe('il');
    expect(usState('Kansas City, MO 64105')).toBe('mo');
    expect(usState('Delaware County, PA')).toBe('pa');
    expect(usState('Washington, DC 20001')).toBe('dc');
    expect(usState('123 Oak Dr, 75201 Dallas, TX')).toBe('tx');
    expect(usState('Seattle, Washington, United States')).toBe('wa');
    expect(usState('Los Angeles, United States')).toBe(null);
    // A US company with no state cannot be tied to the record.
    expect(sameAddress('Chicago, US', '2239 Rocky Hollow Ln , Katy, Tx 77450, Us')).toBe(false);
    // Same name, same state: accepted. Same name, other state: a namesake.
    expect(sameAddress('4625 E 49TH ST, VERNON, California, 90058, US', '710 Union St 586-948, Montebello, Ca 90640, Us')).toBe(true);
    expect(sameAddress('5356 N Lincoln Ave, Chicago, Illinois, 60625, US', '2239 Rocky Hollow Ln , Katy, Tx 77450, Us')).toBe(false);
    expect(sameAddress('Hong Kong, HK', '11350 Norcom Road, Philadelphia, PA 19154')).toBe(false);
    // The same 5-digit code alone is not enough: Italy and Germany use 5 digits too.
    expect(sameAddress('Via Roma 12, Torino, 15033, IT', '900 Main St, Donora, Pa 15033, Us')).toBe(false);
    expect(sameAddress('PIAZZA INDUSTRIA 7/8, CASALE MONFERRATO, Al, 15033, IT', '7 8Th St, Donora, Pa 15033, Us')).toBe(true);
  });

  it('ranks purchasing staff above owners, and drops sales and warehouse roles', () => {
    expect(titleRank('Purchasing Import Clerk')).toBe(0);
    expect(titleRank('Founder')).toBe(1);
    expect(titleRank('Director of Product Development')).toBe(2);
    expect(titleRank('vp sales')).toBe(-1);
    expect(titleRank('Warehouse Manager')).toBe(-1);
  });

  it('keeps only real emails and only quotes that are on the page', () => {
    expect(emailsIn('Write to Sales@Example-Co.com or logo@2x.png, hi@sentry.io')).toEqual(['sales@example-co.com']);
    expect(quoteInText('Bath towels, hand towels & washcloths', 'We sell bath towels, hand towels &amp; washcloths.')).toBe(false);
    expect(quoteInText('High-absorbency bath towels', 'Our high absorbency bath towels are ...')).toBe(true);
  });
});

describe('competitorQueries', () => {
  it('searches the exporter\'s own country and the countries named for its product', () => {
    const q = competitorQueries({ searchTerms: ['area rugs', 'carpets'], country: 'Egypt', competitorCountries: ['India', 'Turkey', 'Egypt', 'China'] });
    expect(q).toEqual([
      'site:importyeti.com/supplier area rugs',
      'site:importyeti.com/supplier area rugs egypt',
      'site:importyeti.com/supplier area rugs india',
      'site:importyeti.com/supplier area rugs turkey',
      'site:importyeti.com/supplier area rugs china',
      'site:importyeti.com/supplier carpets egypt',
      'site:importyeti.com/supplier carpets india',
    ]);
  });
  it('still searches when no country is known', () => {
    expect(competitorQueries({ searchTerms: ['cashew nuts', 'pepper'], country: '' })).toEqual([
      'site:importyeti.com/supplier cashew nuts',
      'site:importyeti.com/supplier pepper',
    ]);
  });
});

describe('importer registers (UK, Canada)', () => {
  const trader = (id: number, name: string) => ({ TraderId: id, CompanyName: name, Address1: 'UNIT 4', Address2: 'MILL ROAD', Address3: 'OLDHAM', PostCode: 'OL8 3EJ' });
  const row = (id: number, name: string, month: number): UkImportRow => ({ TraderId: id, CommodityId: 63026000, MonthId: month, Trader: trader(id, name) });

  it('ranks UK importers by how many months they imported the product', () => {
    const overseas: UkImportRow = { TraderId: 3, CommodityId: 63026000, MonthId: 202610, Trader: { TraderId: 3, CompanyName: 'FAR AWAY BV', Address1: 'HM REVENUE AND CUSTOMS', Address2: 'RUBY HOUSE', PostCode: 'AB10 1ZP' } };
    const rows = [row(1, 'ONE OFF LTD', 202608), row(2, 'REGULAR LINENS LTD', 202608), row(2, 'REGULAR LINENS LTD', 202609), row(2, 'REGULAR LINENS LTD', 202610), overseas];
    const { period, latest, traders } = ukCandidates(rows);
    expect(period).toBe(3);
    expect(latest).toBe(202610);
    expect(traders[0]).toMatchObject({ name: 'Regular Linens Ltd', months: 3, lastMonth: 202610, address: 'Unit 4, Mill Road, Oldham, OL8 3EJ', localities: ['Mill Road', 'Oldham'] });
    expect(traders[1]).toMatchObject({ name: 'One Off Ltd', months: 1 });
    // A firm registered care of HMRC has no UK address and is left out.
    expect(traders.length).toBe(2);
    expect(monthLabel(202610)).toBe('Oct 2026');
  });

  it('scores a regular specialist above a supermarket that also imports the product', () => {
    const specialist = ukScore({ months: 11, period: 11, recent: true, sameLines: 5, allLines: 10 });
    const supermarket = ukScore({ months: 11, period: 11, recent: true, sameLines: 9, allLines: 378 });
    expect(specialist).toBe(80);
    expect(supermarket).toBe(60);
    expect(ukScore({ months: 2, period: 11, recent: false, sameLines: 0, allLines: 0 })).toBe(34);
  });

  it('reads the Canadian list of major importers', () => {
    const report = parseCanadaReport(fixture('canada.md'), '630260');
    expect(report.year).toBe(2024);
    expect(report.product).toMatch(/^toilet and kitchen linen, of terry towelling/);
    expect(report.share).toEqual({ companies: 23, percent: 80.36 });
    expect(report.importers.length).toBe(19);
    expect(report.importers[0]).toEqual({ name: 'BOUTIQUE LINEN CHEST', city: 'Laval', province: 'Quebec', postcode: 'H7L 5X8' });
  });

  it('ties a People Search company to a register entry only in the same country and place', () => {
    const uk = { address: 'Unit 4, Mill Road, Oldham, OL8 3EJ', localities: ['Mill Road', 'Oldham'], countryCode: 'GB' };
    expect(sameRegisterPlace('Bell Mill, Oldham, England, OL8 3EJ, GB', uk)).toBe(true);
    expect(sameRegisterPlace('1 High Street, Oldham, England, GB', uk)).toBe(true);
    expect(sameRegisterPlace('1 High Street, Leeds, England, LS1 4AP, GB', uk)).toBe(false);
    expect(sameRegisterPlace('Oldham Road, Austin, TX, 78701, US', uk)).toBe(false);
  });
});
