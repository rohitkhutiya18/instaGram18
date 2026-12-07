import { UseGuards } from '@nestjs/common';
import { CallData, VideoCallService } from './video-call.service';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';

import { SocketService } from 'src/chat/socket.service';
import { Server } from 'socket.io';
import { AuthenticatedSocket } from 'src/chat/dto/authenticatedSocket.interface';
import { randomUUID } from 'crypto';
import { WsguardGuard } from 'src/chat/wsguard/wsguard.guard';

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
})
@UseGuards(WsguardGuard)
export class VideoCallController {
  constructor(
    private readonly videoCallService: VideoCallService,
    private readonly socketService: SocketService,
  ) {}

  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('call:initiate')
  @UseGuards(WsguardGuard)
  async initateCall(
    @ConnectedSocket() client: Partial<AuthenticatedSocket>,
    @MessageBody()
    payload: {
      receiverId: string;
      callType: 'audio' | 'video';
    },
  ) {
    const callerId = client.user?.id;

    if (!callerId || !client.id) {
      return;
    }
    this.socketService.mapUser(callerId, client.id);

    const receiverClientId = this.socketService.getClient(payload.receiverId);

    if (!receiverClientId) {
      return {
        message: 'Receiver is not online',
      };
    }

    const callId = randomUUID();
    const callData = await this.videoCallService.createCall({
      callId,
      callerId,
      receiverId: payload.receiverId,
      callType: payload.callType,
      status: 'ringing',
    });
    this.server.to(receiverClientId).emit('incomingCall', callData);
    return {
      message: 'Call initiated',
      callId
    };
  }

  
@SubscribeMessage('call:accept')
async acceptCall(
  @ConnectedSocket() client: Partial<AuthenticatedSocket>,
  @MessageBody() payload: { callId: string },
) {
  const receiverId = client.user?.id;

  if (!receiverId) {
    throw new WsException('Unauthorized');
  }

  const call : CallData | undefined = await this.videoCallService.getCall(payload.callId);

  if (!call) {
    throw new WsException('Call not found');
  }


  if (call?.receiverId !== receiverId) {
    throw new WsException('You are not allowed to accept this call');
  }

  if (call?.status !== 'ringing') {
    throw new WsException('Call is no longer available');
  }

  const callerSocketId =
    this.socketService.getClient(call.callerId);

  if (!callerSocketId) {
    this.videoCallService.removeCall(call.callId);
    throw new WsException('Caller is offline');
  }

  const updatedCall = this.videoCallService.updateStatus(
    call.callId,
    'accepted',
  );


  this.server.to(callerSocketId).emit('call:accepted', {
    callId: updatedCall!.callId,
    callerId: updatedCall!.callerId,
    receiverId: updatedCall!.receiverId,
    callType: updatedCall!.callType,
    status: updatedCall!.status,
  });

  return {
    message: 'Call accepted',
    callId: call.callId,
  };
}


@SubscribeMessage('call:reject')
async rejectCall(
  @ConnectedSocket() client: Partial<AuthenticatedSocket>,
  @MessageBody() payload: { callId: string },
) {
  const receiverId = client.user?.id;

  if (!receiverId) {
    throw new WsException('Unauthorized');
  }

  const call : CallData | undefined = await this.videoCallService.getCall(payload.callId);

  if (!call) {
    throw new WsException('Call not found');
  }

  // Only the receiver can reject.
  if (call.receiverId !== receiverId) {
    throw new WsException('You cannot reject this call');
  }

  if (call.status !== 'ringing') {
    throw new WsException('Call is no longer available');
  }

  this.videoCallService.updateStatus(
    call.callId,
    'rejected',
  );

  const callerSocketId =
    this.socketService.getClient(call.callerId);

  if (callerSocketId) {
    this.server.to(callerSocketId).emit('call:rejected', {
      callId: call.callId,
      receiverId,
      status: 'rejected',
    });
  }

  this.videoCallService.removeCall(call.callId);

  return {
    message: 'Call rejected',
    callId: call.callId,
  };
}
@SubscribeMessage('call:offer')
async sendOffer(
  @ConnectedSocket() client: Partial<AuthenticatedSocket>,
  @MessageBody() payload: {
    callId: string;
    offer: RTCSessionDescriptionInit;
  },
) {
  const callerId = client.user?.id;

  if (!callerId) {
    throw new WsException('Unauthorized');
  }

  const call : CallData | undefined = await this.videoCallService.getCall(payload.callId);

  if (!call || call.status !== 'accepted') {
    throw new WsException('Call is not active');
  }

  // Only the caller creates the initial offer.
  if (call.callerId !== callerId) {
    throw new WsException('Only caller can send offer');
  }

  if (!payload.offer?.sdp || payload.offer.type !== 'offer') {
    throw new WsException('Invalid SDP offer');
  }

  const receiverSocketId =
    this.socketService.getClient(call.receiverId);

  if (!receiverSocketId) {
    throw new WsException('Receiver is offline');
  }

  this.server.to(receiverSocketId).emit('call:offer', {
    callId: call.callId,
    offer: payload.offer,
  });

  return { message: 'Offer sent successfully' };
}
@SubscribeMessage('call:answer')
async sendAnswer(
  @ConnectedSocket() client: Partial<AuthenticatedSocket>,
  @MessageBody() payload: {
    callId: string;
    answer: RTCSessionDescriptionInit;
  },
) {
  const receiverId = client.user?.id;

  if (!receiverId) {
    throw new WsException('Unauthorized');
  }

  const call : CallData | undefined = await this.videoCallService.getCall(payload.callId);

  if (!call || call.status !== 'accepted') {
    throw new WsException('Call is not active');
  }

  // Only the receiver answers the initial offer.
  if (call.receiverId !== receiverId) {
    throw new WsException('Only receiver can send answer');
  }

  if (!payload.answer?.sdp || payload.answer.type !== 'answer') {
    throw new WsException('Invalid SDP answer');
  }

  const callerSocketId =
    this.socketService.getClient(call.callerId);

  if (!callerSocketId) {
    throw new WsException('Caller is offline');
  }

  this.server.to(callerSocketId).emit('call:answer', {
    callId: call.callId,
    answer: payload.answer,
  });

  return { message: 'Answer sent successfully' };
}

@SubscribeMessage('call:end')
async endCall(
  @ConnectedSocket() client: Partial<AuthenticatedSocket>,
  @MessageBody() payload: { callId: string },
) {
  const userId = client.user?.id;

  if (!userId) {
    throw new WsException('Unauthorized');
  }

  const call = await this.videoCallService.getCall(payload.callId);

  if (!call) {
    throw new WsException('Call not found');
  }

  if (call.callerId !== userId && call.receiverId !== userId) {
    throw new WsException('You are not allowed to end this call');
  }

  const otherUserId =
    call.callerId === userId ? call.receiverId : call.callerId;
  const otherSocketId = this.socketService.getClient(otherUserId);

  if (otherSocketId) {
    this.server.to(otherSocketId).emit('call:ended', {
      callId: call.callId,
      userId,
    });
  }

  this.videoCallService.removeCall(call.callId);

  return { message: 'Call ended', callId: call.callId };
}
}
