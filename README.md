# SSH-wrapped-WSS

Reach a private PostgreSQL database through a Next.js app by tunneling SSH over a WebSocket (WSS). Users sign in with GitHub, and authentication is enforced at the WSS layer: no valid session token, no WebSocket upgrade.

> Branch: `enhance/auth-at-wss-layer`

## How it works

```
 psql ──► 127.0.0.1:5433 ──► ssh -L ──► websocat ──WSS + Bearer token──► Next.js /a/b/c/d
                                                                              │
                                                                  ws ↔ embedded ssh2 server
                                                                              │
                                                                       TCP ► PostgreSQL
```

1. **Login (`auth-test.sh`)**: runs the GitHub OAuth device flow, then POSTs the GitHub token to the backend. The backend checks that the user belongs to the configured GitHub org and returns a session token plus an SSH username. Both are cached locally.
2. **WSS gate**: the Next.js server accepts a WebSocket upgrade only if the `Authorization: Bearer <session_token>` header maps to a valid session. Otherwise it replies `401`.
3. **SSH over WS**: accepted sockets are injected into an embedded `ssh2` server. The SSH password is the session token, and it must belong to the SSH username being used.
4. **Port forward**: the client opens a direct-tcpip channel. The server connects it to the configured database host and port, ignoring whatever destination the client asked for.
5. **Connect**: `db-connect.sh` offers a menu to start or stop the tunnel and open `psql`.

## Repository layout

| Path | Purpose |
| --- | --- |
| `auth-test.sh` | GitHub device-flow login, token caching and validation, then launches `db-connect.sh` |
| `db-connect.sh` | Interactive tunnel manager: installs `websocat`, starts or stops the SSH-over-WSS tunnel, opens `psql` |
| `lib/github.ts` | Verifies a GitHub token and checks membership in the target org |
| `lib/ssh-tunnel.ts` | Embedded `ssh2` server (`startSshDB`) with token-based auth and a TCP gateway to the database |
| `pages/api/dev-utilities/tool-management/callback.ts` | `POST` exchanges a GitHub token for a session token; `GET` validates a session token (200 or 401) |
| `pages/api/dev-utilities/tool-management/ssh-tunnel.ts` | `GET` returns tunnel status; `POST {action: "start" \| "stop"}` controls the WebSocket and SSH servers |

## Requirements

**Client:** `bash`, `curl`, `jq`, `ssh`, `sshpass`, `psql` (offered for install if missing). `websocat` is downloaded automatically to `~/.local/bin` on macOS and Linux (x86_64 and arm64).

**Server:** a Next.js app (Pages Router) with the `ws`, `ssh2` and `zod` packages.

## Server setup

This repo contains only part of the app. The following files are gitignored, so you must provide them yourself:

- `lib/config.ts` exports `POD_SSH_USER`, `POD_SSH_PASSWORD`, `SSH_HOST_KEY`, `DATABASE_HOST`, `DATABASE_PORT` and `TARGET_ORG`
- `lib/session-utils.ts` exports `createLocalSessionSync(username)` and `validateLocalSessionSync(token)`, which returns the username or a falsy value

If `SSH_HOST_KEY` is empty, the server falls back to reading `.kube/.ssh/host_key`.

Then start the tunnel endpoints:

```bash
curl -X POST https://<your-host>/api/dev-utilities/tool-management/ssh-tunnel \
  -H 'Content-Type: application/json' -d '{"action":"start"}'
```

The WebSocket endpoint is served at `/a/b/c/d`.

## Client setup

Create a `.env` file next to the scripts:

```env
# GitHub OAuth app (device flow enabled)
CLIENT_ID=<github-oauth-client-id>
# Token exchange / verify endpoint (callback.ts)
BACKEND_URL=https://<your-host>/api/dev-utilities/tool-management/callback
# Optional: where the session token is cached
TOKEN_FILE=.kube/my-tunnel/session_token

# Tunnel + database
WSS_URL=wss://<your-host>/a/b/c/d
DATABASE_HOST=<db-host>
DATABASE_USER=<db-user>
DATABASE_NAME=<db-name>
DATABASE_PASSWORD=<db-password>
```

## Usage

```bash
./auth-test.sh
```

If a cached session token exists and is still valid, it is reused. Otherwise you will be prompted to authorize in the browser with a one-time code. After that, the tunnel menu appears:

```
1) Start SSH Tunnel
2) Stop / Kill Active Tunnel
3) Connect to PostgreSQL (psql CLI)   # only shown while the tunnel is active
```

Once the tunnel is up, the database is available at `127.0.0.1:5433`.

## Security notes

- The session token is passed to `sshpass` and `websocat` as command-line arguments, so it can be visible in the process list on shared machines.
- `StrictHostKeyChecking=no` and `UserKnownHostsFile=/dev/null` are set, which disables SSH host key verification. The WSS/TLS layer is the only server-identity check.
- The `ssh-tunnel` admin endpoint (start and stop) has no auth check in this branch. Protect it with middleware or network policy.
- Never commit `.env`, `.kube/` or host keys. They are already gitignored.

