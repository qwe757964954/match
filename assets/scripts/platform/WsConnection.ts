import { requestUuid } from './RequestUuid';
import { AccountFailure } from './AccountSession';
import {
  decodeEnvelope, encodeEnvelope, MAX_MESSAGE_BYTES, PROTOCOL_VERSION, type RequestBody, type ResultBody,
} from './WsCodec';
import type { Envelope, ErrorResult } from './WsSchema';

const REQUEST_TIMEOUT = 10_000;

interface SocketCallbacks {
  open(): void;
  message(data: unknown): void;
  end(): void;
}

interface ClientSocket {
  send(data: Uint8Array): void;
  close(): void;
}

interface MiniSocketTask {
  onOpen(callback: () => void): void;
  onMessage(callback: (event: { data: unknown }) => void): void;
  onClose(callback: () => void): void;
  onError(callback: () => void): void;
  send(options: { data: ArrayBuffer; fail: () => void }): void;
  close(options: { code: number }): void;
}

type MiniSocketApi = { connectSocket(options: { url: string; fail: () => void }): MiniSocketTask };

function openSocket(url: string, callbacks: SocketCallbacks): ClientSocket {
  const platform = globalThis as unknown as { wx?: MiniSocketApi; tt?: MiniSocketApi };
  const mini = [platform.wx, platform.tt].find(api => typeof api?.connectSocket === 'function');
  if (mini) {
    const task = mini.connectSocket({ url, fail: callbacks.end });
    task.onOpen(callbacks.open);
    task.onMessage(event => callbacks.message(event.data));
    task.onClose(callbacks.end);
    task.onError(callbacks.end);
    return {
      send: data => task.send({ data: data.buffer as ArrayBuffer, fail: callbacks.end }),
      close: () => task.close({ code: 1000 }),
    };
  }
  const socket = new WebSocket(url);
  socket.binaryType = 'arraybuffer';
  socket.onopen = callbacks.open;
  socket.onmessage = event => callbacks.message(event.data);
  socket.onclose = socket.onerror = callbacks.end;
  return { send: data => socket.send(data), close: () => socket.close(1000) };
}

export class WsBusinessError extends Error {
  constructor(readonly result: ErrorResult) { super('WebSocket business error'); }
}

interface Pending {
  operationId: string;
  result: ResultBody;
  resolve: (value: Envelope) => void;
  reject: (reason: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class WsConnection {
  readonly ready: Promise<void>;
  private socket?: ClientSocket;
  private readonly pending = new Map<string, Pending>();
  private stopped = false;
  private finishOpen?: (reason?: AccountFailure) => void;
  private heartbeat?: ReturnType<typeof setInterval>;

  constructor(url: string, private readonly disconnected: () => void) {
    this.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.close(), REQUEST_TIMEOUT);
      this.finishOpen = (reason) => {
        this.finishOpen = undefined;
        clearTimeout(timer);
        if (reason) reject(reason);
        else resolve();
      };
      try {
        this.socket = openSocket(url, {
          open: () => {
            if (this.stopped) return;
            this.finishOpen?.();
            this.heartbeat = setInterval(() => void this.ping(), 20_000);
          },
          message: data => this.receive(data),
          end: () => this.close(),
        });
        if (this.stopped) this.socket.close();
      } catch {
        this.close();
      }
    });
  }

  async request<K extends RequestBody>(
    body: K, value: NonNullable<Envelope[K]>, result: ResultBody, operationId = '',
  ): Promise<Envelope> {
    await this.ready;
    if (this.stopped) throw new AccountFailure('network');
    const id = requestUuid();
    let bytes: Uint8Array;
    try {
      bytes = encodeEnvelope({ protocol_version: PROTOCOL_VERSION, request_id: id, operation_id: operationId || undefined, [body]: value });
      if (bytes.length > MAX_MESSAGE_BYTES) throw new RangeError('message too large');
    } catch {
      throw new AccountFailure('invalidInput');
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new AccountFailure('network'));
      }, REQUEST_TIMEOUT);
      this.pending.set(id, { operationId, result, resolve, reject, timer });
      try {
        this.socket!.send(bytes);
      } catch {
        this.close();
      }
    });
  }

  close(reason = new AccountFailure('network')): void {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.heartbeat);
    this.finishOpen?.(reason);
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(reason);
    }
    this.pending.clear();
    try { this.socket?.close(); } catch { /* already closed */ }
    this.disconnected();
  }

  private receive(data: unknown): void {
    if (this.stopped) return;
    try {
      if (!(data instanceof ArrayBuffer) && !ArrayBuffer.isView(data)) throw new TypeError('binary frame required');
      const bytes = data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const envelope = decodeEnvelope(bytes);
      const call = this.pending.get(envelope.request_id ?? '');
      if (!call) return;
      if (envelope.protocol_version !== PROTOCOL_VERSION || (envelope.operation_id ?? '') !== call.operationId) {
        throw new RangeError('invalid response correlation');
      }
      if (!envelope.error && envelope[call.result] === undefined) throw new RangeError('unexpected response');
      this.pending.delete(envelope.request_id!);
      clearTimeout(call.timer);
      if (envelope.error) call.reject(new WsBusinessError(envelope.error));
      else call.resolve(envelope);
    } catch {
      this.close(new AccountFailure('invalidResponse'));
    }
  }

  private async ping(): Promise<void> {
    const nonce = requestUuid();
    try {
      const result = await this.request('ping', { nonce }, 'pong');
      if (result.pong?.nonce === nonce) return;
    } catch {
      // A missing pong means the socket can no longer carry business requests.
    }
    this.close();
  }
}
