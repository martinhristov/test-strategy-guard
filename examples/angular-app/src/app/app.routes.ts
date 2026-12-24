import type { Routes } from '@angular/router';
import { authGuard } from './auth/auth.guard';
import { UserListComponent } from './users/user-list.component';

export const routes: Routes = [{ path: '', component: UserListComponent, canActivate: [authGuard] }];
