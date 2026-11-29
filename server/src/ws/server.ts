import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  decodeEnvelope, encodeEnvelope, InvalidEnvelopeBody, MAX_MESSAGE_BYTES, PROTOCOL_VERSION,
} from '../../../assets/scripts/platform/WsCodec.js';
import { ErrorCode, type Envelope } from '../../../assets/scripts/platform/WsSchema.js';
import { config } from '../config.js';
import { dispatch, failure } from './dispatch.js';

export function attachWebSocket(server: Server): void {
  const options = { noServer: true, maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false, closeTimeout: 5_000 };
  const wss = new WebSocketServer(options);
  server.on('upgrade', (request, socket, head) => {
    const address = request.socket.remoteAddress ?? '';
    const local = address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
    const origin = request.headers.origin;
    const allowedOrigin = !origin || config.browserOrigins.includes(origin);
    const tlsProxy = config.websocketBehindTlsProxy && local && request.headers['x-forwarded-proto'] === 'https';
    if (request.url !== '/v1/ws' || !allowedOrigin || !local || (config.websocketBehindTlsProxy && !tlsProxy)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    const forwarded = request.headers['x-forwarded-for'];
    const ip = tlsProxy && typeof forwarded === 'string' ? forwarded.trim() : address;
    wss.handleUpgrade(request, socket, head, ws => wss.emit('connection', ws, request, ip));
  });

  const active = new Set<WebSocket>();
  const idleSweep = setInterval(() => {
    for (const ws of wss.clients) {
      if (active.delete(ws)) ws.ping();
      else ws.terminate();
    }
  }, 30_000).unref();
  server.once('close', () => {
    clearInterval(idleSweep);
    for (const ws of wss.clients) ws.terminate();
    wss.close();
  });

  wss.on('connection', (ws: WebSocket, _request: unknown, ip: string) => {
    const state = { ip };
    let pending = 0;
    let queue = Promise.resolve();
    active.add(ws);
    ws.on('pong', () => active.add(ws));
    ws.on('close', () => active.delete(ws));
    ws.on('error', () => { /* ws sets frame-level close codes, including 1009. */ });

    function reply(request: Envelope, response: Envelope): void {
      if (ws.readyState !== WebSocket.OPEN) return;
      const bytes = encodeEnvelope({
        protocol_version: request.protocol_version ?? 0,
        request_id: request.request_id ?? '',
        operation_id: request.operation_id ?? '',
        ...response,
      });
      if (bytes.length > MAX_MESSAGE_BYTES || ws.bufferedAmount + bytes.length > MAX_MESSAGE_BYTES * 2) {
        ws.close(1009);
        return;
      }
      ws.send(bytes, { binary: true });
    }

    ws.on('message', (data, binary) => {
      if (!binary) {
        ws.close(1003);
        return;
      }
      if (++pending > 16) {
        ws.close(1008);
        return;
      }
      queue = queue.then(async () => {
        if (ws.readyState !== WebSocket.OPEN) return;
        let request: Envelope;
        let multipleBodies = false;
        try {
          const bytes = Array.isArray(data) ? Buffer.concat(data) : new Uint8Array(data);
          request = decodeEnvelope(bytes);
        } catch (error) {
          if (!(error instanceof InvalidEnvelopeBody)) {
            ws.close(1003);
            return;
          }
          request = error.envelope;
          multipleBodies = true;
        }
        if (request.protocol_version !== PROTOCOL_VERSION) {
          reply(request, failure(ErrorCode.UNSUPPORTED_PROTOCOL));
          ws.close(1008);
          return;
        }
        if (multipleBodies || request.error || request.auth_result || request.session_result ||
            request.logout_result || request.config_result || request.save_result || request.pong) {
          reply(request, failure(ErrorCode.INVALID_BODY));
          ws.close(1008);
          return;
        }
        try {
          reply(request, await dispatch(request, state));
        } catch {
          console.error('[hero-camp-server] WebSocket request failed');
          reply(request, failure(ErrorCode.INTERNAL_ERROR));
        }
      }).catch(() => ws.close(1011)).finally(() => { pending--; });
    });
  });
}
