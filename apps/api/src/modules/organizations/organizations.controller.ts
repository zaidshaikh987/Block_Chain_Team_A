import { Body, Controller, Get, Param, Patch, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { AllowPending, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { uuidParamSchema } from '../../common/utils/pagination';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import {
  DirectoryQuery,
  directoryQuerySchema,
  ListAnchorsQuery,
  listAnchorsQuerySchema,
  ListAuditLogsQuery,
  listAuditLogsQuerySchema,
  ListOrgsQuery,
  listOrgsQuerySchema,
  OrganizationResponseDto,
  UpdateMyOrgDto,
  UpdateMyOrgInput,
  updateMyOrgSchema,
  UpdateOrgStatusDto,
  UpdateOrgStatusInput,
  updateOrgStatusSchema,
  UpdateUserActiveDto,
  UpdateUserActiveInput,
  updateUserActiveSchema,
  UpdateUserRoleDto,
  UpdateUserRoleInput,
  updateUserRoleSchema,
} from './dto/organizations.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organizations & Admin')
@ApiCookieAuth('at')
@Controller('organizations')
export class OrganizationsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
  ) {}

  @AllowPending()
  @Get('me')
  @ApiOperation({ summary: 'Get the authenticated user organization profile' })
  @ApiResponse({ status: 200, type: OrganizationResponseDto })
  getMyOrg(@CurrentUser() user: AuthenticatedUser) {
    return this.organizationsService.getMyOrg(user);
  }

  @AllowPending()
  @Patch('me')
  @ApiOperation({ summary: 'Update editable fields on the current organization' })
  @ApiBody({ type: UpdateMyOrgDto })
  @ApiResponse({ status: 200, type: OrganizationResponseDto })
  updateMyOrg(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateMyOrgSchema)) body: UpdateMyOrgInput,
  ) {
    return this.organizationsService.updateMyOrg(user, body);
  }

  @Get('directory')
  @ApiOperation({ summary: 'List approved organizations for transfer target selection' })
  @ApiResponse({ status: 200 })
  directory(@Query(new ZodValidationPipe(directoryQuerySchema)) query: DirectoryQuery) {
    return this.organizationsService.directory(query);
  }

  @Roles(Role.ADMIN)
  @Get('audit-logs')
  @ApiOperation({ summary: 'List security and administrative audit logs (ADMIN)' })
  @ApiResponse({ status: 200 })
  auditLogs(@Query(new ZodValidationPipe(listAuditLogsQuerySchema)) query: ListAuditLogsQuery) {
    return this.auditService.list(query);
  }

  @Roles(Role.ADMIN)
  @Get('anchors')
  @ApiOperation({ summary: 'List blockchain anchor records (ADMIN)' })
  @ApiResponse({ status: 200 })
  anchors(@Query(new ZodValidationPipe(listAnchorsQuerySchema)) query: ListAnchorsQuery) {
    return this.organizationsService.listAnchors(query);
  }

  @Roles(Role.ADMIN)
  @Patch('users/:id/role')
  @ApiOperation({ summary: 'Update a user role (ADMIN)' })
  @ApiBody({ type: UpdateUserRoleDto })
  @ApiResponse({ status: 200 })
  updateUserRole(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateUserRoleSchema)) body: UpdateUserRoleInput,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ua = req.headers['user-agent'];
    return this.usersService.updateRole(
      id,
      body.role,
      admin,
      req.ip ?? null,
      typeof ua === 'string' ? ua : null,
    );
  }

  @Roles(Role.ADMIN)
  @Patch('users/:id/active')
  @ApiOperation({ summary: 'Activate or deactivate a user account (ADMIN)' })
  @ApiBody({ type: UpdateUserActiveDto })
  @ApiResponse({ status: 200 })
  updateUserActive(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateUserActiveSchema)) body: UpdateUserActiveInput,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ua = req.headers['user-agent'];
    return this.usersService.updateActive(
      id,
      body.isActive,
      admin,
      req.ip ?? null,
      typeof ua === 'string' ? ua : null,
    );
  }

  @Roles(Role.ADMIN)
  @Get()
  @ApiOperation({ summary: 'List all organizations (ADMIN)' })
  @ApiResponse({ status: 200 })
  list(@Query(new ZodValidationPipe(listOrgsQuerySchema)) query: ListOrgsQuery) {
    return this.organizationsService.list(query);
  }

  @Roles(Role.ADMIN)
  @Get(':id')
  @ApiOperation({ summary: 'Get organization details and member users (ADMIN)' })
  @ApiResponse({ status: 200 })
  getById(@Param('id', new ZodValidationPipe(uuidParamSchema)) id: string) {
    return this.organizationsService.getById(id);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Approve, suspend, or update organization status (ADMIN)' })
  @ApiBody({ type: UpdateOrgStatusDto })
  @ApiResponse({ status: 200, type: OrganizationResponseDto })
  updateStatus(
    @Param('id', new ZodValidationPipe(uuidParamSchema)) id: string,
    @Body(new ZodValidationPipe(updateOrgStatusSchema)) body: UpdateOrgStatusInput,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ua = req.headers['user-agent'];
    return this.organizationsService.updateStatus(
      id,
      body,
      admin,
      req.ip ?? null,
      typeof ua === 'string' ? ua : null,
    );
  }
}
