import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { Repository } from 'typeorm';
import { AuthTokenResponseDto } from './dto/auth-token-response.dto';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { AuthUser } from './entities/auth-user.entity';
import { JwtPayload } from './jwt-payload.interface';

@Injectable()
export class AuthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
    @InjectRepository(AuthUser)
    private readonly authUsersRepository: Repository<AuthUser>,
  ) {}

  async signup(signupDto: SignupDto): Promise<AuthTokenResponseDto> {
    const normalizedEmail = signupDto.email.toLowerCase();

    const existingUser = await this.authUsersRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = this.hashPassword(signupDto.password);

    const createdUser = this.authUsersRepository.create({
      email: normalizedEmail,
      passwordHash,
    });

    await this.authUsersRepository.save(createdUser);

    return this.issueToken(createdUser.id, createdUser.email);
  }

  async login(loginDto: LoginDto): Promise<AuthTokenResponseDto> {
    const normalizedEmail = loginDto.email.toLowerCase();

    const dbUser = await this.authUsersRepository.findOne({
      where: { email: normalizedEmail },
    });

    if (dbUser) {
      const isDbUserValid = this.verifyPassword(
        loginDto.password,
        dbUser.passwordHash,
      );

      if (!isDbUserValid) {
        throw new UnauthorizedException('Invalid credentials');
      }

      return this.issueToken(dbUser.id, dbUser.email);
    }

    const adminEmail = this.configService.get<string>('AUTH_ADMIN_EMAIL');
    const adminPassword = this.configService.get<string>('AUTH_ADMIN_PASSWORD');

    if (!adminEmail || !adminPassword) {
      throw new UnauthorizedException('Authentication is not configured');
    }

    const isEnvAdminValid =
      normalizedEmail === adminEmail.toLowerCase() &&
      loginDto.password === adminPassword;

    if (!isEnvAdminValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issueToken(adminEmail, adminEmail);
  }

  private async issueToken(
    sub: string,
    email: string,
  ): Promise<AuthTokenResponseDto> {
    const payload: JwtPayload = { sub, email };
    const expiresIn = this.configService.get<string>('JWT_EXPIRES_IN') ?? '15m';
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresInSeconds: this.parseExpiresToSeconds(expiresIn),
    };
  }

  private hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
  }

  private verifyPassword(password: string, storedHash: string): boolean {
    const [salt, hash] = storedHash.split(':');

    if (!salt || !hash) {
      return false;
    }

    const computedHash = scryptSync(password, salt, 64);
    const storedHashBuffer = Buffer.from(hash, 'hex');

    if (computedHash.length !== storedHashBuffer.length) {
      return false;
    }

    return timingSafeEqual(computedHash, storedHashBuffer);
  }

  private parseExpiresToSeconds(value: string): number {
    if (/^\d+$/.test(value)) {
      return Number(value);
    }

    const match = value.match(/^(\d+)([smhd])$/i);
    if (!match) {
      return 900;
    }

    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();

    switch (unit) {
      case 's':
        return amount;
      case 'm':
        return amount * 60;
      case 'h':
        return amount * 60 * 60;
      case 'd':
        return amount * 60 * 60 * 24;
      default:
        return 900;
    }
  }
}