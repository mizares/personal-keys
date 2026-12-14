import { describe, expect, it } from 'vitest';
import { STANDARD_ICON_COUNT, standardIcon } from '../src/core/icons';

describe('standardIcon', () => {
  it('tiene 69 iconos', () => {
    expect(STANDARD_ICON_COUNT).toBe(69);
  });

  it.each([
    [0, 'Key'],
    [38, 'DriveWindows'],
    [39, 'Clock'],
    [68, 'BlackBerry'],
  ])('índice %i → %s', (index, name) => {
    expect(standardIcon(index)).toEqual({ kind: 'standard', index, name });
  });

  it.each([69, -1, 1.5, NaN])('índice inválido %s → Key', (index) => {
    expect(standardIcon(index)).toEqual({ kind: 'standard', index: 0, name: 'Key' });
  });
});
