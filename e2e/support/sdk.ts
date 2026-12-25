import { createHash, createHmac, randomUUID } from 'node:crypto';

const FLOWS = '/sdk/v1/flows';

interface Connection {
  serverUrl: string;
  serviceName: string;
  credentialId: string;
  secret: string;
}

/** One running instance of a service, which asks for its flows like the Guardian SDK does. */
export class SdkInstance {
  private readonly id = randomUUID();
  private snapshot: string | null = null;

  constructor(private readonly connection: Connection) {}

  /** Also tells the server which flows this instance has, as they came with the last answer. */
  async pull(): Promise<void> {
    const { serverUrl, serviceName, credentialId, secret } = this.connection;
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const body = createHash('sha256').update('').digest('hex');
    const signed = [
      ...['GUARDIAN-HMAC-SHA256-V1', 'GET', FLOWS, '', body, serviceName, credentialId],
      ...[timestamp, nonce, this.id, ''],
    ].join('\n');
    const key = Buffer.from(secret, 'base64url');
    const response = await fetch(serverUrl + FLOWS, {
      headers: {
        'User-Agent': 'guardian-java-sdk/1.0.0',
        'X-Service-Name': serviceName,
        'X-Credential-ID': credentialId,
        'X-Instance-Identifier': this.id,
        'X-Timestamp': timestamp,
        'X-Nonce': nonce,
        'X-Signature': createHmac('sha256', key).update(signed).digest('base64url'),
        ...(this.snapshot && { 'If-None-Match': this.snapshot }),
      },
    });
    if (!response.ok && response.status !== 304) {
      throw new Error(`${response.status} ${await response.text()}`);
    }
    this.snapshot = response.headers.get('ETag') ?? this.snapshot;
  }
}
