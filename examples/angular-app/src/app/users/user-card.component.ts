import { Component, computed, input } from '@angular/core';
import { formatName } from '../shared/format-name';
import type { User } from './user.service';

@Component({
  selector: 'app-user-card',
  template: '<article class="user-card">{{ name() }}</article>',
})
export class UserCardComponent {
  readonly user = input.required<User>();
  protected readonly name = computed(() => formatName(this.user()));
}
