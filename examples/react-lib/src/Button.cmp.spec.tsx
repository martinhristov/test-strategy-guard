import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('applies the variant class', () => {
    render(<Button variant="secondary">Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' }).className).toContain('btn-secondary');
  });
});
