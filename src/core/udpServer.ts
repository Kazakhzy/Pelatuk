// Pendengar UDP buat mod game. Sengaja cuma dengerin dari komputer ini sendiri (127.0.0.1).
import dgram from 'node:dgram';
import type { UdpStatus } from '../shared/types.ts';

export const DEFAULT_DSX_PORT = 6969;
const MAX_PACKET_BYTES = 16 * 1024;

export interface UdpReply {
  isControllerConnected: boolean;
  batteryLevel: number;
}

export class ModUdpServer {
  private socket: dgram.Socket | null = null;
  private status: UdpStatus;
  private readonly onPacket: (packet: unknown) => UdpReply;
  private readonly onStatus: (status: UdpStatus) => void;

  constructor(
    port: number,
    onPacket: (packet: unknown) => UdpReply,
    onStatus: (status: UdpStatus) => void,
  ) {
    this.status = { port, listening: false, error: null };
    this.onPacket = onPacket;
    this.onStatus = onStatus;
  }

  getStatus(): UdpStatus {
    return this.status;
  }

  start(): void {
    const socket = dgram.createSocket('udp4');
    this.socket = socket;

    socket.on('error', (err: NodeJS.ErrnoException) => {
      const error =
        err.code === 'EADDRINUSE'
          ? `Port ${this.status.port} lagi dipakai app lain (DSX masih jalan?)`
          : err.message;
      this.setStatus({ ...this.status, listening: false, error });
      socket.close();
      this.socket = null;
    });

    socket.on('listening', () => {
      this.setStatus({ ...this.status, listening: true, error: null });
    });

    socket.on('message', (data, sender) => {
      if (data.length > MAX_PACKET_BYTES) return;
      let packet: unknown;
      try {
        packet = JSON.parse(data.toString('utf8'));
      } catch {
        return; // bukan JSON, bukan buat kita
      }
      const reply = this.onPacket(packet);
      // Mod DSX nunggu balasan berbentuk begini.
      const response = JSON.stringify({
        Status: 'DSX Received UDP Instructions',
        TimeReceived: new Date().toISOString(),
        isControllerConnected: reply.isControllerConnected,
        BatteryLevel: reply.batteryLevel,
      });
      socket.send(response, sender.port, sender.address, () => {});
    });

    socket.bind(this.status.port, '127.0.0.1');
  }

  stop(): void {
    this.socket?.close();
    this.socket = null;
  }

  private setStatus(status: UdpStatus): void {
    this.status = status;
    this.onStatus(status);
  }
}
