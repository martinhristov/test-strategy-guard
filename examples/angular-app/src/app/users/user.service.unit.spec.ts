import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { UserService } from './user.service';

describe('UserService', () => {
  it('loads users from the API', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const users = firstValueFrom(TestBed.inject(UserService).list());

    TestBed.inject(HttpTestingController)
      .expectOne('/api/users')
      .flush([{ id: '1', firstName: 'Ada', lastName: 'Lovelace' }]);

    expect(await users).toHaveLength(1);
  });
});
