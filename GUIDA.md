# Villa Fonati: come mettere online sito e gestionale su Cloudflare

Cosa c'è in questa cartella:

| Cartella / file | Cosa contiene |
|---|---|
| `public/index.html` | Il sito (landing page in inglese) con le foto in `public/assets/` |
| `public/admin/` | Il gestionale (adozioni, certificati, etichette) |
| `functions/` | La parte "server": riceve il modulo, salva nel database, manda la mail, protegge il gestionale |
| `schema.sql` | Crea le tabelle del database |
| `seed.sql` | Inserisce il primo cliente (famiglia Parker) |
| `wrangler.toml` | Le impostazioni: qui vanno incollati alcuni codici (passi 2, 6 e 7) |

Come funziona una volta online:

1. Un cliente compila il modulo su **villafonati.com**.
2. La richiesta viene salvata nel database e arriva una mail a **info@david2leather.com** con i suoi dati. Rispondendo a quella mail scrivi direttamente al cliente.
3. Nel gestionale, su **admin.villafonati.com**, la trovi come "Da chiamare". Entri con la tua email: Cloudflare ti manda un codice e solo le email che autorizzi possono entrare.

Nella guida, sostituisci sempre `villafonati.com` con il dominio che hai comprato.

---

## 0. Cosa serve (una volta sola)

1. Un account Cloudflare gratuito: https://dash.cloudflare.com/sign-up
2. **Node.js** (versione "LTS") installato sul computer: https://nodejs.org
3. Scompatta questa cartella. Apri il **Terminale** (Mac) o **PowerShell** (Windows) dentro la cartella. Sul Mac: tasto destro sulla cartella → "Nuovo terminale nella cartella".

Poi scrivi questi due comandi, uno alla volta:

```
npm install
npx wrangler login
```

Il secondo apre il browser: accedi a Cloudflare e premi "Allow".

## 1. Collega il dominio Aruba a Cloudflare

1. Su Cloudflare: **Add a domain** → scrivi `villafonati.com` → scegli il piano **Free**.
2. Cloudflare legge i record che ci sono già. Se sul dominio hai caselle email Aruba, controlla che ci siano anche i record **MX**: in quel caso lasciali così.
3. Cloudflare ti mostra **due nameserver**, per esempio `xxx.ns.cloudflare.com`.
4. Su Aruba: Area Clienti → il tuo dominio → **Gestione DNS / Nameserver** → scegli di usare nameserver personalizzati (esterni) e incolla i due di Cloudflare.
5. Aspetta che Cloudflare ti scriva che il dominio è attivo. Di solito ci vuole meno di un'ora, ma possono servire fino a 24 ore.

Puoi andare avanti con i passi 2 e 3 mentre aspetti.

## 2. Crea il database

```
npx wrangler d1 create villa-fonati
```

Il comando stampa un `database_id` (una lunga sequenza di lettere e numeri). Apri `wrangler.toml` con un editor di testo e incollalo al posto di `INCOLLA-QUI-IL-DATABASE-ID`.

Poi crea le tabelle e inserisci i Parker:

```
npm run db:init
```

## 3. Prima pubblicazione

```
npx wrangler pages project create villa-fonati --production-branch main
npm run deploy
```

Alla fine vedi un indirizzo tipo `https://villa-fonati.pages.dev`: il sito è già online lì. Il gestionale invece risponde "accesso non autorizzato" finché non fai il passo 5. È corretto così.

## 4. Metti il dominio sul sito

Su Cloudflare: **Workers & Pages** → `villa-fonati` → **Custom domains** → **Set up a custom domain**. Aggiungine tre, uno alla volta:

- `villafonati.com`
- `www.villafonati.com`
- `admin.villafonati.com`

## 5. Proteggi il gestionale (Cloudflare Access)

1. Su Cloudflare apri **Zero Trust**. La prima volta ti chiede un nome per il team (per esempio `villafonati`) e un piano: scegli **Free**.
2. **Access** → **Applications** → **Add an application** → **Self-hosted**.
   - Application name: `Gestionale Villa Fonati`
   - Domain: `admin.villafonati.com` (lascia vuoto il campo "path")
3. Aggiungi una **policy**:
   - Action: **Allow**
   - Include → **Emails** → `info@david2leather.com` più le altre email che devono entrare (Franco, ecc.)
4. Come metodo di accesso lascia **One-time PIN**: Cloudflare manda un codice alla tua email.
5. Salva. Poi apri l'applicazione e copia l'**Application Audience (AUD) Tag**.
6. In `wrangler.toml`:
   - `ACCESS_AUD`: incolla l'AUD Tag.
   - `ACCESS_TEAM_DOMAIN`: scrivi `NOMETEAM.cloudflareaccess.com` con il nome del team del punto 1. Lo trovi anche in Zero Trust → Settings.

## 6. Email di avviso (Resend)

Le mail partono tramite **Resend**, un servizio gratuito per questi volumi.

1. Crea un account su https://resend.com
2. **Domains** → **Add domain** → `villafonati.com`. Resend ti mostra alcuni record DNS: puoi usare il pulsante per aggiungerli in automatico su Cloudflare, oppure copiarli a mano in Cloudflare → DNS. Aspetta che il dominio risulti **Verified**.
3. **API Keys** → **Create API key** → copia la chiave (inizia con `re_`).
4. Nel terminale scrivi:
   ```
   npx wrangler pages secret put RESEND_API_KEY --project-name villa-fonati
   ```
   Incolla la chiave quando te la chiede. La chiave resta su Cloudflare e non va scritta in nessun file.
5. In `wrangler.toml` sostituisci `villafonati.com` in `MAIL_FROM` e in `ADMIN_URL` con il tuo dominio.

## 7. Pubblica di nuovo e prova

```
npm run deploy
```

Poi fai una prova completa:

1. Vai su `villafonati.com`, compila il modulo con i tuoi dati e invialo.
2. Controlla che su info@david2leather.com arrivi la mail "Nuova adozione…". Se non la trovi, guarda anche nello spam.
3. Vai su `admin.villafonati.com`, inserisci la tua email e il codice che ricevi. La richiesta di prova deve comparire come "Da chiamare". Puoi eliminarla da **Modifica** → **Elimina**.

---

## Uso quotidiano

- **Gestionale:** `admin.villafonati.com`
- **Aggiungere una persona al gestionale:** Zero Trust → Access → Applications → Gestionale → Policies → aggiungi la sua email.
- **Cambiare email di avviso o aggiungerne una:** in `wrangler.toml` modifica `NOTIFY_TO` (più indirizzi separati da virgola), poi `npm run deploy`.
- **Modificare testi o foto del sito:** cambia i file in `public/`, poi `npm run deploy`.
- **Backup del database:** `npx wrangler d1 export villa-fonati --remote --output=backup.sql`. Puoi usare anche il pulsante **Esporta CSV** nel gestionale.

## Provare sul computer prima di pubblicare (facoltativo)

```
npx wrangler d1 execute villa-fonati --local --file=schema.sql
npx wrangler d1 execute villa-fonati --local --file=seed.sql
npm run dev
```

Apri http://localhost:8788 per il sito e http://localhost:8788/admin/ per il gestionale. In locale non serve fare l'accesso e le email non partono.
