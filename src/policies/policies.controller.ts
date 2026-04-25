import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CancelPolicyDto } from './dto/cancel-policy.dto';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { FilterPoliciesDto } from './dto/filter-policies.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import { Policy } from './entities/policy.entity';
import { PoliciesService } from './policies.service';

@ApiTags('policies')
@ApiBearerAuth('JWT-auth')
@ApiUnauthorizedResponse({ description: 'Unauthorized' })
@Controller()
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) {}

  @Post('customers/:customerId/policies')
  @ApiOperation({ summary: 'Create policy for customer' })
  @ApiResponse({ status: 201, type: Policy })
  createForCustomer(
    @Param('customerId') customerId: string,
    @Body() createPolicyDto: CreatePolicyDto,
  ): Promise<Policy> {
    return this.policiesService.createForCustomer(customerId, createPolicyDto);
  }

  @Get('policies')
  @ApiOperation({ summary: 'Get all policies with optional filters' })
  @ApiResponse({ status: 200, type: [Policy] })
  findAll(@Query() filters: FilterPoliciesDto): Promise<Policy[]> {
    return this.policiesService.findAll(filters);
  }

  @Get('policies/:id')
  @ApiOperation({ summary: 'Get policy by id' })
  @ApiResponse({ status: 200, type: Policy })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  findOne(@Param('id') id: string): Promise<Policy> {
    return this.policiesService.findOne(id);
  }

  @Get('customers/:customerId/policies')
  @ApiOperation({ summary: 'Get all policies by customer id' })
  @ApiResponse({ status: 200, type: [Policy] })
  @ApiResponse({ status: 404, description: 'Customer not found' })
  findByCustomer(@Param('customerId') customerId: string): Promise<Policy[]> {
    return this.policiesService.findByCustomerId(customerId);
  }

  @Patch('policies/:id')
  @ApiOperation({ summary: 'Update policy' })
  @ApiResponse({ status: 200, type: Policy })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  @ApiResponse({ status: 409, description: 'Policy conflict' })
  update(
    @Param('id') id: string,
    @Body() updatePolicyDto: UpdatePolicyDto,
  ): Promise<Policy> {
    return this.policiesService.update(id, updatePolicyDto);
  }

  @Patch('policies/:id/cancel')
  @ApiOperation({ summary: 'Cancel policy' })
  @ApiResponse({ status: 200, type: Policy })
  @ApiResponse({ status: 404, description: 'Policy not found' })
  @ApiResponse({ status: 409, description: 'Policy conflict' })
  cancel(
    @Param('id') id: string,
    @Body() cancelPolicyDto: CancelPolicyDto,
  ): Promise<Policy> {
    return this.policiesService.cancel(id, cancelPolicyDto);
  }
}
