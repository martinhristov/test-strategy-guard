import { provideHttpClient } from '@angular/common/http';
import { render, screen } from '@testing-library/angular';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { UserListComponent } from '../users/user-list.component';

// Integration test: real components and services; only the HTTP boundary is mocked.
const server = setupServer(
  http.get('*/api/users', () => HttpResponse.json([{ id: '1', firstName: 'Grace', lastName: 'Hopper' }])),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('users page', () => {
  it('loads users through the real service and renders them', async () => {
    await render(UserListComponent, { providers: [provideHttpClient()] });
    expect(await screen.findByText('Grace Hopper')).toBeTruthy();
  });
});
