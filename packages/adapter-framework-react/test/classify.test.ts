import { describe, expect, it } from 'vitest';
import { classifyReact } from '../src/index.js';

const kinds = (source: string, file = '/src/x.tsx') => classifyReact(file, source).map((c) => [c.kind, c.name]);

describe('classifyReact', () => {
  it('classifies components that render JSX as ui', () => {
    expect(kinds(`export function Button() { return <button />; }`)).toEqual([['ui', 'Button']]);
    expect(kinds(`export const Card = ({ title }) => <div>{title}</div>;`)).toEqual([['ui', 'Card']]);
    expect(kinds(`const Page = () => <main />;\nexport default Page;`)).toEqual([['ui', 'Page']]);
    expect(kinds(`export default () => <main />;`)).toEqual([['ui', 'default']]);
  });

  it('classifies memo/forwardRef wrappers and class components as ui', () => {
    expect(kinds(`export const Input = forwardRef((p, ref) => <input ref={ref} />);`)).toEqual([['ui', 'Input']]);
    expect(kinds(`export const Row = React.memo(function Row() { return <tr />; });`)).toEqual([['ui', 'Row']]);
    expect(kinds(`export class Legacy extends React.Component { render() { return <div />; } }`)).toEqual([['ui', 'Legacy']]);
  });

  it('classifies hooks as logic', () => {
    expect(kinds(`export function useToggle() { return [true, () => {}]; }`, '/src/useToggle.ts')).toEqual([['logic', 'useToggle']]);
    expect(kinds(`export const useStore = create(() => ({}));`, '/src/store.ts')).toEqual([['logic', 'useStore']]);
  });

  it('classifies other exported functions as util', () => {
    expect(kinds(`export function clamp(n, a, b) { return Math.min(b, Math.max(a, n)); }`, '/src/clamp.ts')).toEqual([['util', 'clamp']]);
  });

  it('keeps hooks but drops utilities co-located with components', () => {
    expect(kinds(`export const fmt = (s) => s;\nexport function useX() {}\nexport function View() { return <p />; }`)).toEqual([
      ['ui', 'View'],
      ['logic', 'useX'],
    ]);
  });

  it('ignores barrels and constants', () => {
    expect(kinds(`export * from './Button';\nexport const SIZES = ['s', 'm'];`, '/src/index.ts')).toEqual([]);
  });
});
