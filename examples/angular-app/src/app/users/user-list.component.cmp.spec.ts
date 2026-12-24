import { render, screen } from '@testing-library/angular';
import { of } from 'rxjs';
import { UserListComponent } from './user-list.component';
import { UserService } from './user.service';

// Component test: the service is replaced with a stub; no HTTP client is provided.
describe('UserListComponent', () => {
  it('renders a card per user', async () => {
    await render(UserListComponent, {
      providers: [{ provide: UserService, useValue: { list: () => of([{ id: '1', firstName: 'Ada', lastName: 'Lovelace' }]) } }],
    });
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
  });

  it('shows an empty state', async () => {
    await render(UserListComponent, { providers: [{ provide: UserService, useValue: { list: () => of([]) } }] });
    expect(screen.getByText('No users yet.')).toBeTruthy();
  });
});
