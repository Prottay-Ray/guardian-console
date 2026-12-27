import { createHash, createHmac, randomUUID } from 'node:crypto';

export interface Connection {
  serverUrl: string;
  serviceName: string;
  credentialId: string;
  secret: string;
}

interface DeliveredFlow {
  /** The version that waits. */
  nextVersionId: string | null;
  /** What new runs use. `null` while the first version waits. */
  publishedVersionId: string | null;
  previousVersionId: string | null;
  versionIds: string[];
}

interface InstanceState {
  serverSideStorage?: 'REDIS' | null;
  /** The keys of stages that fit nothing in the application. */
  unhandled?: string[];
  /** The keys of stages that had a request since the last report. */
  matched?: string[];
  /** The service lets everything through, by its own configuration. */
  monitoredByService?: boolean;
  /** Why no version can be used, and whether an older one goes on. */
  unusable?: { problem: string; usesOlderVersion: boolean };
}

/** One running instance of a service, which asks for its flows like the Guardian SDK does. */
export class SdkInstance {
  private readonly id = randomUUID();
  private snapshot: string | null = null;
  private versionIds: string[] = [];

  constructor(private readonly connection: Connection) {}

  /** Also tells the server which flows this instance has, as they came with the last answer. */
  async pull(): Promise<void> {
    const response = await this.send('GET', '/sdk/v1/flows', '');
    this.snapshot = response.headers.get('ETag') ?? this.snapshot;
    if (response.status === 200) {
      const { flows } = (await response.json()) as { flows: DeliveredFlow[] };
      // Those that wait come first, because the server waits for them.
      const named = (['nextVersionId', 'publishedVersionId', 'previousVersionId'] as const).flatMap(
        (field) => flows.flatMap((it) => it[field] ?? []),
      );
      this.versionIds = [...new Set([...named, ...flows.flatMap((it) => it.versionIds)])];
    }
  }

  /** Gets what is new, says that it is there, and then whether it can be used. */
  async update(state: InstanceState = {}): Promise<void> {
    await this.pull();
    await this.pull();
    await this.report(state);
  }

  /** Tells the server whether this instance can use what it has. The same is true for every version. */
  async report(state: InstanceState = {}): Promise<void> {
    const { serverSideStorage = 'REDIS', unhandled = [], matched = [], unusable } = state;
    const versions = this.versionIds.map((flowVersionId) => ({
      flowVersionId,
      problem: unusable?.problem ?? null,
      usesOlderVersion: unusable?.usesOlderVersion ?? null,
      monitoredByService: state.monitoredByService ?? false,
      unhandledStageKeys: unhandled,
      matchedStageKeys: matched,
    }));
    const body = JSON.stringify({ serverSideStorage, versions });
    await this.send('POST', '/sdk/v1/instance-state', body);
  }

  private async send(method: 'GET' | 'POST', path: string, body: string): Promise<Response> {
    const { serverUrl, serviceName, credentialId, secret } = this.connection;
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const hash = createHash('sha256').update(body).digest('hex');
    const signed = [
      ...['GUARDIAN-HMAC-SHA256-V1', method, path, '', hash, serviceName, credentialId],
      ...[timestamp, nonce, this.id, ''],
    ].join('\n');
    const key = Buffer.from(secret, 'base64url');
    const response = await fetch(serverUrl + path, {
      method,
      body: body || undefined,
      headers: {
        'User-Agent': 'guardian-java-sdk/1.0.0',
        'X-Service-Name': serviceName,
        'X-Credential-ID': credentialId,
        'X-Instance-Identifier': this.id,
        'X-Timestamp': timestamp,
        'X-Nonce': nonce,
        'X-Signature': createHmac('sha256', key).update(signed).digest('base64url'),
        ...(body && { 'Content-Type': 'application/json' }),
        ...(method === 'GET' && this.snapshot && { 'If-None-Match': this.snapshot }),
      },
    });
    if (!response.ok && response.status !== 304) {
      throw new Error(`${response.status} ${await response.text()}`);
    }
    return response;
  }
}
