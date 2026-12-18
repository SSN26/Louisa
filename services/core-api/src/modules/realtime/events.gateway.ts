import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: { origin: '*' }, namespace: '/ws/lab' })
export class EventsGateway {
  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('joinTenant')
  handleJoinTenant(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { tenantId: string }
  ) {
    if (payload?.tenantId) {
      client.join(`tenant:${payload.tenantId}`);
    }
    return { joined: payload?.tenantId || null };
  }

  emitTenantEvent(tenantId: string, event: string, data: unknown) {
    if (this.server) {
      this.server.to(`tenant:${tenantId}`).emit(event, data);
    }
  }
}
