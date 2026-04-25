import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';

const ormImports =
  process.env.NODE_ENV === 'test'
    ? []
    : [
        TypeOrmModule.forRootAsync({
          inject: [ConfigService],
          useFactory: (configService: ConfigService): TypeOrmModuleOptions => ({
            type: 'mssql',
            host: configService.get<string>('DB_HOST', 'localhost'),
            port: Number(configService.get<string>('DB_PORT', '1433')),
            username: configService.get<string>('DB_USERNAME', 'sa'),
            password: configService.get<string>(
              'DB_PASSWORD',
              'StrongP@ssw0rd123',
            ),
            database: configService.get<string>('DB_NAME', 'insurance_db'),
            autoLoadEntities: true,
            synchronize: true,
            options: {
              encrypt: false,
              trustServerCertificate: true,
            },
          }),
        }),
      ];

@Module({
  imports: ormImports,
})
export class DatabaseModule {}
