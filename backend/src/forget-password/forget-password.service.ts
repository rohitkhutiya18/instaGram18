import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { UserService } from 'src/user/user.service';
import { InjectRepository } from '@nestjs/typeorm';
import { ForgetPasswordEntity } from './entities/forget-password.entity';
import { Repository } from 'typeorm';
import { randomInt } from 'crypto';
import { MailService } from 'src/mail/mail.service';
import { JwtService } from '@nestjs/jwt';
import { PasswordService } from 'src/common/password/password.service';
import bcrypt from 'bcrypt';

const OTP_TTL_MS = 2 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

@Injectable()
export class ForgetPasswordService {
  constructor(
    private readonly userService: UserService,
    private readonly mailService: MailService,
    @InjectRepository(ForgetPasswordEntity)
    private forgetPasswordEntity: Repository<ForgetPasswordEntity>,
    private readonly jwtService: JwtService,
    private readonly passwordService: PasswordService,
  ) {}

  async ForgetPasswordEmailVerify(email: string) {
    const user = await this.userService.findByEmail(email);

    if (!user) {
      throw new NotFoundException('user not found');
    }

    const now = Date.now();
    const latestOtp = await this.forgetPasswordEntity.findOne({
      where: { email },
      order: { createdAt: 'DESC' },
    });

    if (
      latestOtp &&
      now - latestOtp.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      throw new HttpException(
        'Please wait before requesting another OTP',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const otpHash = await bcrypt.hash(otp, 10);

    const html = `
     <p>forget password OTP</p>
     <p>${otp}</p>
     <p>Valid for 2 minutes.</p>`;
    const subject = 'verify email for forget password';
    await this.mailService.sendMail(email, html, subject);

    await this.forgetPasswordEntity.delete({ email });
    const createOTP = this.forgetPasswordEntity.create({
      email,
      otp: otpHash,
      expiresAt: new Date(now + OTP_TTL_MS),
      attempts: 0,
    });

    await this.forgetPasswordEntity.save(createOTP);
    return { message: 'OTP sent successfully' };
  }

  async ForgetPasswordVerifyOTP(email: string, otp: string) {
    const user = await this.userService.findByEmail(email);

    if (!user) {
      throw new NotFoundException('user not found with this email');
    }

    const findOTPRelationUser = await this.forgetPasswordEntity.findOne({
      where: { email },
    });

    if (!findOTPRelationUser) {
      throw new NotFoundException('otp not found for this email');
    }

    if (findOTPRelationUser.expiresAt.getTime() <= Date.now()) {
      await this.forgetPasswordEntity.remove(findOTPRelationUser);
      throw new UnauthorizedException('otp expired');
    }

    if (findOTPRelationUser.resetToken) {
      throw new UnauthorizedException('OTP has already been used');
    }

    if (findOTPRelationUser.attempts >= MAX_OTP_ATTEMPTS) {
      await this.forgetPasswordEntity.remove(findOTPRelationUser);
      throw new UnauthorizedException('OTP attempt limit reached');
    }

    if (
      !/^\d{6}$/.test(otp) ||
      !(await bcrypt.compare(otp, findOTPRelationUser.otp))
    ) {
      findOTPRelationUser.attempts += 1;
      if (findOTPRelationUser.attempts >= MAX_OTP_ATTEMPTS) {
        await this.forgetPasswordEntity.remove(findOTPRelationUser);
        throw new UnauthorizedException('OTP attempt limit reached');
      }
      await this.forgetPasswordEntity.save(findOTPRelationUser);
      throw new BadRequestException('wrong otp');
    }

    const payload = {
      email,
    };
    const resetToken = await this.jwtService.signAsync(payload, {
      secret: `${process.env.resetTokenSecret}`,
      expiresIn: '5m',
    });

    findOTPRelationUser.otp = '';
    findOTPRelationUser.resetToken = resetToken;
    await this.forgetPasswordEntity.save(findOTPRelationUser);

    return { resetToken, status: 200, message: 'otp verify success' };
  }

  async resetPassword(email: string, token: string, password: string) {
    const findRelation = await this.forgetPasswordEntity.findOne({
      where: { email },
    });

    if (!findRelation) {
      throw new NotFoundException('not found');
    }

    if (!findRelation.resetToken || findRelation.resetToken !== token) {
      throw new UnauthorizedException('Unauthorized');
    }

    let tokenPayload: { email: string };
    try {
      tokenPayload = await this.jwtService.verifyAsync(token, {
        secret: `${process.env.resetTokenSecret}`,
      });
    } catch {
      throw new UnauthorizedException('Reset token is invalid or expired');
    }

    if (tokenPayload.email !== email) {
      throw new UnauthorizedException('Unauthorized');
    }

    const user = await this.userService.findByEmail(email);

    if (!user) {
      throw new NotFoundException('user not found');
    }

    const hash = await this.passwordService.hashPassword(password);
    user.password = hash;

    await this.userService.saveUser(user);

    await this.forgetPasswordEntity.remove(findRelation);

    return { status: 200, message: 'password changed successfully' };
  }
}
