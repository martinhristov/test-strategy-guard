import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { UserCardComponent } from './user-card.component';
import { UserService } from './user.service';

@Component({
  selector: 'app-user-list',
  imports: [UserCardComponent],
  template: `
    @for (user of users(); track user.id) {
      <app-user-card [user]="user" />
    } @empty {
      <p>No users yet.</p>
    }
  `,
})
export class UserListComponent {
  protected readonly users = toSignal(inject(UserService).list(), { initialValue: [] });
}
