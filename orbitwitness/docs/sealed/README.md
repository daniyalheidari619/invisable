# Sealed forecast

`forecast_2026-11-28.json` is the watchlist from the catalogue run of 27 Nov 2026, 23:17 UTC: Cosmos 2613 is in
ICEYE-X37's orbit plane, 3.4 km higher, closing at 476 km/day, and draws level around 11 December if nothing changes.

`forecast_2026-11-28.tsr` is an RFC 3161 timestamp from freetsa.org over that file, granted on **28 Nov 2026, 09:29:06 UTC**.
It proves the forecast existed at that time, before the event it predicts. Check it yourself:

```
openssl ts -verify -data forecast_2026-11-28.json -in forecast_2026-11-28.tsr -CAfile freetsa_cacert.pem -untrusted freetsa_tsa.crt
```

SHA-256 of the forecast file: `21358b8006739f136545c5f839cf7e80d6ad9b2e622c1f0af14fc15ad88f4211`

The timestamp says when the forecast was made. It says nothing about whether the forecast will come true.
