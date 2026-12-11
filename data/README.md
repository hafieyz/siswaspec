# data/

| File | Written by | Read by |
|---|---|---|
| `models.json` | Shopee rows: `.github/scripts/shopee-prices.mjs` (daily, 08:17 MYT), one row per laptop the whole Involve Asia feed lists (`priceCheckedAt`, `url` on `invl.me`, optional `priceFrom`, `used`, `pickId`; no commission field). It replaces every Shopee row each run. Lazada rows (`shop: "lazada"`, ids `lz-<productId>`): `.github/scripts/lazada-fetch.mjs`, which keeps every Shopee row as it is | Site (Teroka), spec extraction, AI advisor |
| `model-specs.json` | `.github/workflows/extract-specs.yml` only. Don't edit by hand | AI advisor |
| `shopee-picks.json` | By hand, through pull requests only: the approved-photo list. A pick's `photoHash` (the feed photo the owner approved) wins over the feed photo; its deeplink is reused. The course and why fields are no longer used. Checked by `.github/scripts/shopee-picks.test.mjs`. Spec: `docs/specs/shopee-picks.md` | `shopee-prices.mjs` (the advisor still parses it but shows no picks) |
| `shopee-links.json` | `shopee-prices.mjs` only: the `invl.me` tracking link of each listed Shopee laptop (`"<shopid>:<itemid>"` → link), made once through the Involve Asia API and kept while the laptop stays listed | `shopee-prices.mjs` |
| `shops.json` | `siswaspec-orchestra/shops/fetch_shops.py` (manual) | Site (Teroka map) |

## Contract for `models.json`

Your refresh job only needs to replace `data/models.json` on `main` with a file
in this shape. Everything downstream feeds itself.

```json
{
  "generated_at": "2026-12-03T22:30:00+00:00",
  "image_base": "https://down-my.img.susercontent.com/file/",
  "has_product_links": true,
  "models": [
    {
      "id": "m-1063283:24468395339",
      "shop": "shopee",
      "pickId": "sp-1063283-24468395339-...",
      "name": "Acer Aspire Lite 15 N150, 8GB, 512GB SSD (AL15-33P-C9WF)",
      "variant": "N150, 8GB, 512GB SSD (AL15-33P-C9WF)",
      "priceRm": 2299,
      "priceCheckedAt": "2026-12-11T12:10:18.214Z",
      "url": "https://invl.me/...",
      "shopName": "Acer Online Store - Just IT"
    },
    {
      "id": "lz-15002900664",
      "shop": "lazada",
      "name": "ASUS Vivobook 15 A1504M ...",
      "priceRm": 3429,
      "url": "https://c.lazada.com.my/t/...",
      "imageUrl": "https://my-live-01.slatic.net/p/..."
    }
  ]
}
```

**Required** (checked by `.github/scripts/check-models.mjs`, and a run fails if violated):
- `generated_at`: ISO 8601 timestamp. The site shows it as "Harga dikemas kini".
- `models`: non-empty array, where each listing has:
  - `id`: unique, non-empty string. **Keep it stable across refreshes** for the same product (e.g. `m-<shopid>:<itemid>`), so its extracted specs are reused instead of re-extracted.
  - `name`: the Shopee title. Specs are extracted from this text.
  - `priceRm`: positive number.
  - `url`: if present, must start with `https://`.

- `generated_at` is the date shown for every price. While Shopee rows remain,
  the Lazada fetch keeps it at the Shopee snapshot date (also in
  `shopee_generated_at`) and records its own run in `lazada_generated_at`.
- `shop`: if present, `"shopee"` or `"lazada"`. A row without it is a Shopee row.
- Shopee is the whole Involve Asia feed: a Shopee row needs a `url` on
  `invl.me` and an ISO `priceCheckedAt`, and no commission field; `pickId` is
  optional. `priceFrom: true` means "Dari RM X" (the cheapest of several
  prices); `used: true` means a used laptop (the site says "Terpakai"; Tanya
  leaves it out). `imageHash` is the approved photo (`photoHash` in
  `shopee-picks.json`) or else the feed photo. (The old July import's rows,
  with plain `shopee.com.my` links, are gone and rejected.)
- A `"lazada"` row needs `url` on a Lazada tracking-link host (`c.lazada.com.my`,
  `s.lazada.com.my`, `www.lazada.com.my`). A Lazada product without a tracking
  link is never written.
- `imageUrl`: if present (Lazada rows), on `my-live-01.slatic.net` or
  `filebroker-cdn.lazada.com.my` or `sg-test-11.slatic.net` (added 2026-12-06,
  where all 87 photos left out were). Any other host is written as `null`.

**Optional, used by the site:** `image_base` (only the Shopee image host is
accepted), `has_product_links`, `imageHash`, `ratingStar`, `sold`, `shopName`,
`specNote`, `brand`, `imageUrl`. Extra fields such as `commRate` or `query` are allowed and ignored by
the advisor. The commission rate is never used in ranking.

## How new data feeds in

When a new `models.json` lands, the **Extract laptop specs** workflow:
1. checks the contract
2. runs the unit tests and the live AI eval (quality gate)
3. extracts specs for **new or renamed listings only**
4. drops specs for listings that disappeared
5. commits `model-specs.json`

It starts by itself in any of these ways:

| How your job delivers `models.json` | What triggers extraction |
|---|---|
| Push or merged PR to `main`, made by you or with a personal access token | Automatic (push trigger) |
| Push from a GitHub Actions workflow in **this repo** using the default `GITHUB_TOKEN` | GitHub doesn't fire push triggers for these. Add a job that calls the extraction workflow: `uses: ./.github/workflows/extract-specs.yml` with `secrets: inherit` |
| Anything outside GitHub (a server, your PC, Railway) | After pushing, send `POST /repos/hafieyz/siswaspec/dispatches` with `{"event_type": "models-updated"}`, or simply wait |
| Any of the above, if the trigger is missed | Daily safety run at 23:17 UTC |

Up to 1000 listings are extracted per run. Anything beyond that is picked up by
the next run.

## Lazada Affiliate API

The old Shopee refresh job has stopped, and Shopee's Open API is only for
network partners. The replacement source is the Lazada Affiliate Open API
(adsense.lazada.com.my → Integration → Open API).

- `.github/scripts/lazada.mjs`: signed requests to `https://api.lazada.com.my/rest`
  (Lazada's HMAC-SHA256 signature), with masking for anything printed.
  Tests: `node --test .github/scripts/lazada.test.mjs`
- **Lazada API probe** workflow (Actions, manual): calls one API path with the
  repo secrets and shows field names and a few masked rows in the job summary.
- **Lazada fetch** workflow (Actions, daily at 22:43 UTC / 06:43 MYT, or run by hand): runs
  `.github/scripts/lazada-fetch.mjs`, commits `models.json` when the Lazada rows
  changed, then starts spec extraction. It stops without committing when the
  feed fails or yields under half the previous Lazada listings.
- Secrets: `LAZADA_APP_KEY`, `LAZADA_APP_SECRET`, `LAZADA_USER_TOKEN`. Never
  paste them anywhere else.
