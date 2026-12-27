# Deploy it

```bash
docker build --tag guardian-console .
```

The image serves the app on port 8080 without root, and passes `/api` on to the server,
and `/mcp` and `/.well-known/oauth-…` for coding agents. It only writes
below `/tmp`, so it can run with a read-only file system:

```bash
docker run --read-only --tmpfs /tmp --cap-drop ALL --publish 8080:8080 guardian-console
```

`/healthz` answers while the console itself runs, and is the health check of the image.
`docker/smoke-test.sh guardian-console` checks all of this.

When the server or its database is down, someone who signs in with single sign-on gets a page that says so.
The image does that, not the console: the browser asks for `/api/v1/auth/sso` itself. With `pnpm dev` you
see the error of the server as JSON instead. If you serve the console in another way, send the answers 502,
503 and 504 of `/api/v1/auth/sso` and `/api/v1/auth/sso/callback` to
`/sign-in?error=DEPENDENCY_UNAVAILABLE`, as [default.conf.template](../docker/default.conf.template) does.

| Variable                   | Default                       | Meaning                                                        |
| -------------------------- | ----------------------------- | -------------------------------------------------------------- |
| `GUARDIAN_SERVER_URL`      | `http://guardian-server:8080` | Where the image finds the server                               |
| `GUARDIAN_PUBLIC_SCHEME`   | `https`                       | How browsers reach the console                                 |
| `GUARDIAN_TRUSTED_PROXIES` | empty                         | The load balancers and proxies in front of the console, if any |

**Behind a load balancer or another proxy, set `GUARDIAN_TRUSTED_PROXIES`.** Otherwise everyone seems to
have the address of the load balancer. All sign-ins then share one rate limit, and allowed networks and
the audit log are wrong.

- It takes addresses and ranges, separated by commas, such as `10.0.3.7, 10.0.4.0/24, 2001:db8:1::/64`.
  The rules are those of the same variable of guardian-server. A wrong value stops the start and the log
  says why.
- Name every proxy between the browsers and the console. The image reads `X-Forwarded-For` from the end
  and takes the first address that is not one of them.
- Everyone who can connect from a trusted address can claim any other address. So name the proxies
  themselves, not a network that they share with others.
- Without such a proxy, leave it empty. The header is then ignored.

Set these on `guardian-server`:

- `GUARDIAN_CONSOLE_URL` to the public address of the console. Setup and reset links start with it.
- `GUARDIAN_TRUSTED_PROXIES` to the address of the console container, as the server sees it. This is not
  the value that the console itself gets, because the server is behind the console. Otherwise
  every request seems to come from the console itself, so all sign-ins share one rate limit, and
  neither `GUARDIAN_CONSOLE_NETWORKS` nor the allowed networks of a service see the real address.
  guardian-server describes both, [the proxies](https://github.com/Prottay-Ray/guardian-server/blob/main/docs/configuration.md#behind-a-proxy)
  and [the networks](https://github.com/Prottay-Ray/guardian-server/blob/main/docs/configuration.md#allowed-networks).

The image speaks plain HTTP, so put something in front of it that handles HTTPS and sends
`Strict-Transport-Security`.
