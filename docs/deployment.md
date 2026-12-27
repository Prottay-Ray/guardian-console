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

**When the server gets another address**, for example because Docker Compose creates its container again,
the console finds it within about ten seconds. For that, DNS has to know the name in `GUARDIAN_SERVER_URL` as it
stands. The console asks once when it starts. Otherwise, it keeps the address of its start, and you have to
restart it after a change:

- A short name in Kubernetes, such as `guardian-server`, only works because of a search domain. That is fine
  for a normal Service, because its address stays the same. For a headless Service, use the full name, such as
  `http://guardian-server.guardian.svc.cluster.local:8080`.
- Names from `/etc/hosts`, for example from `extra_hosts` in Compose, are only read at the start.

The console does not start while nobody knows the name. The log then says `host not found in upstream`. So start
the server first, or let the console restart until the server is there.

Set these on `guardian-server`:

- `GUARDIAN_CONSOLE_URL` to the public address of the console. Setup and reset links start with it.
- `GUARDIAN_TRUSTED_PROXIES` to the address of the console container, as the server sees it. This is not
  the value that the console itself gets, because the server is behind the console. Otherwise
  every request seems to come from the console itself, so all sign-ins share one rate limit, and
  neither `GUARDIAN_CONSOLE_NETWORKS` nor the allowed networks of a service see the real address.
  guardian-server describes both, [the proxies](https://github.com/Prottay-Ray/guardian-server/blob/main/docs/configuration.md#behind-a-proxy)
  and [the networks](https://github.com/Prottay-Ray/guardian-server/blob/main/docs/configuration.md#allowed-networks).

The image speaks plain HTTP, so put something in front of it that handles HTTPS, such as your load balancer or
Ingress. **That part also has to send `Strict-Transport-Security`**, because the console does not. It tells browsers
to use only HTTPS for this address. Begin with one day:

```text
Strict-Transport-Security: max-age=86400
```

Browsers remember it for that time, even if you remove the header, so a problem with your certificate locks people
out for at most a day. When everything has worked for a while, raise it to a year with `max-age=31536000`. Only add
`includeSubDomains` when every address below this one has HTTPS too.
