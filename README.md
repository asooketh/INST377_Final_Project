# Food Recall Alert

## Description

Food Recall Alert is a web dashboard that turns FDA food recall reports into personal, searchable alerts. FDA recall data is public but written for regulators, so it is hard for shoppers to use. This app copies recalls from the openFDA Food Enforcement Reports API (https://open.fda.gov/apis/food/enforcement/) into a Supabase database and lets you:

- Save a watchlist of allergens, brands or products, and see which recalls match.
- Search and filter recalls by keyword, risk level and state.
- Read plain-language risk levels (Serious, Moderate, Low) instead of FDA Class I, II and III.
- Explore trends: recalls per month, top recall reasons, and a map of affected states.

Pages: Dashboard, About and Help.

Live site: https://inst-377-final-project-self.vercel.app/

## Target browsers

- Desktop: the latest versions of Chrome, Edge, Firefox and Safari.
- Mobile: iOS Safari and Android Chrome.

## Documentation

Developer manual: [docs/developer-manual.md](docs/developer-manual.md)

# Developer Manual

This manual is for developers taking over Food Recall Alert. It assumes you know Node.js, Express and web basics.

## System overview
- Front end:  Static HTML, CSS and vanilla JavaScript in public/
- Front-end libraries: Chart.js, Leaflet
- Back end: Node.js + Express
- Database:  Supabase
- External data: openFDA Food Enforcement Reports API at https://open.fda.gov/apis/food/enforcement/
- Hosting: Vercel

### Folder layout
- index.js: Express server and all API endpoints
- public/: Front end (index.html, about.html, help.html, *.js, style.css)
- docs/: This manual and schema.sql
- vercel.json: Vercel deployment config
- .env.example: Names of the environment variables you need

## 1. Install the application and dependencies

Requirements: Node.js 18 or newer, npm, and a free Supabase project.

1. Clone the repo and install packages:

   ```bash
   git clone https://github.com/asooketh/INST377_Final_Project.git
   cd INST377_Final_Project
   npm install
   ```

2. Create the database tables. In your Supabase project open SQL Editor, paste the contents of docs/schema.sql and run it. This creates the recalls and watchlist tables.

3. Create a .env file in the project root (copy .env.example) and fill in your values from Supabase's Project Settings > API. Type .env into .gitignore.

4. Don't enable Row Level Security (RLS) or the site won't be able to read the data.

## 2. Run the application on a server

Locally:

```bash
npm start       
npm run dev
```

Open http://localhost:3000. The first time you open it the dashboard will be empty. Press Update from FDA to fill the recalls table from openFDA.

Deploying to Vercel:

1. Push the repo to GitHub.
2. In Vercel choose Add New > Project and import the repo. No build command is needed.
3. Under Settings > Environment Variables add SUPABASE_URL and SUPABASE_KEY, then redeploy.

## 3. Run the tests

Run the site on a local server as stated above, ensure FDA data successfully imports and play around with the settings. We don't have any official tests. 

## 4. API endpoints

All endpoints are served by index.js and return JSON.

Supabase endpoints:
- GET /recalls: Returns up to 100 stored recalls, newest first. Optional query parameters are keyword (searches product, reason and firm), risk (Class I, Class II or Class III) and state (2 letter code of the recalling firm).
- POST /watchlist: Saves a watchlist keyword. The body is { "keyword": "peanut" }. Returns the new row, or a 400 if the keyword is empty.
- GET /watchlist: Returns all saved watchlist keywords.

openFDA endpoints:
- GET /trends/classification: Recall counts per FDA class, like [{ "label": "Class I", "count": 13052 }].
- GET /trends/state: Recall counts per state of the recalling firm.
- GET /trends/month: Recalls per month for the last 12 months, oldest first.
- GET /trends/reasons: Totals for the reasons Listeria, Salmonella, Undeclared and Label.
- GET /fda/info: Returns the total recalls on file and the last update date, like { "total": 29681, "lastUpdated": "2026-12-09" }. Used on the About page.

openFDA and Supabase:
- POST /sync: Gets the 100 newest recalls from the last 90 days and saves the ones we don't have yet. The recall_number is the key, so recalls we already have are skipped.

### Database tables

- recalls: recall_number (primary key), product_description, recalling_firm, reason_for_recall, classification, distribution_pattern, state, report_date, first_seen. The database sets first_seen when a recall is first saved, and it is used identify alerts as NEW.
- watchlist: id, keyword, created_at.

### How the front end uses the API

- public/dashboard.js loads /watchlist, /recalls and the /trends endpoints, and posts to /watchlist and /sync.
- NEW badges compare a recall's first_seen with a lastVisit time saved in the browser's localStorage.
- Watchlist matching is done in the browser by checking each recall's text for the saved keywords.
- public/about.js loads /fda/info.

## 5. Known bugs and road map

### Known bugs

- There are no accounts. Everyone shares one watchlist, and the NEW badges are per browser.
- Syncing is manual. New recalls only show up when someone presses Update from FDA.
- Watchlist keywords can't be deleted from the site. Delete the row in Supabase instead.
- openFDA limits how many requests we can make without an API key. Each dashboard load makes about 7 calls, so heavy traffic could break the trend charts.
- Only tested in Chromium.

### Road map

1. Add accounts with Supabase Auth so each user has a private watchlist, and let users delete keywords.
2. Run /sync every day with a Vercel Cron job and record each sync in a sync_log table.
3. Save trend results in Supabase and use an openFDA API key to avoid the rate limit.
4. Add paging to the recall list.
5. Write automated tests for the API endpoints and handle openFDA being down.
6. Draw a real U.S. map with state borders.
