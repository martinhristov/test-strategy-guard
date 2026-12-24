import { describe, expect, it } from 'vitest';
import { classifyAngular } from '../src/index.js';

const kinds = (source: string) => classifyAngular('/src/x.ts', source).map((c) => [c.kind, c.name]);

describe('classifyAngular', () => {
  it('classifies components and directives as ui', () => {
    expect(kinds(`@Component({ selector: 'a' }) export class A {}\n@Directive({}) export class B {}`)).toEqual([['ui', 'A, B']]);
  });

  it('classifies services and pipes as logic', () => {
    expect(kinds(`@Injectable({ providedIn: 'root' }) export class S {}`)).toEqual([['logic', 'S']]);
    expect(kinds(`@Pipe({ name: 'p' }) export class P {}`)).toEqual([['logic', 'P']]);
  });

  it('classifies functional guards, interceptors and signal stores as logic', () => {
    expect(kinds(`export const authGuard: CanActivateFn = () => true;`)).toEqual([['logic', 'authGuard']]);
    expect(kinds(`export const tokenInterceptor = (req, next) => next(req);`)).toEqual([['logic', 'tokenInterceptor']]);
    expect(kinds(`export const UserStore = signalStore(withState({}));`)).toEqual([['logic', 'UserStore']]);
  });

  it('classifies exported functions as util', () => {
    expect(kinds(`export function a() {}\nexport const b = () => 1;\nconst c = () => 2;`)).toEqual([['util', 'a, b']]);
  });

  it('does not treat helpers in a component file as utilities', () => {
    expect(kinds(`export const helper = () => 1;\n@Component({}) export class C {}`)).toEqual([['ui', 'C']]);
  });

  it('ignores files with only types, constants or modules', () => {
    expect(kinds(`export interface User { id: string }\nexport const MAX = 3;`)).toEqual([]);
    expect(kinds(`@NgModule({}) export class M {}`)).toEqual([]);
  });
});
