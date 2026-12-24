import { formatName } from './format-name';

describe('formatName', () => {
  it('joins first and last name', () => {
    expect(formatName({ firstName: 'Ada', lastName: 'Lovelace' })).toBe('Ada Lovelace');
  });

  it('skips empty parts', () => {
    expect(formatName({ firstName: 'Ada', lastName: '' })).toBe('Ada');
  });
});
