import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PolicyType } from '../entities/policy.entity';

export class CreatePolicyDto {
  @ApiProperty({ example: 'POL-2026-0001' })
  @IsString()
  @MaxLength(50)
  policyNumber!: string;

  @ApiProperty({ enum: PolicyType, example: PolicyType.CAR })
  @IsEnum(PolicyType)
  type!: PolicyType;

  @ApiProperty({ example: '2026-05-01' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2027-05-01' })
  @IsDateString()
  endDate!: string;

  @ApiProperty({ example: 250.5, minimum: 0.01 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  premiumAmount!: number;

  @ApiProperty({ example: 15000, minimum: 0.01 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  coverageAmount!: number;
}
