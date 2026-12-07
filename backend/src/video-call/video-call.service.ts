import { Injectable } from '@nestjs/common';
export type CallStatus = 'ringing' | 'accepted' | 'rejected';

export interface CallData {
  callId: string;
  callerId: string;
  receiverId: string;
  callType: 'audio' | 'video';
  status: CallStatus;
  createdAt: Date;
}

@Injectable()
export class VideoCallService {
  private calls = new Map<string, CallData>();

  async createCall(data: Omit<CallData, 'createdAt'>) {
    const callData: CallData = {
      ...data,
      createdAt: new Date(),
    };
    this.calls.set(callData.callId, callData);
    return callData;
  }

  async getCall(callId: string) {
    return this.calls.get(callId);
  }

  updateStatus(callId: string, status: CallStatus) {
    const call = this.calls.get(callId);

    if (!call) return null;

    call.status = status;

    return call;
  }

  removeCall(callId: string) {
    return this.calls.delete(callId);
  }
}
