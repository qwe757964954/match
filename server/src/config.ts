function bool(v: string | undefined, fallback: boolean): boolean {
  if (v === undefined || v === '') return fallback;
  return v === '1' || v.toLowerCase() === 'true';
}

export const config = {
  port: Number(process.env.PORT ?? 8788),
  host: process.env.HOST ?? '127.0.0.1',
  jwtSecret: process.env.JWT_SECRET ?? 'change-me-hero-camp-mvp',
  tokenTtlSeconds: Number(process.env.TOKEN_TTL_SECONDS ?? 60 * 60 * 24 * 7),
  configVersion: Number(process.env.CONFIG_VERSION ?? 1),
  forceUpdate: bool(process.env.FORCE_UPDATE, false),
  memoryStore: bool(process.env.MEMORY_STORE, false),
  accountsDir: process.env.ACCOUNTS_DIR ?? 'data/accounts',
  browserOrigins: (process.env.BROWSER_ORIGINS ?? 'http://localhost:7456,http://127.0.0.1:7456').split(',').map(origin => origin.trim()),
  sqliteFile: process.env.SQLITE_FILE ?? `${process.env.DATA_FILE ?? 'data/saves.json'}.sqlite`,
  websocketBehindTlsProxy: bool(process.env.WS_BEHIND_TLS_PROXY, false),
  dataFile: process.env.DATA_FILE ?? 'data/saves.json',
  wechat: {
    appId: process.env.WECHAT_APPID ?? '',
    secret: process.env.WECHAT_SECRET ?? '',
  },
  douyin: {
    appId: process.env.DOUYIN_APPID ?? '',
    secret: process.env.DOUYIN_SECRET ?? '',
  },
};
