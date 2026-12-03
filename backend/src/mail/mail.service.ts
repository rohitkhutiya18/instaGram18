import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createTransport } from 'nodemailer';
import { mailEntity } from './enitities/mail.entity';
import { Repository } from 'typeorm';
import { randomInt } from 'crypto';
import bcrypt from 'bcrypt';
import { RegisteredUserEntity } from 'src/user/entities/RegisteredUser.entity';

const OTP_TTL_MS = 2 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

@Injectable()
export class MailService {
  private transport;

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(mailEntity) private mailEntity: Repository<mailEntity>,
    @InjectRepository(RegisteredUserEntity)
    private registeredUserEntity: Repository<RegisteredUserEntity>,
  ) {
    this.transport = createTransport({
      service: 'gmail',
      auth: {
        user: this.config.get('userMail'),
        pass: this.config.get('userMailPassKey'),
      },
    });
  }

  async sendMail(email: string, html: string, subject = 'OTP verification') {
    try {
      const info = await this.transport.sendMail({
        from: `${this.config.get('userMail')}`,
        to: email,
        subject,
        html: html,
      });

      return info;
    } catch (error) {
      console.log(error);
      throw new InternalServerErrorException(`Email not send`);
    }
  }

  async setOTP(email: string) {
    const now = Date.now();
    const latestOtp = await this.mailEntity.findOne({
      where: { email },
      order: { createAt: 'DESC' },
    });

    if (
      latestOtp &&
      now - latestOtp.createAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      throw new HttpException(
        'Please wait before requesting another OTP',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const otpHash = await bcrypt.hash(otp, 10);

    const html = `<p>Your OTP</p><h2>${otp}</h2><p>Valid for 2 minutes.</p>`;
    await this.sendMail(email, html);

    await this.mailEntity.delete({ email });
    await this.mailEntity.save(
      this.mailEntity.create({
        email,
        otp: otpHash,
        expiresAt: new Date(now + OTP_TTL_MS),
        attempts: 0,
      }),
    );

    return { message: 'OTP sent successfully' };
  }

  async verifyOTP(email: string, otp: string) {
    const record = await this.mailEntity.findOne({ where: { email } });

    if (!record) {
      throw new BadRequestException('OTP not found for this email');
    }

    if (record.expiresAt.getTime() <= Date.now()) {
      await this.mailEntity.remove(record);
      throw new UnauthorizedException('OTP expired');
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await this.mailEntity.remove(record);
      throw new UnauthorizedException('OTP attempt limit reached');
    }

    if (!/^\d{6}$/.test(otp) || !(await bcrypt.compare(otp, record.otp))) {
      record.attempts += 1;
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        await this.mailEntity.remove(record);
        throw new UnauthorizedException('OTP attempt limit reached');
      }
      await this.mailEntity.save(record);
      throw new UnauthorizedException('Incorrect OTP');
    }

    const verifiedEmail = await this.registeredUserEntity.findOne({
      where: { email },
    });
    if (!verifiedEmail) {
      await this.registeredUserEntity.save(
        this.registeredUserEntity.create({ email }),
      );
    }

    await this.mailEntity.remove(record);
    return { message: 'Email verified' };
  }
}
