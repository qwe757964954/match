import { describe, expect, it, vi } from 'vitest';
import {
  AccountFailure, AccountSession, GUEST_SAVE_KEY, type AccountGateway,
} from '../../assets/scripts/platform/AccountSession';
import { createDefaultProgress, SAVE_STORAGE_KEY, type CloudSavePayload } from '../../assets/scripts/platform/PlatformTypes';

const credentials = { account: 'Alice', password: 'test-only' };
const save = (stage: number): CloudSavePayload => ({
  version: 1,
  updatedAt: 100,
  progress: { ...createDefaultProgress(), mainlineStage: stage },
});

function setup(overrides: Partial<AccountGateway> = {}, configured = true) {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const api = {
    login: vi.fn(async ({ account }) => ({ userId: account.toLowerCase(), account, token: `token-${account}` })),
    register: vi.fn(async () => {}),
    load: vi.fn(async (_token: string): Promise<CloudSavePayload | null> => null),
    save: vi.fn(async (_token: string, payload: CloudSavePayload) => payload),
    revoke: vi.fn(async () => {}),
    importGuest: vi.fn(async (_token: string, _id: string, payload: CloudSavePayload) => ({ status: 'imported' as const, save: payload })),
    ...overrides,
  } satisfies AccountGateway;
  const errors = vi.fn();
  const session = new AccountSession(storage, errors, configured ? api : undefined);
  return { session, storage, values, api, errors };
}

describe('account saves and session scope', () => {
  it('plays and reloads separate guest progress with the service unavailable', async () => {
    const { session, values, api } = setup({}, false);
    values.set(SAVE_STORAGE_KEY, JSON.stringify(save(20)));
    expect(session.playAsGuest().mainlineStage).toBe(1);
    session.saveProgress(session.scope, save(4).progress, true);
    expect(session.playAsGuest().mainlineStage).toBe(4);
    await expect(session.login(credentials)).rejects.toMatchObject({ code: 'unavailable' });
    expect(session.account).toBeNull();
    expect(api.save).not.toHaveBeenCalled();
    expect(JSON.parse(values.get(SAVE_STORAGE_KEY)!).progress.mainlineStage).toBe(20);
  });

  it('preserves the guest backup and uses server-owned progress when a cloud save exists', async () => {
    const { session, values, api } = setup({ load: async () => save(10) });
    values.set(GUEST_SAVE_KEY, JSON.stringify(save(4)));
    await expect(session.login(credentials)).resolves.toMatchObject({ progress: { mainlineStage: 10 } });
    expect(JSON.parse(values.get('hero_camp_match3_guest_backup_v1')!).save.progress.mainlineStage).toBe(4);
    expect(JSON.parse(values.get('hero_camp_match3_account_v1:alice')!).progress.mainlineStage).toBe(10);
    expect(api.importGuest).not.toHaveBeenCalled();
  });

  it('skips import without writing the guest save or automatically uploading a fresh save', async () => {
    const { session, values, api } = setup();
    values.set(GUEST_SAVE_KEY, JSON.stringify(save(4)));
    await expect(session.login(credentials)).resolves.toEqual({ status: 'offerImport', pending: false });
    expect(session.startFresh()).toMatchObject({ progress: { mainlineStage: 1 } });
    expect(api.importGuest).not.toHaveBeenCalled();
    expect(api.save).not.toHaveBeenCalled();
    expect(JSON.parse(values.get(GUEST_SAVE_KEY)!).progress.mainlineStage).toBe(4);
  });

  it('replays a pending import across sessions and blocks transfer to a second account', async () => {
    const importGuest = vi.fn<AccountGateway['importGuest']>()
      .mockRejectedValueOnce(new AccountFailure('network'))
      .mockResolvedValueOnce({ status: 'imported', save: save(4) });
    const { session, storage, values, api, errors } = setup({ importGuest });
    values.set(GUEST_SAVE_KEY, JSON.stringify(save(4)));
    await session.login(credentials);
    await expect(session.importGuest()).rejects.toMatchObject({ code: 'network' });
    await session.logout();

    const reopened = new AccountSession(storage, errors, { ...api, load: async () => save(4) });
    await expect(reopened.login(credentials)).resolves.toEqual({ status: 'offerImport', pending: true });
    expect(() => reopened.startFresh()).toThrow(AccountFailure);
    await expect(reopened.importGuest()).resolves.toMatchObject({ progress: { mainlineStage: 4 } });
    expect(importGuest.mock.calls[0]).toEqual(importGuest.mock.calls[1]);
    await expect(reopened.importGuest()).rejects.toBeInstanceOf(AccountFailure);
    await reopened.logout();

    await expect(session.login({ ...credentials, account: 'Bob' })).resolves.toMatchObject({ status: 'ready' });
    await expect(session.importGuest()).rejects.toBeInstanceOf(AccountFailure);
    expect(importGuest).toHaveBeenCalledTimes(2);
  });

  it('uses the cloud save when one is created after the import prompt', async () => {
    const { session, values } = setup({ importGuest: async () => ({ status: 'cloudExists', save: save(9) }) });
    values.set(GUEST_SAVE_KEY, JSON.stringify(save(4)));
    await session.login(credentials);
    await expect(session.importGuest()).resolves.toMatchObject({ progress: { mainlineStage: 9 } });
    expect(JSON.parse(values.get('hero_camp_match3_guest_backup_v1')!)).toEqual({ save: save(4) });
  });

  it('ignores an old write response after logout and switching users', async () => {
    let resolveSave!: (payload: CloudSavePayload) => void;
    const { session, values, errors } = setup({
      load: async (token) => save(token === 'token-Alice' ? 2 : 8),
      save: () => new Promise((resolve) => { resolveSave = resolve; }),
    });
    await session.login(credentials);
    const aliceScope = session.scope;
    session.saveProgress(aliceScope, save(3).progress, true);
    await session.logout();
    await session.login({ ...credentials, account: 'Bob' });
    resolveSave(save(7));
    await Promise.resolve();
    await Promise.resolve();
    session.saveProgress(aliceScope, save(20).progress, true);
    expect(JSON.parse(values.get('hero_camp_match3_account_v1:alice')!).progress.mainlineStage).toBe(3);
    expect(JSON.parse(values.get('hero_camp_match3_account_v1:bob')!).progress.mainlineStage).toBe(8);
    expect(errors).not.toHaveBeenCalled();
  });

  it('retains the session on revoke failure and clears it when expiry is confirmed', async () => {
    const revoke = vi.fn().mockRejectedValueOnce(new AccountFailure('network'))
      .mockRejectedValueOnce(new AccountFailure('expired'));
    const { session } = setup({ revoke });
    await session.login(credentials);
    await expect(session.logout()).rejects.toMatchObject({ code: 'network' });
    expect(session.account).toBe('Alice');
    await expect(session.logout()).rejects.toMatchObject({ code: 'expired' });
    expect(session.account).toBeNull();
    expect(session.playAsGuest().mainlineStage).toBe(1);
  });
});


