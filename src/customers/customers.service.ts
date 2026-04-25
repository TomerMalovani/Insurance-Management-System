import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { Customer, CustomerStatus } from './entities/customer.entity';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customersRepository: Repository<Customer>,
  ) {}

  async create(createCustomerDto: CreateCustomerDto): Promise<Customer> {
    await this.ensureUniqueFields(
      createCustomerDto.email,
      createCustomerDto.nationalId,
    );

    const customer = this.customersRepository.create({
      ...createCustomerDto,
      status: createCustomerDto.status ?? CustomerStatus.ACTIVE,
    });

    return this.customersRepository.save(customer);
  }

  async findAll(): Promise<Customer[]> {
    return this.customersRepository.find({
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Customer> {
    const customer = await this.customersRepository.findOne({ where: { id } });

    if (!customer) {
      throw new NotFoundException(`Customer with id "${id}" was not found`);
    }

    return customer;
  }

  async update(
    id: string,
    updateCustomerDto: UpdateCustomerDto,
  ): Promise<Customer> {
    const customer = await this.findOne(id);

    if (updateCustomerDto.email || updateCustomerDto.nationalId) {
      await this.ensureUniqueFields(
        updateCustomerDto.email ?? customer.email,
        updateCustomerDto.nationalId ?? customer.nationalId,
        id,
      );
    }

    Object.assign(customer, updateCustomerDto);
    return this.customersRepository.save(customer);
  }

  async deactivate(id: string): Promise<void> {
    const customer = await this.findOne(id);
    customer.status = CustomerStatus.INACTIVE;
    await this.customersRepository.save(customer);
  }

  private async ensureUniqueFields(
    email: string,
    nationalId: string,
    excludeId?: string,
  ): Promise<void> {
    const emailOwner = await this.customersRepository.findOne({
      where: { email },
    });
    if (emailOwner && emailOwner.id !== excludeId) {
      throw new ConflictException(`Email "${email}" is already in use`);
    }

    const nationalIdOwner = await this.customersRepository.findOne({
      where: { nationalId },
    });
    if (nationalIdOwner && nationalIdOwner.id !== excludeId) {
      throw new ConflictException(
        `National ID "${nationalId}" is already in use`,
      );
    }
  }
}
