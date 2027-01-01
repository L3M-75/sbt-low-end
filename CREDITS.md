# Credits

S.B.T is a low-end-focused fork and launcher presentation built on open-source
work by other people. The compatibility-layer core is **not** claimed as an
original S.B.T creation.

## Upstream projects

- **Vodka** by skuza and contributors — the immediate upstream for this fork.
  Vodka is itself a fork of `larp`.
  - Source: https://github.com/skuza-oss/vodka
  - Base used for S.B.T 0.1.0: Vodka `v0.8.1`, commit
    `da4549a766325faecbd58d7c0b830b1614d2b44b`.
- **larp / LarpCity contributors** — the original Xbox Series compatibility
  layer work that Vodka builds on.
  - Source: https://github.com/larpcity/larp
- **Suspect** by DKSus17 and contributors (GPL-3.0) — v0.1.36 adopted
  guidance ideas from Suspect v3.3.0 (VSync/frame-generation real-frame
  guidance, the under-20-real-frames warning, DLSS model-K A/B hint, and
  the save-restore newer-progress warning). No Suspect or Darner code was
  copied; see `docs/suspect-comparison.md`.
  - Source: https://github.com/DKSus17/Suspect
- **AMER** by Moriz Brasco and contributors (GPL-3.0) — v0.1.37 adopted
  guidance/bundle ideas from AMER v7.0.3 (recording fast-path defaults,
  long-session VRAM headroom theme, NVIDIA 621.x known-crash driver
  warning) and, with Suspect, the dual-engine concept behind Engine B
  (S.B.T's own direct upload/memory path with isolated cache/saves; not
  AMER Native or Darner code). No AMER code, branding or assets were
  copied; see `docs/compat-layer.md`.
  - Source: https://github.com/MorizBrasco/amer
- Other contributors and adapted components are credited in the source,
  `CHANGELOG.md`, third-party license files, and the upstream history.

## License

S.B.T is distributed under **GPL-3.0-or-later**, the same license as the
upstream project. See [LICENSE](LICENSE). When a binary release is published,
the corresponding source for that release must be published with it or made
available as required by the GPL.

## Support separation

**Support S.B.T** in the launcher and [SUPPORT.md](SUPPORT.md) is only for
S.B.T through the project owner's own Ko-fi page. It is not a Vodka or larp
support link, and upstream support links
must not be presented as S.B.T links.

## Project identity

S.B.T (low-end) is maintained by **L3M-75**. The S.B.T name and its
black-and-red S presentation identify this project's official releases.
Modified versions distributed by others must retain the copyright,
attribution and license notices required by GPL-3.0-or-later and must not
be presented as official S.B.T releases or as endorsed by L3M-75.

## Independence

S.B.T's black-and-red S presentation is an independent project identity.
It does not claim to be an official product or to be
endorsed by any government, game developer, publisher, Vodka, or larp.
