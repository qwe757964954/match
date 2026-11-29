import type { Platform } from './save.js';

/** Authenticated player session derived from validated bearer credentials. */
export interface PlayerSession {
  openId: string;
  platform: Platform | 'account';
}
