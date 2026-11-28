# inVisable attack tests

Each script starts its own fresh copy of the report server on a local port, attacks it, and prints PASS or FAIL.
Nothing is sent to the live Railway demo.

## Run

1. The tests find the app in `../invisable/` next to this folder (`../invisable/server/index.js`), or set `REPO=/path/to/invisable`.
   Test 6's last check needs `TRUST_PROXY_HOPS=1` (what Railway needs): `TRUST_PROXY_HOPS=1 node 6_xff_bypass.mjs`.
2. Node 20 or newer. No `npm install` needed: the server uses only Node's own modules.
3. Run one test, for example `node 6_xff_bypass.mjs`, or all of them:

```bash
for f in [1-7]_*.mjs; do echo "== $f"; node "$f"; done
node 2_replay.mjs --eviction   # extra, takes about a minute
```

| Script | Attack |
|---|---|
| 1_fake_phones.mjs | 50 fake phones from one laptop report "jammed" in Kaunas |
| 2_replay.mjs | resend a captured signed report (`--eviction`: after 100,001 devices) |
| 3_tampering.mjs | change one field of a report or certificate; ask the server to sign a made-up trip |
| 4_identity.mjs | report under another phone's ID; the unsigned "simulated" side door |
| 5_lying_phone.mjs | lying phones, fake alibi, fake LitPOS station |
| 6_xff_bypass.mjs | forged X-Forwarded-For through a Vite-like proxy; users behind a remote proxy |
| 7_privacy.mjs | exact positions in server output, MIN_DEVICES, per-session IDs |

A FAIL means the attack worked. After a fix, the same script should show PASS.
