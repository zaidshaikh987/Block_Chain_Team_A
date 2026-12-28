import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CookieOptions, Request, Response } from 'express';
import {
  AllowPending,
  CurrentUser,
  Public,
  SkipCsrf,
  SkipJwt,
} from '../../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-user';
import { randomTokenBase64Url } from '../../common/utils/crypto';
import { AppConfigService } from '../../config/app-config.service';
import { AuthService, RequestMeta, SessionCookies } from './auth.service';
import { API_EXAMPLES } from '../../common/swagger/examples';
import {
  AuthUserResponseDto,
  ChangePasswordDto,
  ChangePasswordInput,
  changePasswordSchema,
  ForgotPasswordDto,
  ForgotPasswordInput,
  forgotPasswordSchema,
  LoginDto,
  LoginInput,
  loginSchema,
  RegisterDto,
  RegisterInput,
  registerSchema,
  ResetPasswordDto,
  ResetPasswordInput,
  resetPasswordSchema,
} from './dto/auth.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: AppConfigService,
  ) {}

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Register a new supply chain organization (PENDING) and user' })
  @ApiBody({ type: RegisterDto })
  @ApiResponse({ status: 201, type: AuthUserResponseDto, schema: { example: API_EXAMPLES.authUser } })
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(body, this.extractMeta(req));
    this.setSessionCookies(res, result.cookies);
    return { ...result.user, csrfToken: result.cookies.csrfToken };
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  @ApiOperation({ summary: 'Authenticate and receive HTTP-only session cookies plus CSRF cookie' })
  @ApiBody({ type: LoginDto })
  @ApiResponse({ status: 200, type: AuthUserResponseDto, schema: { example: API_EXAMPLES.authUser } })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, this.extractMeta(req));
    this.setSessionCookies(res, result.cookies);
    return { ...result.user, csrfToken: result.cookies.csrfToken };
  }

  @SkipJwt()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and reissue access cookie (requires CSRF header)' })
  @ApiCookieAuth('rt')
  @ApiResponse({ status: 200, type: AuthUserResponseDto, schema: { example: API_EXAMPLES.authUser } })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = this.extractRefreshCookie(req);
    const result = await this.authService.refresh(rawRefresh, this.extractMeta(req));
    this.setSessionCookies(res, result.cookies);
    return { ...result.user, csrfToken: result.cookies.csrfToken };
  }

  @AllowPending()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  @ApiOperation({ summary: 'Revoke current session family and clear cookies' })
  @ApiCookieAuth('at')
  @ApiResponse({ status: 200, schema: { example: { message: 'Logged out' } } })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(this.extractRefreshCookie(req), user, this.extractMeta(req));
    this.clearSessionCookies(res);
    return { message: 'Logged out' };
  }

  @AllowPending()
  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  @ApiOperation({ summary: 'Revoke all refresh token sessions for the current user' })
  @ApiCookieAuth('at')
  @ApiResponse({ status: 200, schema: { example: { message: 'All sessions revoked' } } })
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logoutAll(user, this.extractMeta(req));
    this.clearSessionCookies(res);
    return { message: 'All sessions revoked' };
  }

  @AllowPending()
  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile and organization status' })
  @ApiCookieAuth('at')
  @ApiResponse({ status: 200, type: AuthUserResponseDto, schema: { example: API_EXAMPLES.authUser } })
  async me(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const profile = await this.authService.me(user);
    const cookies = req.cookies as Record<string, unknown> | undefined;
    let csrfToken = typeof cookies?.['csrf'] === 'string' ? cookies['csrf'] : '';
    if (!csrfToken) {
      csrfToken = randomTokenBase64Url(24);
      res.cookie('csrf', csrfToken, this.baseCookieOptions(false, '/', this.config.jwtRefreshTtl * 1000));
    }
    return { ...profile, csrfToken };
  }

  @AllowPending()
  @HttpCode(HttpStatus.OK)
  @Post('password/change')
  @ApiOperation({ summary: 'Change password for authenticated user and rotate session' })
  @ApiCookieAuth('at')
  @ApiBody({ type: ChangePasswordDto })
  @ApiResponse({
    status: 200,
    schema: { example: { message: 'Password updated', csrfToken: API_EXAMPLES.authUser.csrfToken } },
  })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = await this.authService.changePassword(user, body, this.extractMeta(req));
    this.setSessionCookies(res, cookies);
    return { message: 'Password updated', csrfToken: cookies.csrfToken };
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('password/forgot')
  @ApiOperation({ summary: 'Request password reset email (rate-limited 3/h/email)' })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiResponse({
    status: 200,
    schema: {
      example: { message: 'If an account exists for that email, a password reset link has been sent.' },
    },
  })
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
    @Req() req: Request,
  ) {
    return this.authService.forgotPassword(body, this.extractMeta(req));
  }

  @Public()
  @SkipCsrf()
  @HttpCode(HttpStatus.OK)
  @Post('password/reset')
  @ApiOperation({ summary: 'Complete password reset using emailed token' })
  @ApiBody({ type: ResetPasswordDto })
  @ApiResponse({
    status: 200,
    schema: { example: { message: 'Password has been reset successfully. Please sign in.' } },
  })
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Req() req: Request,
  ) {
    return this.authService.resetPassword(body, this.extractMeta(req));
  }

  private extractMeta(req: Request): RequestMeta {
    const ua = req.headers['user-agent'];
    return {
      ip: req.ip ?? null,
      userAgent: typeof ua === 'string' ? ua : null,
    };
  }

  private extractRefreshCookie(req: Request): string | undefined {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const value = cookies?.['rt'];
    return typeof value === 'string' ? value : undefined;
  }

  private baseCookieOptions(httpOnly: boolean, path: string, maxAge: number): CookieOptions {
    const domain =
      this.config.isProduction && this.config.cookieDomain ? this.config.cookieDomain : undefined;
    return {
      httpOnly,
      sameSite: 'lax',
      secure: this.config.isProduction,
      ...(domain ? { domain } : {}),
      path,
      maxAge,
    };
  }

  private setSessionCookies(res: Response, cookies: SessionCookies): void {
    res.cookie('at', cookies.accessToken, this.baseCookieOptions(true, '/', this.config.jwtAccessTtl * 1000));
    res.cookie(
      'rt',
      cookies.refreshToken,
      this.baseCookieOptions(true, '/api/v1/auth', this.config.jwtRefreshTtl * 1000),
    );
    res.cookie('csrf', cookies.csrfToken, this.baseCookieOptions(false, '/', this.config.jwtRefreshTtl * 1000));
  }

  private clearSessionCookies(res: Response): void {
    const domain =
      this.config.isProduction && this.config.cookieDomain ? this.config.cookieDomain : undefined;
    res.clearCookie('at', { path: '/', ...(domain ? { domain } : {}) });
    res.clearCookie('rt', { path: '/api/v1/auth', ...(domain ? { domain } : {}) });
    res.clearCookie('csrf', { path: '/', ...(domain ? { domain } : {}) });
  }
}
