import { describe, expect, it } from '@jest/globals';
import { analyzeText, sanitizeExtractedText } from '../analyzer/analyzerService.js';

describe('analyzerService', () => {
  it('sanitizeExtractedText strips tags and control chars', () => {
    const input = '\u0000<div>Hello</div>\nWorld\t';
    expect(sanitizeExtractedText(input)).toBe('Hello World');
  });

  it('analyzeText scores matches and returns missing keywords', () => {
    const result = analyzeText({
      professionId: 'developer-mern',
      extractedText: 'React Node Express MongoDB API GitHub deploy project',
      parseWarnings: [],
      fileMeta: { pages: 2 },
    });

    expect(result.profession).toBe('developer-mern');
    expect(result.score).toBeGreaterThan(0);
    expect(Array.isArray(result.matchedKeywords)).toBe(true);
    expect(Array.isArray(result.missingKeywords)).toBe(true);
    expect(result.matchedKeywords.some((k) => k.keyword === 'React')).toBe(true);
  });

  it('analyzeText rejects invalid profession', () => {
    expect(() =>
      analyzeText({
        professionId: 'not-a-profession',
        extractedText: 'anything',
      })
    ).toThrow('Invalid profession');
  });
});

