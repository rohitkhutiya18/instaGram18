import { Test, TestingModule } from '@nestjs/testing';
import { VideoCallController } from './video-call.controller';
import { VideoCallService } from './video-call.service';
import { SocketService } from 'src/chat/socket.service';
import { WsguardGuard } from 'src/chat/wsguard/wsguard.guard';

describe('VideoCallController', () => {
  let controller: VideoCallController;

  beforeEach(async () => {
    const moduleBuilder = Test.createTestingModule({
      controllers: [VideoCallController],
      providers: [
        VideoCallService,
        {
          provide: SocketService,
          useValue: { getClient: jest.fn() },
        },
      ],
    });
    moduleBuilder.overrideGuard(WsguardGuard).useValue({
      canActivate: jest.fn(() => true),
    });
    const module: TestingModule = await moduleBuilder.compile();

    controller = module.get<VideoCallController>(VideoCallController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
