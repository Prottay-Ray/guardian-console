import { refreshCsrfToken, request } from '../client';
import type {
  AuthOptions,
  InvitedUser,
  Page,
  PasswordLink,
  PasswordLinkCheck,
  User,
  UserRole,
  UserStatus,
} from '../types';
import type { PageRequest } from './paging';

interface NewPassword {
  userId: number;
  token: string;
  /** Only for a link that was emailed. A text, because it can start with 0. */
  code?: string;
  password: string;
}

export const authApi = {
  /**
   * Where the browser goes to sign in with the identity provider. It comes back to this path of the
   * console, or to the sign-in page with an error. Confirming keeps the session.
   */
  providerUrl: (path: string, purpose: 'sign-in' | 'confirm') => {
    // The server takes no fragment, and would lead home instead.
    const returnTo = path.replace(/#.*/, '');
    const query = new URLSearchParams({
      ...(purpose === 'confirm' && { confirm: 'true' }),
      returnTo,
    });
    return `/api/v1/auth/sso?${query}`;
  },
  me: () => request<User>('GET', '/api/v1/auth/me'),
  signIn: async (email: string, password: string) => {
    await request<unknown>('POST', '/api/v1/auth/login', { form: { email, password } });
    // The token changes at sign-in.
    await refreshCsrfToken();
  },
  signOut: () => request<unknown>('POST', '/api/v1/auth/logout'),
  confirmPassword: (password: string) =>
    request<unknown>('POST', '/api/v1/auth/reauthenticate', { json: { password } }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<unknown>('POST', '/api/v1/auth/change-password', {
      json: { currentPassword, newPassword },
    }),
  checkPasswordLink: (userId: number, token: string) =>
    request<PasswordLinkCheck>('POST', '/api/v1/auth/set-password/check', {
      json: { userId, token },
    }),
  setPassword: (values: NewPassword) =>
    request<unknown>('POST', '/api/v1/auth/set-password', { json: values }),
  /** What this server offers to people who are not signed in. */
  options: () => request<AuthOptions>('GET', '/api/v1/auth/options'),
  /** Answers the same whether or not the account exists. */
  forgotPassword: (email: string) =>
    request<unknown>('POST', '/api/v1/auth/forgot-password', { json: { email } }),
};

export interface UserChanges {
  email?: string;
  displayName?: string;
  role?: UserRole;
  status?: UserStatus;
  emergency?: boolean;
}

export interface NewUser {
  email: string;
  displayName: string;
  role: UserRole;
  emergency: boolean;
}

export const usersApi = {
  list: (page: PageRequest) => request<Page<User>>('GET', '/api/v1/users', { query: { ...page } }),
  create: (user: NewUser) => request<InvitedUser>('POST', '/api/v1/users', { json: user }),
  update: (id: number, changes: UserChanges) =>
    request<User>('PATCH', '/api/v1/users/{id}', { path: { id }, json: changes }),
  createPasswordLink: (id: number) =>
    request<PasswordLink>('POST', '/api/v1/users/{id}/password-link', { path: { id } }),
};
