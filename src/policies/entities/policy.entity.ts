import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Customer } from '../../customers/entities/customer.entity';

export enum PolicyType {
  CAR = 'CAR',
  HEALTH = 'HEALTH',
  LIFE = 'LIFE',
  HOME = 'HOME',
  TRAVEL = 'TRAVEL',
}

export enum PolicyStatus {
  ACTIVE = 'ACTIVE',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

@Entity('policies')
@Unique('UQ_POLICIES_POLICY_NUMBER', ['policyNumber'])
export class Policy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 50 })
  policyNumber!: string;

  @Column({
    type: 'simple-enum',
    enum: PolicyType,
  })
  type!: PolicyType;

  @Column({
    type: 'simple-enum',
    enum: PolicyStatus,
    default: PolicyStatus.ACTIVE,
  })
  status!: PolicyStatus;

  @Column({ type: 'date' })
  startDate!: string;

  @Column({ type: 'date' })
  endDate!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  premiumAmount!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  coverageAmount!: string;

  @Column({ type: 'uuid' })
  customerId!: string;

  @ManyToOne(() => Customer, (customer) => customer.policies, {
    onDelete: 'NO ACTION',
  })
  @JoinColumn({ name: 'customerId' })
  customer!: Customer;

  @Column({ type: 'datetime2', nullable: true })
  cancelledAt?: Date;

  @Column({ type: 'nvarchar', length: 500, nullable: true })
  cancellationReason?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
