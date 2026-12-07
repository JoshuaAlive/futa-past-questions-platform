import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OtpPurpose, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { EmailService } from '../email/email.service';
import {
  ChangePasswordDto,
  CompleteProfileDto,
  ForgotPasswordDto,
  GoogleAuthDto,
  LoginDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyOtpDto,
} from './dto/auth.dto';

@Injectable()
export class AuthService {
  private googleClient: OAuth2Client | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
    private readonly emailService: EmailService,
  ) {
    if (process.env.GOOGLE_CLIENT_ID) {
      this.googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    }
  }

  /**
   * FR-1 & FR-2: Student registration + 6-digit hashed OTP generation
   */
  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedMatric = dto.matricNumber.trim().toUpperCase();

    const existingEmail = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingEmail) {
      throw new ConflictException('An account with this email address already exists.');
    }

    const existingMatric = await this.prisma.user.findUnique({
      where: { matricNumber: normalizedMatric },
    });
    if (existingMatric) {
      throw new ConflictException('An account with this matric number already exists.');
    }

    const department = await this.prisma.department.findUnique({
      where: { id: dto.departmentId },
    });
    if (!department || department.schoolId !== dto.schoolId) {
      throw new BadRequestException('Selected department does not belong to the selected school.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: normalizedEmail,
        matricNumber: normalizedMatric,
        schoolId: dto.schoolId,
        departmentId: dto.departmentId,
        level: dto.level,
        passwordHash,
        role: Role.STUDENT,
        isVerified: false,
      },
    });

    const otpCode = await this.createAndSendOtp(user.id, user.email, user.name, OtpPurpose.EMAIL_VERIFICATION);

    return {
      message: 'Registration successful. A 6-digit verification code has been sent to your email.',
      email: user.email,
      ...(process.env.NODE_ENV !== 'production' ? { devOtpPreview: otpCode } : {}),
    };
  }

  /**
   * FR-2: Verify 6-digit OTP (10 min expiry, max 5 attempts)
   */
  async verifyOtp(dto: VerifyOtpDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { school: true, department: true },
    });

    if (!user) {
      throw new NotFoundException('Account not found.');
    }

    if (user.isVerified) {
      const tokens = await this.issueTokens(user.id, user.email, user.role);
      return {
        message: 'Account is already verified.',
        user: this.sanitizeUser(user),
        ...tokens,
      };
    }

    const otpRecord = await this.prisma.otp.findFirst({
      where: {
        userId: user.id,
        purpose: OtpPurpose.EMAIL_VERIFICATION,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      throw new BadRequestException('No verification code found. Please request a new OTP.');
    }

    if (new Date() > otpRecord.expiresAt) {
      await this.prisma.otp.delete({ where: { id: otpRecord.id } });
      throw new BadRequestException('This OTP has expired (10-minute limit). Please request a new code.');
    }

    if (otpRecord.attempts >= 5) {
      await this.prisma.otp.delete({ where: { id: otpRecord.id } });
      throw new ForbiddenException('Maximum of 5 OTP attempts exceeded. Please request a new OTP.');
    }

    const isCodeValid = await bcrypt.compare(dto.code.trim(), otpRecord.codeHash);
    if (!isCodeValid) {
      const updated = await this.prisma.otp.update({
        where: { id: otpRecord.id },
        data: { attempts: { increment: 1 } },
      });
      const remaining = Math.max(0, 5 - updated.attempts);
      throw new BadRequestException(`Invalid OTP code. ${remaining} attempt(s) remaining.`);
    }

    // Valid OTP: mark user verified and clean up OTP records
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { isVerified: true },
      }),
      this.prisma.otp.deleteMany({
        where: { userId: user.id, purpose: OtpPurpose.EMAIL_VERIFICATION },
      }),
    ]);

    const verifiedUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: { school: true, department: true },
    });

    const tokens = await this.issueTokens(user.id, user.email, user.role);

    return {
      message: 'Email verified successfully.',
      user: this.sanitizeUser(verifiedUser!),
      ...tokens,
    };
  }

  /**
   * FR-2: Resend OTP with 60-second cooldown
   */
  async resendOtp(dto: ResendOtpDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      throw new NotFoundException('Account not found.');
    }
    if (user.isVerified) {
      throw new BadRequestException('This account is already verified.');
    }

    const cooldownKey = `otp:cooldown:${user.id}:EMAIL_VERIFICATION`;
    const activeCooldown = await this.redis.get(cooldownKey);
    if (activeCooldown) {
      throw new BadRequestException('Please wait 60 seconds before requesting another OTP.');
    }

    const otpCode = await this.createAndSendOtp(user.id, user.email, user.name, OtpPurpose.EMAIL_VERIFICATION);

    return {
      message: 'A new 6-digit OTP has been sent to your email.',
      ...(process.env.NODE_ENV !== 'production' ? { devOtpPreview: otpCode } : {}),
    };
  }

  /**
   * FR-3 & FR-7: Email and password login with lockout protection
   */
  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { school: true, department: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.isBanned) {
      throw new ForbiddenException('Your account has been suspended by an administrator.');
    }

    if (user.lockedUntil && new Date() < user.lockedUntil) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new ForbiddenException(
        `Account temporarily locked due to repeated failed login attempts. Try again in ${minutesLeft} minute(s).`,
      );
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        'This account uses Google Sign-In. Please continue with Google or use "Forgot Password" to set a password.',
      );
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      const nextCount = user.failedLoginCount + 1;
      const shouldLock = nextCount >= 5;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: shouldLock ? 0 : nextCount,
          lockedUntil: shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });

      if (shouldLock) {
        throw new ForbiddenException(
          'Account locked for 15 minutes after 5 consecutive failed login attempts.',
        );
      }
      throw new UnauthorizedException('Invalid email or password.');
    }

    // Reset failed login counter
    if (user.failedLoginCount > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    }

    if (!user.isVerified) {
      throw new ForbiddenException('UNVERIFIED_ACCOUNT: Please verify your email with the 6-digit OTP first.');
    }

    const tokens = await this.issueTokens(user.id, user.email, user.role);
    return {
      user: this.sanitizeUser(user),
      needsProfileCompletion: this.needsProfileCompletion(user),
      ...tokens,
    };
  }

  /**
   * FR-4: Google OAuth 2.0 Sign-Up and Sign-In
   */
  async googleAuth(dto: GoogleAuthDto) {
    let email = dto.email?.trim().toLowerCase();
    let name = dto.name?.trim();
    let googleId = dto.googleId?.trim();

    if (dto.idToken && this.googleClient) {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        throw new UnauthorizedException('Unable to verify Google ID token.');
      }
      email = payload.email.toLowerCase();
      name = payload.name || payload.email.split('@')[0];
      googleId = payload.sub;
    }

    if (!email) {
      throw new BadRequestException('Google authentication requires a valid Google ID token or email.');
    }

    let user = await this.prisma.user.findUnique({
      where: { email },
      include: { school: true, department: true },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          name: name || email.split('@')[0],
          googleId: googleId || `google-${crypto.randomUUID()}`,
          isVerified: true, // FR-4: Email is marked verified automatically
          role: Role.STUDENT,
        },
        include: { school: true, department: true },
      });
    } else {
      if (user.isBanned) {
        throw new ForbiddenException('Your account has been suspended by an administrator.');
      }
      if (!user.isVerified || (!user.googleId && googleId)) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            isVerified: true,
            googleId: user.googleId || googleId,
          },
          include: { school: true, department: true },
        });
      }
    }

    const tokens = await this.issueTokens(user.id, user.email, user.role);
    return {
      user: this.sanitizeUser(user),
      needsProfileCompletion: this.needsProfileCompletion(user),
      ...tokens,
    };
  }

  /**
   * FR-4: First-time Google user completes profile (matricNumber, school, department, level)
   */
  async completeProfile(userId: string, dto: CompleteProfileDto) {
    const normalizedMatric = dto.matricNumber.trim().toUpperCase();

    const existingMatric = await this.prisma.user.findFirst({
      where: {
        matricNumber: normalizedMatric,
        NOT: { id: userId },
      },
    });
    if (existingMatric) {
      throw new ConflictException('This matric number is already registered to another student.');
    }

    const department = await this.prisma.department.findUnique({
      where: { id: dto.departmentId },
    });
    if (!department || department.schoolId !== dto.schoolId) {
      throw new BadRequestException('Selected department does not belong to the selected school.');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        matricNumber: normalizedMatric,
        schoolId: dto.schoolId,
        departmentId: dto.departmentId,
        level: dto.level,
      },
      include: { school: true, department: true },
    });

    return {
      message: 'Profile completed successfully.',
      user: this.sanitizeUser(updated),
      needsProfileCompletion: false,
    };
  }

  /**
   * FR-3: Sign out invalidates refresh token
   */
  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await this.prisma.refreshToken.deleteMany({
        where: { userId, tokenHash },
      });
    } else {
      await this.prisma.refreshToken.deleteMany({ where: { userId } });
    }
    return { message: 'Signed out successfully.' };
  }

  /**
   * Refresh JWT access & refresh tokens
   */
  async refreshTokens(refreshToken: string) {
    try {
      const payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'futa-digitalpq-super-secret-refresh-key-2026',
      });

      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      const storedToken = await this.prisma.refreshToken.findFirst({
        where: {
          userId: payload.sub,
          tokenHash,
          expiresAt: { gt: new Date() },
        },
      });

      if (!storedToken) {
        throw new UnauthorizedException('Invalid or expired refresh token.');
      }

      await this.prisma.refreshToken.delete({ where: { id: storedToken.id } });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: { school: true, department: true },
      });

      if (!user || user.isBanned) {
        throw new UnauthorizedException('User account is no longer active.');
      }

      const tokens = await this.issueTokens(user.id, user.email, user.role);
      return {
        user: this.sanitizeUser(user),
        ...tokens,
      };
    } catch {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }
  }

  /**
   * FR-5: Forgot password (sends 6-digit OTP; Google-only accounts can set a password this way)
   */
  async forgotPassword(dto: ForgotPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      // Do not leak account existence
      return {
        message: 'If an account exists with this email, a password reset code has been sent.',
      };
    }

    const cooldownKey = `otp:cooldown:${user.id}:PASSWORD_RESET`;
    const activeCooldown = await this.redis.get(cooldownKey);
    if (activeCooldown) {
      throw new BadRequestException('Please wait 60 seconds before requesting another reset code.');
    }

    const otpCode = await this.createAndSendOtp(user.id, user.email, user.name, OtpPurpose.PASSWORD_RESET);

    return {
      message: 'If an account exists with this email, a password reset code has been sent.',
      ...(process.env.NODE_ENV !== 'production' ? { devOtpPreview: otpCode } : {}),
    };
  }

  /**
   * FR-5: Reset password with OTP
   */
  async resetPassword(dto: ResetPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      throw new BadRequestException('Invalid reset code or email.');
    }

    const otpRecord = await this.prisma.otp.findFirst({
      where: {
        userId: user.id,
        purpose: OtpPurpose.PASSWORD_RESET,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord || new Date() > otpRecord.expiresAt) {
      throw new BadRequestException('Reset code has expired or is invalid. Please request a new one.');
    }

    if (otpRecord.attempts >= 5) {
      await this.prisma.otp.delete({ where: { id: otpRecord.id } });
      throw new ForbiddenException('Maximum reset attempts exceeded. Please request a new code.');
    }

    const isCodeValid = await bcrypt.compare(dto.code.trim(), otpRecord.codeHash);
    if (!isCodeValid) {
      await this.prisma.otp.update({
        where: { id: otpRecord.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid reset code.');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          isVerified: true,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      }),
      this.prisma.otp.deleteMany({
        where: { userId: user.id, purpose: OtpPurpose.PASSWORD_RESET },
      }),
      this.prisma.refreshToken.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    return { message: 'Password has been reset successfully. You can now sign in.' };
  }

  /**
   * FR-6: Logged-in users change password by providing current password
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found.');
    }

    if (user.passwordHash) {
      const validCurrent = await bcrypt.compare(dto.currentPassword, user.passwordHash);
      if (!validCurrent) {
        throw new BadRequestException('Current password is incorrect.');
      }
    }

    const newHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    return { message: 'Password updated successfully.' };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { school: true, department: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    return {
      user: this.sanitizeUser(user),
      needsProfileCompletion: this.needsProfileCompletion(user),
    };
  }

  private async createAndSendOtp(
    userId: string,
    email: string,
    name: string,
    purpose: OtpPurpose,
  ): Promise<string> {
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const codeHash = await bcrypt.hash(otpCode, 10);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes (FR-2)

    await this.prisma.otp.deleteMany({ where: { userId, purpose } });
    await this.prisma.otp.create({
      data: {
        userId,
        codeHash,
        purpose,
        expiresAt,
        attempts: 0,
      },
    });

    // 60-second resend cooldown in Redis (FR-2)
    await this.redis.set(`otp:cooldown:${userId}:${purpose}`, '1', 60);

    if (purpose === OtpPurpose.EMAIL_VERIFICATION) {
      this.emailService.sendRegistrationOtp(email, name, otpCode);
    } else {
      this.emailService.sendPasswordResetOtp(email, name, otpCode);
    }

    return otpCode;
  }

  private async issueTokens(userId: string, email: string, role: Role) {
    const payload = { sub: userId, email, role };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET || 'futa-digitalpq-super-secret-access-key-2026',
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: process.env.JWT_REFRESH_SECRET || 'futa-digitalpq-super-secret-refresh-key-2026',
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    });

    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }

  private needsProfileCompletion(user: {
    role: Role;
    matricNumber: string | null;
    schoolId: string | null;
    departmentId: string | null;
    level: number | null;
  }): boolean {
    if (user.role === Role.ADMIN) return false;
    return !user.matricNumber || !user.schoolId || !user.departmentId || !user.level;
  }

  private sanitizeUser(user: any) {
    const { passwordHash, failedLoginCount, lockedUntil, ...safe } = user;
    return safe;
  }
}
