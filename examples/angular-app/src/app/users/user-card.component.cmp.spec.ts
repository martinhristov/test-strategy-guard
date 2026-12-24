import { render, screen } from '@testing-library/angular';
import { UserCardComponent } from './user-card.component';

describe('UserCardComponent', () => {
  it('shows the full name', async () => {
    await render(UserCardComponent, {
      inputs: { user: { id: '1', firstName: 'Ada', lastName: 'Lovelace' } },
    });
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
  });
});
