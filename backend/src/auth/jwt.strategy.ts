import { Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_ACCESS_SECRET || 'futa-digitalpq-super-secret-access-key-2026',
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        school: true,
        department: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User account not found.');
    }
    if (user.isBanned) {
      throw new ForbiddenException('Your account has been suspended by an administrator.');
    }
    if (!user.isVerified) {
      throw new ForbiddenException('Please verify your email address with the OTP sent to you.');
    }

    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }
}
