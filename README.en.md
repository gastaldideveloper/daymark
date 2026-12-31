<div align="center">

<img src="public/favicon.svg" width="96" alt="DAYMARK icon">

# DAYMARK

**One year, one square a day.**

A minimal year diary you host on your own Cloudflare account.

[![MIT license](https://img.shields.io/badge/license-MIT-387A50)](LICENSE)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-527FAF)](https://developers.cloudflare.com/workers/)
[![35 languages](https://img.shields.io/badge/languages-35-C95D57)](public/js/locales.js)

[Italiano](README.md) · **English**

<img src="docs/screenshots/desktop.png" width="860" alt="The year grid on desktop, with stats below">

</div>

Each day you pick a colour from 1 to 5, add a few words if you like, and watch the year take shape. Each installation belongs to one person, is protected by a password and keeps its data in its own database.

## What it does

- **Year grid:** the whole year as a row of weeks on desktop, twelve small months on phones.
- **Five colours and special days:** from red (1) to dark green (5), plus blue for days to remember. A dot means the day has a note or a photo.
- **One photo a day:** it is resized before upload and loses its GPS position and other hidden data.
- **Stats:** average, last 30 days, days recorded and special days.
- **PDF:** the year on one page, followed by an album of photos and notes.
- **35 languages:** including Arabic, Hebrew and Persian, right to left.
- **Web app:** you can add it to your phone's Home Screen.

<div align="center">
<img src="docs/screenshots/mobile.png" width="30%" alt="The twelve months on a phone">
<img src="docs/screenshots/mobile-statistiche.png" width="30%" alt="Stats on a phone">
<img src="docs/screenshots/mobile-registra.png" width="30%" alt="Recording a day">

<img src="docs/screenshots/album.png" width="760" alt="An album page in the PDF">

<sub>Days and images in the screenshots are made up.</sub>
</div>

## Install

You need a [Cloudflare](https://dash.cloudflare.com/sign-up) account and [Node.js](https://nodejs.org) 22 or later.

**1. Get the project**

```bash
git clone https://github.com/gastaldideveloper/daymark.git
cd daymark
npm install
```

**2. Connect Cloudflare and publish**

```bash
npx wrangler login
npm run deploy
```

This creates the database, publishes the app and prints its address.

**3. Choose a password**

```bash
npx wrangler secret put APP_PASSWORD
```

> [!IMPORTANT]
> Use at least 8 characters, ideally a long phrase. Until you set the password, the app stays closed.

**4. Add it to your phone**

Open the address, then **Share → Add to Home Screen** on iPhone or **Menu → Install app** on Android.

<details>
<summary><b>Install from the browser, without a terminal</b></summary>
<br>

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/gastaldideveloper/daymark)

Cloudflare copies the project to your GitHub account, creates the database and asks for your password.

</details>

## Maintenance

| To | Run |
|---|---|
| Update | `git pull && npm install && npm run deploy` |
| Change the password | `npx wrangler secret put APP_PASSWORD` |
| Back up | `npx wrangler d1 export daymark --remote --output backup.sql` |

Changing the password signs out every device.

> [!WARNING]
> `backup.sql` contains your diary, photos included. Keep it out of GitHub.

## Development

```bash
cp .dev.vars.example .dev.vars   # local password
npm run dev                      # http://localhost:8787
npm run prova                    # http://localhost:8788
npm test
```

`npm run prova` starts a playground without login and with a separate database, where you can edit any day and fill or clear a whole year. It only works locally.

| Folder | Contents |
|---|---|
| `src/` | Worker: login, sessions and API |
| `public/` | Interface, translations and PDF, in framework-free JavaScript |
| `migrations/` | D1 database schema |
| `test/` | Automated tests |
| `legacy/` | The first version, in Python and Flask |

### Security

- A login lasts 90 days and renews with use. After 10 wrong attempts you wait up to 15 minutes.
- Neither the password nor the access tokens are stored in the database.
- Photos live in the D1 database, about 200 KB each: the free plan (500 MB) lasts at least 5 years.
- Notes and photos are not encrypted: anyone with access to the Cloudflare account can read them.

## Contributing

Translation fixes help the most: many languages haven't been reviewed by a native speaker yet. All text lives in [`public/js/locales.js`](public/js/locales.js). To add a language, copy a block, translate it and use its code; dates and months come from the browser. Run `npm test` before opening a pull request.

## License

[MIT](LICENSE). The PDF uses [pdf-lib](https://github.com/Hopding/pdf-lib), also MIT.
