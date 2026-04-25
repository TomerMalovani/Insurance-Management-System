import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import {
  Customer,
  CustomerStatus,
} from '../customers/entities/customer.entity';
import { CancelPolicyDto } from './dto/cancel-policy.dto';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { FilterPoliciesDto } from './dto/filter-policies.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import { Policy, PolicyStatus, PolicyType } from './entities/policy.entity';

@Injectable()
export class PoliciesService {
  constructor(
    @InjectRepository(Policy)
    private readonly policiesRepository: Repository<Policy>,
    @InjectRepository(Customer)
    private readonly customersRepository: Repository<Customer>,
  ) {}

  async createForCustomer(
    customerId: string,
    createPolicyDto: CreatePolicyDto,
  ): Promise<Policy> {
    const customer = await this.customersRepository.findOne({
      where: { id: customerId },
    });

    if (!customer) {
      throw new NotFoundException(
        `Customer with id "${customerId}" was not found`,
      );
    }

    if (customer.status !== CustomerStatus.ACTIVE) {
      throw new ConflictException(
        'Cannot issue a policy to an inactive customer',
      );
    }

    this.validateFinancialsAndDates(
      createPolicyDto.startDate,
      createPolicyDto.endDate,
      createPolicyDto.premiumAmount,
      createPolicyDto.coverageAmount,
    );

    await this.ensurePolicyNumberUnique(createPolicyDto.policyNumber);
    await this.ensureNoDuplicateActivePolicyType(
      customerId,
      createPolicyDto.type,
    );

    const policy = this.policiesRepository.create({
      ...createPolicyDto,
      customerId,
      status: PolicyStatus.ACTIVE,
      premiumAmount: createPolicyDto.premiumAmount.toFixed(2),
      coverageAmount: createPolicyDto.coverageAmount.toFixed(2),
    });

    return this.policiesRepository.save(policy);
  }

  async findAll(filters: FilterPoliciesDto): Promise<Policy[]> {
    const where: FindOptionsWhere<Policy> = {};

    if (filters.type) {
      where.type = filters.type;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.customerId) {
      where.customerId = filters.customerId;
    }

    return this.policiesRepository.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Policy> {
    const policy = await this.policiesRepository.findOne({
      where: { id },
      relations: ['customer'],
    });

    if (!policy) {
      throw new NotFoundException(`Policy with id "${id}" was not found`);
    }

    return policy;
  }

  async findByCustomerId(customerId: string): Promise<Policy[]> {
    const customer = await this.customersRepository.findOne({
      where: { id: customerId },
    });

    if (!customer) {
      throw new NotFoundException(
        `Customer with id "${customerId}" was not found`,
      );
    }

    return this.policiesRepository.find({
      where: { customerId },
      order: { createdAt: 'DESC' },
    });
  }

  async update(id: string, updatePolicyDto: UpdatePolicyDto): Promise<Policy> {
    const policy = await this.findOne(id);

    const nextStartDate = updatePolicyDto.startDate ?? policy.startDate;
    const nextEndDate = updatePolicyDto.endDate ?? policy.endDate;
    const nextPremiumAmount = Number(
      updatePolicyDto.premiumAmount ?? policy.premiumAmount,
    );
    const nextCoverageAmount = Number(
      updatePolicyDto.coverageAmount ?? policy.coverageAmount,
    );

    this.validateFinancialsAndDates(
      nextStartDate,
      nextEndDate,
      nextPremiumAmount,
      nextCoverageAmount,
    );

    if (
      updatePolicyDto.policyNumber &&
      updatePolicyDto.policyNumber !== policy.policyNumber
    ) {
      await this.ensurePolicyNumberUnique(updatePolicyDto.policyNumber, id);
    }

    const nextType = updatePolicyDto.type ?? policy.type;
    const policyWillBeActive = policy.status === PolicyStatus.ACTIVE;

    if (policyWillBeActive && nextType !== policy.type) {
      await this.ensureNoDuplicateActivePolicyType(
        policy.customerId,
        nextType,
        id,
      );
    }

    Object.assign(policy, {
      ...updatePolicyDto,
      premiumAmount: nextPremiumAmount.toFixed(2),
      coverageAmount: nextCoverageAmount.toFixed(2),
    });

    return this.policiesRepository.save(policy);
  }

  async cancel(id: string, cancelPolicyDto: CancelPolicyDto): Promise<Policy> {
    const policy = await this.findOne(id);

    if (
      policy.status === PolicyStatus.CANCELLED ||
      policy.status === PolicyStatus.EXPIRED
    ) {
      throw new ConflictException(
        'Cannot cancel a policy that is already CANCELLED or EXPIRED',
      );
    }

    policy.status = PolicyStatus.CANCELLED;
    policy.cancelledAt = new Date();
    policy.cancellationReason = cancelPolicyDto.cancellationReason;

    return this.policiesRepository.save(policy);
  }

  private validateFinancialsAndDates(
    startDate: string,
    endDate: string,
    premiumAmount: number,
    coverageAmount: number,
  ): void {
    if (new Date(startDate).getTime() > new Date(endDate).getTime()) {
      throw new BadRequestException(
        'Policy start date cannot be after end date',
      );
    }

    if (premiumAmount <= 0) {
      throw new BadRequestException('Premium amount must be greater than 0');
    }

    if (coverageAmount <= premiumAmount) {
      throw new BadRequestException(
        'Coverage amount must be greater than premium amount',
      );
    }
  }

  private async ensurePolicyNumberUnique(
    policyNumber: string,
    excludePolicyId?: string,
  ): Promise<void> {
    const existingPolicy = await this.policiesRepository.findOne({
      where: { policyNumber },
    });

    if (existingPolicy && existingPolicy.id !== excludePolicyId) {
      throw new ConflictException(
        `Policy number "${policyNumber}" is already in use`,
      );
    }
  }

  private async ensureNoDuplicateActivePolicyType(
    customerId: string,
    type: PolicyType,
    excludePolicyId?: string,
  ): Promise<void> {
    const existingPolicy = await this.policiesRepository.findOne({
      where: {
        customerId,
        type,
        status: PolicyStatus.ACTIVE,
      },
    });

    if (existingPolicy && existingPolicy.id !== excludePolicyId) {
      throw new ConflictException(
        `Customer already has an active ${type} policy`,
      );
    }
  }
}