describe('unacknowledged account save protection', () => {
  it('blocks cloud reload after a failed upload across sessions', async () => {
    const { session, storage, values, api, errors } = setup({
      load: async () => save(2),
      save: vi.fn().mockRejectedValue(new AccountFailure('network')),
    });
    await session.login(credentials);
    session.saveProgress(session.scope, save(3).progress, true);
    await vi.waitFor(() => expect(errors).toHaveBeenCalledWith('network'));
    expect(api.save).toHaveBeenCalledTimes(1);
    const local = values.get('hero_camp_match3_account_v1:alice');
    await session.logout();
    const reopened = new AccountSession(storage, errors, api);
    await expect(reopened.login(credentials)).rejects.toMatchObject({ code: 'saveConflict' });
    expect(values.get('hero_camp_match3_account_v1:alice')).toBe(local);
    expect(JSON.parse(local!).progress.mainlineStage).toBe(3);
    expect(api.save).toHaveBeenCalledTimes(1);
  });

  it('does not let an older acknowledgement discard a newer failed save', async () => {
    let acknowledge!: (payload: CloudSavePayload) => void;
    const upload = vi.fn<AccountGateway['save']>()
      .mockImplementationOnce(() => new Promise(resolve => { acknowledge = resolve; }))
      .mockRejectedValueOnce(new AccountFailure('network'));
    const { session, storage, values, api, errors } = setup({ load: async () => save(2), save: upload });
    await session.login(credentials);
    session.saveProgress(session.scope, save(3).progress, true);
    session.saveProgress(session.scope, save(4).progress, true);
    acknowledge(save(3));
    await vi.waitFor(() => expect(errors).toHaveBeenCalledWith('network'));
    await session.logout();
    const reopened = new AccountSession(storage, errors, api);
    await expect(reopened.login(credentials)).rejects.toMatchObject({ code: 'saveConflict' });
    expect(JSON.parse(values.get('hero_camp_match3_account_v1:alice')!).progress.mainlineStage).toBe(4);
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('allows normal reload after acknowledgement and isolates other accounts', async () => {
    const upload = vi.fn<AccountGateway['save']>()
      .mockRejectedValueOnce(new AccountFailure('network'))
      .mockImplementation(async (_token, payload) => payload);
    const { session, storage, api, errors } = setup({ load: async () => save(2), save: upload });
    await session.login(credentials);
    session.saveProgress(session.scope, save(3).progress, true);
    await vi.waitFor(() => expect(errors).toHaveBeenCalledWith('network'));
    await session.logout();
    await expect(session.login({ ...credentials, account: 'Bob' })).resolves.toMatchObject({ progress: { mainlineStage: 2 } });
    session.saveProgress(session.scope, save(5).progress, true);
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
    await session.logout();
    const reopened = new AccountSession(storage, errors, api);
    await expect(reopened.login({ ...credentials, account: 'Bob' })).resolves.toMatchObject({ progress: { mainlineStage: 2 } });
    await reopened.logout();
    await expect(reopened.login(credentials)).rejects.toMatchObject({ code: 'saveConflict' });
  });
});
