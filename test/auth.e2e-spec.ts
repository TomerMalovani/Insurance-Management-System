import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { Repository } from 'typeorm';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { AuthUser } from '../src/auth/entities/auth-user.entity';
import { IS_PUBLIC_KEY } from '../src/common/decorators/public.decorator';

type MockRepository<T extends object = object> = Partial<
  Record<keyof Repository<T>, jest.Mock>
>;

const createRepositoryMock = <T extends object>(): MockRepository<T> => ({
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
});

class TestJwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<{ headers?: Record<string, string> }>();
    const authorizationHeader = request.headers?.authorization;

    if (!authorizationHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException();
    }

    return true;
  }
}

describe('AuthController (e2e)', () => {
  let app: INestApplication;
  let usersStore: AuthUser[];
  let authUsersRepository: MockRepository<AuthUser>;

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

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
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

    app = moduleFixture.createNestApplication();
    app.useGlobalGuards(new TestJwtAuthGuard(new Reflector()));
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  it('POST /auth/signup returns 401 without JWT', async () => {
    await request(app.getHttpServer())
      .post('/auth/signup')
      .send({
        email: 'agent@example.com',
        password: 'StrongPass123!',
      })
      .expect(401);
  });

  it('POST /auth/signup creates user with JWT', async () => {
    const loginResponse = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'admin@example.com',
        password: 'ChangeMe123!',
      })
      .expect(200);

    const loginBody = loginResponse.body as { accessToken: string };

    const response = await request(app.getHttpServer())
      .post('/auth/signup')
      .set('Authorization', `Bearer ${loginBody.accessToken}`)
      .send({
        email: 'agent@example.com',
        password: 'StrongPass123!',
      })
      .expect(201);

    expect(response.body).toEqual({
      accessToken: 'jwt-token',
      tokenType: 'Bearer',
      expiresInSeconds: 900,
    });
  });

  it('POST /auth/signup returns 409 for duplicate email when authenticated', async () => {
    const loginResponse = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'admin@example.com',
        password: 'ChangeMe123!',
      })
      .expect(200);

    const loginBody = loginResponse.body as { accessToken: string };

    await request(app.getHttpServer())
      .post('/auth/signup')
      .set('Authorization', `Bearer ${loginBody.accessToken}`)
      .send({
        email: 'agent@example.com',
        password: 'StrongPass123!',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/signup')
      .set('Authorization', `Bearer ${loginBody.accessToken}`)
      .send({
        email: 'agent@example.com',
        password: 'AnotherPass123!',
      })
      .expect(409);
  });

  it('POST /auth/login works after authenticated signup', async () => {
    const loginResponse = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'admin@example.com',
        password: 'ChangeMe123!',
      })
      .expect(200);

    const loginBody = loginResponse.body as { accessToken: string };

    await request(app.getHttpServer())
      .post('/auth/signup')
      .set('Authorization', `Bearer ${loginBody.accessToken}`)
      .send({
        email: 'agent@example.com',
        password: 'StrongPass123!',
      })
      .expect(201);

    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'agent@example.com',
        password: 'StrongPass123!',
      })
      .expect(200);

    const body = response.body as {
      accessToken: string;
      tokenType: string;
      expiresInSeconds: number;
    };

    expect(body.accessToken).toBe('jwt-token');
    expect(body.tokenType).toBe('Bearer');
    expect(body.expiresInSeconds).toBe(900);
  });

  it('POST /auth/signup rejects invalid payload when authenticated', async () => {
    const loginResponse = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'admin@example.com',
        password: 'ChangeMe123!',
      })
      .expect(200);

    const loginBody = loginResponse.body as { accessToken: string };

    await request(app.getHttpServer())
      .post('/auth/signup')
      .set('Authorization', `Bearer ${loginBody.accessToken}`)
      .send({
        email: 'invalid-email',
        password: 'short',
      })
      .expect(400);
  });

  afterEach(async () => {
    await app.close();
  });
});
