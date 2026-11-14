/**
 * 统一 HTTP 客户端：超时、请求级重试、错误码。
 * fetch 是平台能力，这个文件只允许被 platform/ 下的适配器消费。
 */
export type HttpErrorCode = 'network_error' | 'timeout' | 'http_error' | 'invalid_response';

export const DEFAULT_TIMEOUT_MS = 8000;
/** 含首次请求的总尝试次数。 */
export const DEFAULT_MAX_ATTEMPTS = 3;
/** 首次重试等待；之后按尝试次数线性退避。 */
export const DEFAULT_RETRY_DELAY_MS = 400;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface HttpClientOptions {
  baseUrl: string;
  timeoutMs?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  /** 便于 Node 单测注入；默认取全局 fetch。 */
  fetchImpl?: typeof fetch;
}

export interface HttpRequestOptions {
  method?: HttpMethod;
  headers?: Record<string, string>;
  body?: string;
  /** 允许把指定的非 2xx 状态当作正常响应返回（如存档 409 冲突）。 */
  acceptStatus?: readonly number[];
}

export interface HttpResponse<T> {
  status: number;
  ok: boolean;
  data: T;
}

export interface HttpErrorInit {
  url: string;
  status?: number;
  body?: unknown;
  cause?: unknown;
}

export class HttpError extends Error {
  readonly code: HttpErrorCode;
  readonly url: string;
  readonly status?: number;
  readonly body?: unknown;
  readonly cause?: unknown;

  constructor(code: HttpErrorCode, message: string, init: HttpErrorInit) {
    super(message);
    this.name = 'HttpError';
    this.code = code;
    this.url = init.url;
    this.status = init.status;
    this.body = init.body;
    this.cause = init.cause;
  }
}

interface RawResponse {
  response: Response;
  data: unknown;
  parseError?: unknown;
}

export class HttpClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxAttempts: number;
  private readonly retryDelayMs: number;
  private readonly fetchImpl?: typeof fetch;

  constructor(options: HttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);
    this.retryDelayMs = Math.max(0, options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS);
    this.fetchImpl = options.fetchImpl;
  }

  async request<T>(path: string, options: HttpRequestOptions = {}): Promise<HttpResponse<T>> {
    const url = `${this.baseUrl}${path}`;
    let lastError: HttpError | undefined;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        return await this.requestOnce<T>(url, options);
      } catch (error) {
        const httpError = error instanceof HttpError ? error : toNetworkError(error, url);
        lastError = httpError;
        // 重试只发生在请求内部：等待 setTimeout 后重发，不在当帧业务循环里打转。
        if (attempt >= this.maxAttempts || !isRetryable(httpError)) {
          throw httpError;
        }
        await delay(this.retryDelayMs * attempt);
      }
    }
    throw lastError ?? toNetworkError(new Error('request failed'), url);
  }

  private async requestOnce<T>(url: string, options: HttpRequestOptions): Promise<HttpResponse<T>> {
    const fetchImpl = this.fetchImpl ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function') {
      throw new HttpError('network_error', `fetch unavailable: ${url}`, { url });
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller?.abort();
        reject(new HttpError('timeout', `request timeout after ${this.timeoutMs}ms: ${url}`, { url }));
      }, this.timeoutMs);
    });

    try {
      const raw = await Promise.race([
        this.readResponse(fetchImpl, url, options, controller?.signal),
        timeout,
      ]);
      const accepted = options.acceptStatus?.includes(raw.response.status) ?? false;
      if (!raw.response.ok && !accepted) {
        throw new HttpError('http_error', `HTTP ${raw.response.status}: ${url}`, {
          url,
          status: raw.response.status,
          body: raw.data,
        });
      }
      if (raw.parseError) {
        throw new HttpError('invalid_response', `invalid JSON response: ${url}`, {
          url,
          status: raw.response.status,
          cause: raw.parseError,
        });
      }
      return { status: raw.response.status, ok: raw.response.ok, data: raw.data as T };
    } catch (error) {
      if (error instanceof HttpError) {
        throw error;
      }
      if (timedOut) {
        throw new HttpError('timeout', `request timeout after ${this.timeoutMs}ms: ${url}`, { url, cause: error });
      }
      throw toNetworkError(error, url);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }

  private async readResponse(
    fetchImpl: typeof fetch,
    url: string,
    options: HttpRequestOptions,
    signal?: AbortSignal,
  ): Promise<RawResponse> {
    const response = await fetchImpl(url, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
      signal,
    });
    let data: unknown = null;
    let parseError: unknown;
    try {
      data = await response.json();
    } catch (error) {
      parseError = error;
    }
    return { response, data, parseError };
  }
}

export function createHttpClient(options: HttpClientOptions): HttpClient {
  return new HttpClient(options);
}

function isRetryable(error: HttpError): boolean {
  if (error.code === 'network_error' || error.code === 'timeout') {
    return true;
  }
  if (error.code === 'http_error' && error.status !== undefined) {
    return error.status === 429 || error.status >= 500;
  }
  return false;
}

function toNetworkError(error: unknown, url: string): HttpError {
  const message = error instanceof Error ? error.message : String(error);
  return new HttpError('network_error', `network request failed: ${url} (${message})`, { url, cause: error });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
