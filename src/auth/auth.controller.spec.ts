import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: { signup: jest.Mock; login: jest.Mock };

  beforeEach(async () => {
    authService = {
      signup: jest.fn().mockResolvedValue({
        accessToken: 'signup-token',
        tokenType: 'Bearer',
        expiresInSeconds: 900,
      }),
      login: jest.fn().mockResolvedValue({
        accessToken: 'login-token',
        tokenType: 'Bearer',
        expiresInSeconds: 900,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('delegates signup to service', async () => {
    const payload = {
      email: 'agent@example.com',
      password: 'StrongPass123!',
    };

    const result = await controller.signup(payload);

    expect(authService.signup).toHaveBeenCalledWith(payload);
    expect(result.accessToken).toBe('signup-token');
  });

  it('delegates login to service', async () => {
    const payload = {
      email: 'agent@example.com',
      password: 'StrongPass123!',
    };

    const result = await controller.login(payload);

    expect(authService.login).toHaveBeenCalledWith(payload);
    expect(result.accessToken).toBe('login-token');
  });
});