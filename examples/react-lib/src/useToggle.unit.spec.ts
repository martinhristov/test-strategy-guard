import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useToggle } from './useToggle';

// Hooks are logic: tested with renderHook, without rendering UI.
describe('useToggle', () => {
  it('flips the value and returns it', () => {
    const { result } = renderHook(() => useToggle(false));
    let next: boolean | undefined;
    act(() => {
      next = result.current[1]();
    });
    expect(next).toBe(true);
    expect(result.current[0]).toBe(true);
  });
});
