import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AuthDto } from './dto';
import { hash, verify } from 'argon2';
import { Tokens } from './types';
import { JwtService } from '@nestjs/jwt';
import { ENV } from 'src/environment';

@Injectable()
export class AuthService {
  constructor(
    private prismaService: PrismaService,
    private jwtService: JwtService,
  ) {}

  async signupLocal(dto: AuthDto): Promise<Tokens> {
    const hashedPassword = await this.hashData(dto.password);
    const user = await this.prismaService.user.create({
      data: {
        email: dto.email,
        hash: hashedPassword,
      },
    });
    const tokens = await this.getToken(user.id, user.email);
    await this.updateRtHash(user.id, tokens.refresh_token);
    return tokens;
  }

  async signinLocal(dto: AuthDto): Promise<Tokens> {
    return this.prismaService.user
      .findFirst({
        where: {
          email: dto.email,
        },
      })
      .then(async (user) => {
        if (!user) throw new ForbiddenException('Access denied');
        const passwordMatches = await verify(user.hash, dto.password);
        if (!passwordMatches) throw new ForbiddenException('Access denied');
        const tokens = await this.getToken(user.id, user.email);
        await this.updateRtHash(user.id, tokens.refresh_token);
        return tokens;
      })
      .catch(() => {
        throw new ForbiddenException('Access denied');
      });
  }

 async logout(userId :number) {
    await this.prismaService.user.update({
      where:{
        id:userId,
        hashedRt:{
          not:null, 
        },
      },
      data:{
        hashedRt:null
      }
    })
  }

  async refreshToken(userId: number, refreshtoken: string): Promise<Tokens> {
    const user = await this.prismaService.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user || !user.hashedRt) throw new ForbiddenException('Access denied');

    const rtmatch = await verify(user.hashedRt, refreshtoken);
    if (!rtmatch) throw new ForbiddenException('Access denied');

    const tokens = await this.getToken(user.id, user.email);
    await this.updateRtHash(user.id, tokens.refresh_token);
    return tokens;
  }

  private hashData(data: string) {
    return hash(data);
  }

  private async getToken(userId: number, email: string): Promise<Tokens> {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        {
          sub: userId,
          email,
        },
        {
          algorithm: 'HS512',
          expiresIn: 60 * 15,
          secret: ENV.ACCESS_TOKEN_SECRET,
        },
      ),
      this.jwtService.signAsync(
        {
          sub: userId,
          email,
        },
        {
          algorithm: 'HS512',
          expiresIn: 60 * 60 * 24 * 7,
          secret: ENV.REFRESH_TOKEN_SECRET,
        },
      ),
    ]);

    return {
      access_tokens: accessToken,
      refresh_token: refreshToken,
    };
  }

  private async updateRtHash(userId: number, refreshToken: string) {
    const hashedRt = await this.hashData(refreshToken);
    await this.prismaService.user.update({
      where: {
        id: userId,
      },
      data: {
        hashedRt: hashedRt,
      },
    });
  }
}
