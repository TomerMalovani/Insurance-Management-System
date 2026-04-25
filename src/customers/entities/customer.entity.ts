import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Policy } from '../../policies/entities/policy.entity';

export enum CustomerStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

@Entity('customers')
@Unique('UQ_CUSTOMERS_EMAIL', ['email'])
@Unique('UQ_CUSTOMERS_NATIONAL_ID', ['nationalId'])
export class Customer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 100 })
  firstName!: string;

  @Column({ length: 100 })
  lastName!: string;

  @Column({ length: 255 })
  email!: string;

  @Column({ type: 'nvarchar', length: 30, nullable: true })
  phone?: string;

  @Column({ type: 'date' })
  dateOfBirth!: string;

  @Column({ length: 50 })
  nationalId!: string;

  @Column({ type: 'nvarchar', length: 500, nullable: true })
  address?: string;

  @Column({
    type: 'simple-enum',
    enum: CustomerStatus,
    default: CustomerStatus.ACTIVE,
  })
  status!: CustomerStatus;

  @OneToMany(() => Policy, (policy: Policy) => policy.customer)
  policies!: Policy[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
