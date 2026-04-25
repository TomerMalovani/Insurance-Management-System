import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthService } from './auth.service';
import { AuthUser } from './entities/auth-user.entity';

type MockRepository<T extends object = object> = Partial<
  Record<keyof Repository<T>, jest.Mock>
>;

const createRepositoryMock = <T extends object>(): MockRepository<T> => ({
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
});

describe('AuthService', () => {
  let service: AuthService;
  let authUsersRepository: MockRepository<AuthUser>;
  let usersStore: AuthUser[];

  beforeEach(async () => {
    usersStore = [];
    authUsersRepository = createRepositoryMock<AuthUser>();

    authUsersRepository.findOne!.mockImplementation((options) => {
      const opts = options as { where?: { email?: string } } | undefined;
      const email = opts?.where?.email;

      if (!email) {
        return Promise.resolve(null);
      }

      return Promise.resolve(
        usersStore.find((user) => user.email === email) ?? null,
      );
    });

    authUsersRepository.create!.mockImplementation((payload) => {
      const input = payload as Partial<AuthUser>;
      return {
        id: input.id ?? `u-${usersStore.length + 1}`,
        email: input.email ?? '',
        passwordHash: input.passwordHash ?? '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    });

    authUsersRepository.save!.mockImplementation((payload) => {
      const user = payload as AuthUser;
      const existingIndex = usersStore.findIndex((item) => item.id === user.id);

      if (existingIndex >= 0) {
        usersStore[existingIndex] = user;
      } else {
        usersStore.push(user);
      }

      return Promise.resolve(user);
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(AuthUser),
          useValue: authUsersRepository,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'JWT_EXPIRES_IN') {
                return '15m';
              }

              if (key === 'AUTH_ADMIN_EMAIL') {
                return 'admin@example.com';
              }

              if (key === 'AUTH_ADMIN_PASSWORD') {
                return 'ChangeMe123!';
              }

              return undefined;
            }),
          },
        },
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn().mockResolvedValue('jwt-token'),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('signup creates user and returns token response', async () => {
    const result = await service.signup({
      email: 'Agent@Example.com',
      password: 'StrongPass123!',
    });

    expect(usersStore).toHaveLength(1);
    expect(usersStore[0].email).toBe('agent@example.com');
    expect(usersStore[0].passwordHash).toContain(':');
    expect(result).toEqual({
      accessToken: 'jwt-token',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
  });

  it('signup throws conflict when email already exists', async () => {
    await service.signup({
      email: 'agent@example.com',
      password: 'StrongPass123!',
    });

    await expect(
      service.signup({
        email: 'agent@example.com',
        password: 'AnotherPass123!',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('login succeeds for existing DB user', async () => {
    await service.signup({
      email: 'agent@example.com',
      password: 'StrongPass123!',
    });

    const result = await service.login({
      email: 'agent@example.com',
      password: 'StrongPass123!',
    });

    expect(result.accessToken).toBe('jwt-token');
    expect(result.tokenType).toBe('Bearer');
    expect(result.expiresInSeconds).toBe(900);
  });

  it('login throws unauthorized for invalid DB password', async () => {
    await service.signup({
      email: 'agent@example.com',
      password: 'StrongPass123!',
    });

    await expect(
      service.login({
        email: 'agent@example.com',
        password: 'WrongPass123!',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('login falls back to env admin credentials', async () => {
    const result = await service.login({
      email: 'admin@example.com',
      password: 'ChangeMe123!',
    });

    expect(result).toEqual({
      accessToken: 'jwt-token',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
  });
});