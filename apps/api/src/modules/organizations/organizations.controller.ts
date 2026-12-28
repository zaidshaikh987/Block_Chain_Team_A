import { Body, Controller, Get, Param, Patch, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AnchorStatus, AuditAction, OrgStatus, OrgType, Role } from '@prisma/client';
import { Request } from 'express';
import { AllowPending, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { uuidParamSchema } from '../../common/utils/pagination';
import { API_EXAMPLES } from '../../common/swagger/examples';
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
  ListUsersQuery,
  listUsersQuerySchema,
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
  @ApiResponse({ status: 200, type: OrganizationResponseDto, schema: { example: API_EXAMPLES.organization } })
  getMyOrg(@CurrentUser() user: AuthenticatedUser) {
    return this.organizationsService.getMyOrg(user);
  }

  @AllowPending()
  @Patch('me')
  @ApiOperation({ summary: 'Update editable fields on the current organization' })
  @ApiBody({ type: UpdateMyOrgDto })
  @ApiResponse({ status: 200, type: OrganizationResponseDto, schema: { example: API_EXAMPLES.organization } })
  updateMyOrg(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateMyOrgSchema)) body: UpdateMyOrgInput,
  ) {
    return this.organizationsService.updateMyOrg(user, body);
  }

  @Get('directory')
  @ApiOperation({ summary: 'List approved organizations for transfer target selection' })
  @ApiQuery({ name: 'type', required: false, enum: OrgType })
  @ApiQuery({ name: 'excludeSelf', required: false, type: Boolean })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.directory } })
  directory(
    @Query(new ZodValidationPipe(directoryQuerySchema)) query: DirectoryQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.organizationsService.directory(query, user);
  }

  @Roles(Role.ADMIN)
  @Get('audit-logs')
  @ApiOperation({ summary: 'List security and administrative audit logs (ADMIN)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'sort', required: false, type: String, example: '-createdAt' })
  @ApiQuery({ name: 'action', required: false, enum: AuditAction })
  @ApiQuery({ name: 'userId', required: false, type: String })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.auditLogsList } })
  auditLogs(@Query(new ZodValidationPipe(listAuditLogsQuerySchema)) query: ListAuditLogsQuery) {
    return this.auditService.list(query);
  }

  @Roles(Role.ADMIN)
  @Get('anchors')
  @ApiOperation({ summary: 'List blockchain anchor records (ADMIN)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'sort', required: false, type: String, example: '-createdAt' })
  @ApiQuery({ name: 'status', required: false, enum: AnchorStatus })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.anchorsList } })
  anchors(@Query(new ZodValidationPipe(listAnchorsQuerySchema)) query: ListAnchorsQuery) {
    return this.organizationsService.listAnchors(query);
  }

  @Roles(Role.ADMIN)
  @Get('users')
  @ApiOperation({ summary: 'List all users across organizations including ADMIN accounts (ADMIN)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'sort', required: false, type: String, example: '-createdAt' })
  @ApiQuery({ name: 'role', required: false, enum: Role })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiQuery({ name: 'organizationId', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.adminUsersList } })
  listUsers(@Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery) {
    return this.organizationsService.listUsers(query);
  }

  @Roles(Role.ADMIN)
  @Patch('users/:id/role')
  @ApiOperation({ summary: 'Update a user role (ADMIN)' })
  @ApiBody({ type: UpdateUserRoleDto })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.userUpdated } })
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
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.userUpdated } })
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
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'sort', required: false, type: String, example: '-createdAt' })
  @ApiQuery({ name: 'type', required: false, enum: OrgType })
  @ApiQuery({ name: 'status', required: false, enum: OrgStatus })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.orgsList } })
  list(@Query(new ZodValidationPipe(listOrgsQuerySchema)) query: ListOrgsQuery) {
    return this.organizationsService.list(query);
  }

  @Roles(Role.ADMIN)
  @Get(':id')
  @ApiOperation({ summary: 'Get organization details and member users (ADMIN)' })
  @ApiResponse({ status: 200, schema: { example: API_EXAMPLES.organizationDetail } })
  getById(@Param('id', new ZodValidationPipe(uuidParamSchema)) id: string) {
    return this.organizationsService.getById(id);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Approve, suspend, or update organization status (ADMIN)' })
  @ApiBody({ type: UpdateOrgStatusDto })
  @ApiResponse({ status: 200, type: OrganizationResponseDto, schema: { example: API_EXAMPLES.organization } })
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
