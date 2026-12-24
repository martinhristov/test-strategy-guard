import { TestBed } from '@angular/core/testing';
import { provideRouter, UrlTree, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import { authGuard } from './auth.guard';

const run = () =>
  TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

describe('authGuard', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));
  afterEach(() => localStorage.clear());

  it('allows signed-in users', () => {
    localStorage.setItem('token', 'abc');
    expect(run()).toBe(true);
  });

  it('redirects anonymous users to /login', () => {
    expect(run()).toBeInstanceOf(UrlTree);
  });
});
