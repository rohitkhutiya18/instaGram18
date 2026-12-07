import { Module } from '@nestjs/common';
import { VideoCallService } from './video-call.service';
import { ChatModule } from 'src/chat/chat.module';
import { SocketService } from 'src/chat/socket.service';
import { WsguardGuard } from './videoCallGaurd/wsguard.guard';
import { JwtModule } from '@nestjs/jwt/dist/jwt.module';
@Module({
  imports: [ChatModule,JwtModule.register({
      secret:`${process.env.accessTokenSecret}`,
      signOptions:{
        expiresIn:"60m"}
    })],
  controllers: [],
  providers: [VideoCallService,SocketService,WsguardGuard],
})
export class VideoCallModule {}
