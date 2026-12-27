/** Limits the server enforces on every request. */
export const NAME_LENGTH = 128;
export const DESCRIPTION_LENGTH = 2000;
export const COMMENT_LENGTH = 2000;
export const MAX_AUDIENCES = 100;
export const AUDIENCE_ID = /^[A-Za-z0-9._:-]{1,128}$/;
export const MAX_NETWORKS = 100;
export const EMAIL_LENGTH = 320;
/** Projects, and single flows. Each has a limit of its own. */
export const MAX_CHOSEN_PER_AGENT_TOKEN = 100;
export const MAX_GRACE_PERIOD_MS = 31_536_000_000;
