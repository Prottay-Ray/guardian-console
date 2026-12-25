import { request } from '../client';
import type { MasterKey } from '../types';

/** For administrators. Neither of them ever answers with a key, only with its ID. */
export const masterKeysApi = {
  list: () => request<{ items: MasterKey[] }>('GET', '/api/v1/master-keys'),
  /** Encrypts all secrets again with the active key. The secrets stay the same. */
  reEncrypt: () => request<{ items: MasterKey[] }>('POST', '/api/v1/master-keys/re-encrypt'),
};
