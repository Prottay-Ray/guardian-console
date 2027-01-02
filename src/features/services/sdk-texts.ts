import { version } from '../../../package.json';

/* What a Spring Boot application needs to use Guardian. docs/reference/sdk-properties.md of guardian has the names. */

/** Server, console and SDK share one version number. */
export const SDK_VERSION = version;
export const IS_PUBLISHED = !version.endsWith('-SNAPSHOT');

const GROUP = 'io.github.prottay-ray';
const STARTER = 'guardian-spring-boot-starter';

/** Spring reads these two by themselves, so no file has to mention them. */
export const SECRET_VARIABLE = 'GUARDIAN_CREDENTIAL_SECRET';
export const KEY_VARIABLE = 'GUARDIAN_KEYS_K1';
/** Server-side storage. Its address can contain a password, so it is not a setting for a file. */
export const REDIS_VARIABLE = 'GUARDIAN_REDIS_URL';
export const REDIS_CLIENT = 'io.lettuce:lettuce-core';
export const KEY_COMMAND = 'openssl rand -base64 32';
export const REDIS_GUIDE =
  'https://github.com/Prottay-Ray/guardian/blob/main/docs/java-sdk/server-side-storage.md';
export const EXAMPLE_ADDRESS = 'https://guardian.example.com';

export const BUILD_TOOLS = ['gradle', 'maven'] as const;
export type BuildTool = (typeof BUILD_TOOLS)[number];

export function dependencyFor(tool: BuildTool): string {
  return tool === 'gradle'
    ? `implementation("${GROUP}:${STARTER}:${SDK_VERSION}")`
    : `<dependency>
  <groupId>${GROUP}</groupId>
  <artifactId>${STARTER}</artifactId>
  <version>${SDK_VERSION}</version>
</dependency>`;
}

export const FORMATS = ['properties', 'yaml', 'environment'] as const;
export type Format = (typeof FORMATS)[number];

interface Connection {
  serviceName: string;
  credentialId: number;
  /** Address of guardian-server, or an empty text while it is not known. */
  address: string;
}

/** Everything that is not secret, so all of it may be in a file that people commit. */
export function settingsFor(format: Format, connection: Connection): string {
  const values: [string, string][] = [
    ['service-name', connection.serviceName],
    ['server-url', connection.address.trim() || EXAMPLE_ADDRESS],
    ['credential-id', String(connection.credentialId)],
  ];
  switch (format) {
    case 'properties':
      return values.map(([name, value]) => `guardian.${name}=${value}`).join('\n');
    case 'yaml':
      return ['guardian:', ...values.map(([name, value]) => `  ${name}: "${value}"`)].join('\n');
    case 'environment':
      return values
        .map(([name, value]) => `GUARDIAN_${name.replace('-', '_').toUpperCase()}=${value}`)
        .join('\n');
  }
}
