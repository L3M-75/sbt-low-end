# Support S.B.T

Optional support helps S.B.T continue and improve.

## Ko-fi (primary)

Ko-fi is the primary support option because it is simple for most people and
can offer one-time or monthly support by card or PayPal where available.

The **Support S.B.T** button opens the owner's public Ko-fi page:
[https://ko-fi.com/l3m75](https://ko-fi.com/l3m75). The same URL is configured as `supportUrl` in
`sbt-release.json`, and `.github/FUNDING.yml` uses the Ko-fi username
`l3m75`.

Payment-method setup inside Ko-fi (for example connecting PayPal) is handled
by the account owner in Ko-fi itself. This repository contains only the
public page URL; it does not confirm or store any payout-account details.

Never put a PayPal password, Ko-fi password, bank detail, seed phrase, or
private key in this repository. Only the public Ko-fi URL belongs in
`sbt-release.json`.

Use S.B.T's own green Saudi-inspired identity on the page. Do not copy another
project's name, artwork, supporter list, or support link.

GitHub Sponsors or PayPal can be used later instead only with a real account
owned by the S.B.T project owner. For GitHub Sponsors, enable it on the
owner's GitHub account first, then add the real username to
`.github/FUNDING.yml`.

## Crypto (secondary)

Crypto is a secondary option for people who prefer it. Public receiving
addresses are configured in `sbt-release.json` under `cryptoWallets`:

```json
{
  "githubRepository": "L3M-75/sbt-low-end",
  "supportUrl": "https://ko-fi.com/l3m75",
  "cryptoWallets": [
    {
      "coin": "BTC",
      "network": "Bitcoin",
      "address": "PUBLIC_RECEIVING_ADDRESS",
      "label": "Bitcoin"
    }
  ]
}
```

Replace the example wallet values with real public information before publishing.
Each entry must name the exact coin and exact network. The launcher shows a
copy button and a locally generated QR code when the address is short enough.

> **Warning:** Send only the exact coin on the exact network shown. A transfer
> sent with the wrong coin or network may be lost and cannot be reversed.

Only publish public receiving addresses. **Never** put a seed phrase or
private key in this repository, the launcher, an issue, or a support page.
S.B.T will never ask for one.

## Upstream credits are separate

Support on this page is for S.B.T. Vodka, larp, and other upstream projects
keep their own credits in [CREDITS.md](CREDITS.md); their support links are
not S.B.T support links.
