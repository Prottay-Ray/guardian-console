/** The administrator that the test server creates at its first start. */
export function adminAccount(): { email: string; password: string } {
  return {
    email: required('GUARDIAN_BOOTSTRAP_ADMIN_EMAIL'),
    password: required('GUARDIAN_BOOTSTRAP_ADMIN_PASSWORD'),
  };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Set ${name} to the administrator of the test server`);
  }
  return value;
}
