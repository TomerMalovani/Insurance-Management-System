import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Customer,
  CustomerStatus,
} from '../customers/entities/customer.entity';
import { Policy, PolicyStatus, PolicyType } from './entities/policy.entity';
import { PoliciesService } from './policies.service';

type MockRepository<T extends object = object> = Partial<
  Record<keyof Repository<T>, jest.Mock>
>;

const createRepositoryMock = <T extends object>(): MockRepository<T> => ({
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
});

describe('PoliciesService', () => {
  let service: PoliciesService;
  let policiesRepository: MockRepository<Policy>;
  let customersRepository: MockRepository<Customer>;

  beforeEach(async () => {
    policiesRepository = createRepositoryMock<Policy>();
    customersRepository = createRepositoryMock<Customer>();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PoliciesService,
        {
          provide: getRepositoryToken(Policy),
          useValue: policiesRepository,
        },
        {
          provide: getRepositoryToken(Customer),
          useValue: customersRepository,
        },
      ],
    }).compile();

    service = module.get<PoliciesService>(PoliciesService);
  });

  it('throws 404 when creating policy for missing customer', async () => {
    customersRepository.findOne?.mockResolvedValue(null);

    await expect(
      service.createForCustomer('missing-id', {
        policyNumber: 'POL-1',
        type: PolicyType.CAR,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        premiumAmount: 100,
        coverageAmount: 1000,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws 409 when creating policy for inactive customer', async () => {
    customersRepository.findOne?.mockResolvedValue({
      id: 'c1',
      status: CustomerStatus.INACTIVE,
    });

    await expect(
      service.createForCustomer('c1', {
        policyNumber: 'POL-1',
        type: PolicyType.CAR,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        premiumAmount: 100,
        coverageAmount: 1000,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws 400 when start date is after end date', async () => {
    customersRepository.findOne?.mockResolvedValue({
      id: 'c1',
      status: CustomerStatus.ACTIVE,
    });
    policiesRepository.findOne?.mockResolvedValue(null);

    await expect(
      service.createForCustomer('c1', {
        policyNumber: 'POL-1',
        type: PolicyType.CAR,
        startDate: '2026-12-31',
        endDate: '2026-01-01',
        premiumAmount: 100,
        coverageAmount: 1000,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws 400 when premium is not greater than 0', async () => {
    customersRepository.findOne?.mockResolvedValue({
      id: 'c1',
      status: CustomerStatus.ACTIVE,
    });
    policiesRepository.findOne?.mockResolvedValue(null);

    await expect(
      service.createForCustomer('c1', {
        policyNumber: 'POL-1',
        type: PolicyType.CAR,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        premiumAmount: 0,
        coverageAmount: 1000,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws 400 when coverage is not greater than premium', async () => {
    customersRepository.findOne?.mockResolvedValue({
      id: 'c1',
      status: CustomerStatus.ACTIVE,
    });
    policiesRepository.findOne?.mockResolvedValue(null);

    await expect(
      service.createForCustomer('c1', {
        policyNumber: 'POL-1',
        type: PolicyType.CAR,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        premiumAmount: 500,
        coverageAmount: 500,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws 409 when policy number already exists', async () => {
    customersRepository.findOne?.mockResolvedValue({
      id: 'c1',
      status: CustomerStatus.ACTIVE,
    });
    policiesRepository.findOne
      ?.mockResolvedValueOnce({ id: 'existing-policy' })
      .mockResolvedValueOnce(null);

    await expect(
      service.createForCustomer('c1', {
        policyNumber: 'POL-1',
        type: PolicyType.CAR,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        premiumAmount: 100,
        coverageAmount: 1000,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws 409 when customer already has active policy of same type', async () => {
    customersRepository.findOne?.mockResolvedValue({
      id: 'c1',
      status: CustomerStatus.ACTIVE,
    });
    policiesRepository.findOne
      ?.mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'existing-policy' });

    await expect(
      service.createForCustomer('c1', {
        policyNumber: 'POL-2',
        type: PolicyType.CAR,
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        premiumAmount: 100,
        coverageAmount: 1000,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('cancels active policy successfully', async () => {
    const policy = {
      id: 'p1',
      status: PolicyStatus.ACTIVE,
      customerId: 'c1',
      type: PolicyType.CAR,
    } as Policy;

    policiesRepository.findOne?.mockResolvedValue(policy);
    policiesRepository.save?.mockResolvedValue({
      ...policy,
      status: PolicyStatus.CANCELLED,
    });

    const result = await service.cancel('p1', {
      cancellationReason: 'Requested by customer',
    });

    expect(result.status).toBe(PolicyStatus.CANCELLED);
    expect(policiesRepository.save).toHaveBeenCalled();
  });

  it('throws 409 when cancelling already cancelled policy', async () => {
    policiesRepository.findOne?.mockResolvedValue({
      id: 'p1',
      status: PolicyStatus.CANCELLED,
    });

    await expect(
      service.cancel('p1', { cancellationReason: 'duplicate' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
