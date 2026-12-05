# Security

## The base has no real authentication

The WiTalk9 base's web "login" is enforced **only in the browser**. The `GET` response
includes `network_param.user_name` and `network_param.user_password` in plaintext, and the
CGI endpoint does not require authentication for any request. Factory default credentials
are `admin` / `123456`.

**Consequence:** anything that can reach the base's HTTP port can read full device state
(including the password) and change every setting — gains, routing, groups, network config,
even push firmware.

## Minimum precautions

1. **Keep the base on a trusted, isolated network** — a production/AV VLAN, not a shared or
   guest LAN, and never directly exposed to the internet.
2. **Change the default password** (it won't stop a determined attacker on-path, but it
   stops casual access and shoulder-surfing):
   ```bash
   curl -s http://<base-ip>/cgi-bin/webd.cgi \
     -H 'Content-Type: application/json' \
     -d '{"network_param":{"user_name":"admin","user_password":"<new>"}}'
   ```
3. **Put a real auth layer in front of it** for anything beyond a closed LAN — see below.

## Recommended: reverse proxy with authentication

Terminate access at a proxy that enforces auth and TLS, and only the proxy can reach the
base. Example with Caddy:

```
intercom.example.internal {
    basic_auth {
        operator <bcrypt-hash>
    }
    reverse_proxy http://<base-ip>:80
}
```

Or nginx with `auth_basic` + `proxy_pass`, fronted by TLS. Then firewall the base so
**only the proxy host** can talk to port 80 on it.

For tools in this repo that need the base directly (backup/restore, monitors), run them on
the proxy host or inside the trusted segment.

## Reporting

This is independent interoperability documentation, not a vendor channel. If you find a
genuine device vulnerability, report it to **Saramonic** directly. Issues here should cover
the documentation and tooling, not act as a disclosure venue for device firmware flaws.
