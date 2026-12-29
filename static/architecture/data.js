// The architecture, as data. Edit this file and reload; app.js only draws what's here.
//
// 2025 is Gary's diagram from that year's write-up. 2026 was put together on 29 December 2026 from what was running in
// Render, the code in puzzmo-com/app and its smaller service repos, and the 2026 write-up. "New" means new to the
// diagram: Workshop and ClickHouse both existed in some form before the end of 2025.
//
// Coordinates are SVG units on an 1842 x 2016 canvas, the same ones as Gary's 2025 diagram.
// Things which exist in both years keep the same `at` on purpose, so the diff only shows real changes.
//
// node:  { name, kind, tags, about, at | at2025 + at2026, only, since, change, replacedBy }
//   kind       service | cylinder | queue | box | person | maker
//   only       2025 or 2026, when it's on one diagram and not the other
//   (a tag with `since: 2026` is left off the 2025 view)
//   change     what's different in 2026, for something on both
//   inDiff     (groups) also outline it in the diff, where it used to be
// edge:  { from, to, only, both, paths | paths2025 + paths2026, labels }  (from / to can be lists)

const TAGS = {
  "puzzmo.com": { colour: "var(--theme-player)", shape: "circle", about: "The site, its daily games and embeds" },
  workshop: { colour: "var(--theme-alwaysDark)", shape: "square", about: "Where teams make, upload and manage games" },
  pmmg: { colour: "var(--pmmg)", shape: "diamond", since: 2026, about: "Puzzmoland and Not Solitaire: repeat play at a shared table" },
}
const ALL = ["puzzmo.com", "workshop", "pmmg"]
const PLAY = ["puzzmo.com", "pmmg"]
const SITE = ["puzzmo.com"]
const WORKSHOP = ["workshop"]
const PMMG = ["pmmg"]

/** [x, y, width, height] */
const NODES = {
  // People
  player: { name: "Players", kind: "person", tags: PLAY, at2025: [47, 610, 54, 48], at2026: [47, 456, 54, 48], about: "Anyone on the web, in the iOS app, or playing an embed on a partner's site." },
  maker: { name: "Game makers", kind: "maker", tags: WORKSHOP, only: 2026, at: [440, 306, 54, 48], about: "People building games with the SDK, through Workshop, its MCP server and the CLI." },
  cli: { name: "puzzmo CLI", kind: "service", tags: WORKSHOP, only: 2026, at: [540, 190, 184, 76], about: "Runs on a game maker's own computer. Signs them in and uploads builds of their games to the API." },

  // Azure
  cdn: { name: "CDN", lines: ["CDN", "Fonts / Images /", "Game Builds / Etc."], kind: "cylinder", tags: SITE, at: [934, 118, 147, 147], about: "Azure blob storage behind cdn.puzzmo.com. Also holds the embed runtime and platform scripts." },
  assets: { name: "Game asset storage", lines: ["Game", "Assets"], kind: "cylinder", tags: ALL, only: 2026, at: [780, 118, 128, 147], about: "Separate storage accounts for games uploaded with the CLI, one container per team." },

  // Vercel, 2025
  static: { name: "Static Files", lines: ["Static Files", "", "index / images / fonts / etc"], kind: "box", tags: SITE, only: 2025, at: [741, 427, 214, 94], atDiff: [1262, 112, 214, 94], replacedBy: ["ssr"], about: "The built site, served by Vercel." },
  redirects: { name: "Redirects", kind: "box", tags: SITE, only: 2025, at: [741, 541, 214, 94], atDiff: [1500, 112, 214, 94], replacedBy: ["ssr"], about: "Vercel's redirect rules. Now a table in the puzzmo.com server." },
  proxy: { name: "Rewrites / Reverse Proxy", kind: "box", dashed: true, through: [30, 69], tags: SITE, only: 2025, at: [741, 654, 214, 94], atDiff: [1262, 222, 214, 94], replacedBy: ["ssr"], about: "Passed /_api/prod/ and /_cdn/ on to Render and Azure. The puzzmo.com server does this now." },
  middleware: { name: "Middleware", lines: ["Middleware", "", "oembed injection / geo ip"], kind: "box", tags: SITE, only: 2025, at: [741, 768, 214, 94], atDiff: [1500, 222, 214, 94], replacedBy: ["ssr"], about: "Added OpenGraph tags and location info to requests. Server rendering replaced it." },

  // Render: what players reach
  ssr: { name: "puzzmo.com", kind: "service", stack: true, tags: PLAY, only: 2026, since: "Oct 2026", scale: "5–20 instances", at: [387, 442, 200, 76], about: "The site, server-rendered with Tapped. Also does the redirects, rewrites and page metadata Vercel used to." },
  live: { name: "Live", kind: "service", tags: SITE, only: 2026, since: "Jul 2026", at: [387, 542, 150, 76], about: "First-party multiplayer: relays matches, and delivers invites over a socket per player. Partner embeds use it too." },
  table: { name: "Table", kind: "service", stack: true, tags: PMMG, only: 2026, since: "Nov 2026", scale: "2–6 instances", at: [387, 642, 156, 76], about: "Who's sitting at the table across every game, whose boards they can see, and high fives." },
  valkey: { name: "Table Valkey", lines: ["Valkey"], kind: "cylinder", ry: 10, tags: PMMG, only: 2026, since: "Dec 2026", at: [648, 632, 92, 66], about: "Lets the table's instances share presence, seats and messages." },
  notsolitaire: { name: "Not Solitaire", kind: "service", tags: PMMG, only: 2026, since: "Sep 2026", at: [387, 742, 210, 76], about: "The one-off at notsolitaire.com that Puzzmoland grew out of. It runs its own API and realtime, and players can move their progress to Puzzmo." },
  notsolitairedb: { name: "Not Solitaire DB", lines: ["Postgres"], kind: "cylinder", ry: 10, dark: true, tags: PMMG, only: 2026, since: "Sep 2026", at: [648, 732, 92, 66], about: "Not Solitaire's own players, games and achievements." },
  world: { name: "Puzzmoland World", kind: "service", tags: PMMG, only: 2026, since: "Dec 2026", at: [387, 842, 238, 76], about: "The little 3D world behind puzzmo.com/land. A static page shown in an iframe." },
  data: { name: "Data", kind: "service", tags: SITE, only: 2026, since: "May 2026", at: [387, 942, 150, 76], about: "data.puzzmo.com: public pages built on Puzzmo's data, starting with crosswords." },
  print: { name: "Print", kind: "service", tags: SITE, only: 2026, since: "Jun 2026", at: [387, 1042, 150, 76], about: "Prints crosswords. A static site, built from the crossword's own code." },
  partners: { name: "Marketing Sites", kind: "service", tags: SITE, only: 2026, since: "Nov 2026", at: [387, 1142, 226, 76], about: "One small server for subdomain sites such as partners.puzzmo.com." },
  studio: { name: "Studio", kind: "service", tags: SITE, at: [387, 1263, 149, 79], about: "The internal admin tool." },
  thumbnails: { name: "Thumbnails", kind: "service", tags: SITE, at: [387, 1364, 184, 79], change: "Game code no longer runs in this process. It's sent to Isolates.", about: "Draws game thumbnails and OpenGraph images." },
  bsky: { name: "Bsky Labeler", kind: "service", tags: SITE, at: [387, 1465, 192, 79], about: "Puts Puzzmo labels on Bluesky accounts." },

  // Render: what game makers reach
  assetproxy: { name: "Game Assets", kind: "service", tags: ALL, only: 2026, since: "Apr 2026", at: [830, 530, 200, 76], about: "Gives each team its own subdomain of puzzmo-game-assets.com, so uploaded games can't reach puzzmo.com's cookies." },
  workshop: { name: "Workshop", kind: "service", tags: WORKSHOP, only: 2026, since: "Mar 2026", at: [830, 640, 184, 76], about: "The developer portal, and an MCP server for coding agents. An earlier version ran from May 2025 but wasn't on that year's diagram." },
  sdk: { name: "SDK Docs", kind: "service", tags: WORKSHOP, only: 2026, since: "Jun 2026", at: [830, 750, 176, 76], about: "sdk.puzzmo.com: the guides and reference for making games." },

  // Render: the core
  api: { name: "API", kind: "service", stack: true, tags: ALL, scale: "5–60 instances", at: [698, 1147, 123, 79], change: "Took over groups and player relationships from Nakama.", about: "The GraphQL API everything else is built around." },
  faktory: { name: "Faktory", kind: "queue", tags: SITE, at: [1021, 1157, 126, 67], about: "The background job queue." },
  jobs: { name: "Jobs", kind: "service", tags: SITE, at: [1235, 1151, 133, 79], about: "Works through the Faktory queue." },
  crons: { name: "Crons", kind: "service", tags: SITE, at: [1436, 1151, 146, 79], about: "Hourly tasks, plus a check on how far behind the replica is, added in February 2026." },
  isolates: { name: "Isolates", kind: "service", stack: true, tags: ALL, only: 2026, since: "Nov 2026", scale: "2–4 instances", at: [858, 1852, 172, 76], about: "Runs untrusted game code in locked-down workers, for thumbnails and achievement rules." },

  // Nakama, 2025
  nakama: { name: "Nakama", kind: "service", tags: SITE, only: 2025, at: [387, 1681, 158, 80], atDiff: [1262, 348, 158, 80], replacedBy: ["live", "api"], about: "Handled multiplayer, groups and friends. Live took the realtime work and the API took the rest." },
  nakamadb: { name: "Nakama DB", lines: ["Postgres", "Nakama"], kind: "cylinder", dark: true, tags: SITE, only: 2025, at: [615, 1662, 121, 118], atDiff: [1500, 332, 121, 118], replacedBy: ["db"], about: "Nakama's own database." },

  // Render: observability
  gateway: { name: "Metrics Gateway", kind: "service", tags: SITE, only: 2026, since: "Apr 2026", at: [526, 1688, 218, 76], about: "Collects metrics from short-lived jobs, and polls the databases and queue for theirs." },
  grafana: { name: "Grafana", kind: "service", tags: SITE, at: [387, 1822, 162, 79], about: "Dashboards." },
  prometheus: { name: "Prometheus", kind: "cylinder", tags: SITE, at: [615, 1802, 121, 119], change: "Gained the new services, including puzzmo.com, Workshop, Table and Isolates.", about: "Scrapes metrics from the API and the other production services. Only the API and gateway lines are drawn." },

  // Render: data layer
  redis: { name: "Redis", lines: ["Redis", "Caching"], kind: "cylinder", tags: SITE, at: [861, 1448, 88, 174], about: "The API's cache." },
  dbbouncer: { name: "PgBouncer", kind: "service", stack: true, tags: ALL, at: [1000, 1457, 180, 80], about: "Connection pooling for the main database." },
  db: { name: "Puzzmo DB", lines: ["Postgres"], kind: "cylinder", dark: true, tags: ALL, at: [1001, 1585, 187, 80], change: "Now holds the Wordvault, groups and player relationships too.", about: "The main database." },
  replicabouncer: { name: "PgBouncer (read-only)", label: "PgBouncer", kind: "service", stack: true, tags: PLAY, at: [1240, 1457, 180, 80], about: "Connection pooling for the replica." },
  replica: { name: "Puzzmo Replica DB", lines: ["Postgres"], kind: "cylinder", dark: true, tags: PLAY, at: [1241, 1585, 187, 80], about: "Read-only copies of the main database: one for the app, one for analytics." },
  wvbouncer: { name: "PgBouncer (Wordvault)", label: "PgBouncer", kind: "service", stack: true, tags: SITE, only: 2025, at: [1536, 1457, 180, 80], replacedBy: ["db"], about: "Connection pooling for the old Wordvault database." },
  wordvault: { name: "Wordvault DB", lines: ["Postgres"], kind: "cylinder", dark: true, tags: SITE, only: 2025, at: [1537, 1585, 187, 80], replacedBy: ["db"], about: "The word and clue archive. Its data moved into the main database." },
  clickhouse: { name: "ClickHouse", kind: "cylinder", ry: 14, tags: ALL, only: 2026, since: "Nov 2025", at: [1001, 1708, 187, 84], about: "Gameplay and app events, which used to go to Google Analytics." },

  // Vendors
  stripe: { name: "Stripe", kind: "box", tags: SITE, at: [1502, 541, 147, 67], about: "Subscriptions on the web." },
  revenuecat: { name: "RevenueCat", kind: "box", tags: SITE, at: [1502, 621, 147, 67], about: "Subscriptions in the iOS app." },
  sailthru: { name: "Sailthru", kind: "box", tags: SITE, at: [1502, 701, 147, 67], about: "Marketing email." },
  sentry: { name: "Sentry", kind: "box", tags: SITE, at: [1502, 781, 147, 67], about: "Error reporting. Other services report here too; only the API, jobs and crons are drawn." },
}

/** Outlines. `points` is a polygon with the same number of corners in both years, so Render can grow between them. */
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const GROUPS = {
  azure: { name: "Azure", tagWidth: 57, points2025: box(888, 74, 1127, 309), points2026: box(762, 74, 1127, 309) },
  vercel: { name: "Vercel", tagWidth: 60, only: 2025, points: box(701, 401, 1047, 920) },
  vendors: { name: "External Vendors", tagWidth: 136, points: box(1476, 501, 1661, 860) },
  render: {
    name: "Render", tagWidth: 66,
    points2025: [[354, 1062], [1130, 1062], [1130, 1062], [1781, 1062], [1781, 1955], [354, 1955]],
    points2026: [[354, 408], [1130, 408], [1130, 1062], [1781, 1062], [1781, 1955], [354, 1955]],
  },
  datalayer: { name: "Data Layer", tagWidth: 92, soft: true, points2025: box(835, 1363, 1768, 1701), points2026: box(835, 1363, 1505, 1818), members: ["redis", "dbbouncer", "db", "replicabouncer", "replica", "wvbouncer", "wordvault", "clickhouse"] },
  gdb: { name: "Puzzmo DB", tagWidth: 96, soft: true, inner: true, points: box(982, 1387, 1207, 1678) },
  greplica: { name: "Puzzmo Replica DB", tagWidth: 152, soft: true, inner: true, points: box(1222, 1387, 1484, 1678) },
  gwordvault: { name: "Wordvault DB", tagWidth: 112, soft: true, inner: true, only: 2025, inDiff: true, points: box(1518, 1387, 1744, 1678) },
  gone: { name: "Gone since 2025", tagWidth: 134, only: "diff", points: box(1240, 74, 1740, 466) },
}

// The API, jobs and crons all leave through one shared line at x = 1181
const viaTrunk = (...end) => [
  [[838, 1176], [914, 1176], [914, 1088], [1181, 1088], ...end],
  [[1301, 1144], [1301, 1088], [1181, 1088], ...end],
  [[1509, 1144], [1509, 1088], [1181, 1088], ...end],
]
const WORKERS = ["api", "jobs", "crons"]
const vendor = (to, y, x, width, text) => ({ from: WORKERS, to, paths: viaTrunk([1181, y], [1494, y]), labels: [{ x, y, width, text: [text] }] })

/** A player going down the left-hand line and across to a service, with the hostname on the way */
const visit = (to, y, x, width, host, only) => {
  const path = (top) => [[[74, top], [74, y], [380, y]]]
  return { from: "player", to, only, paths2025: path(662), paths2026: path(508), labels: [{ x, y, width, text: [host] }] }
}

const EDGES = [
  // Players
  { from: "player", to: "cdn", paths2025: [[[74, 604], [74, 192], [927, 192]]], paths2026: [[[74, 450], [74, 58], [1008, 58], [1008, 111]]], labels2025: [{ x: 461, y: 192, width: 202, text: ["cdn.puzzmo.com /", "puzmo.blob.core.windows.net"] }], labels2026: [{ x: 461, y: 58, width: 130, text: ["cdn.puzzmo.com"] }] },
  { from: "player", to: "static", only: 2025, paths: [[[106, 634], [421, 634], [421, 474], [733, 474]]], labels: [{ x: 258, y: 634, width: 94, text: ["puzzmo.com"] }] },
  { from: "player", to: "redirects", only: 2025, paths: [[[106, 634], [421, 634], [421, 587], [733, 587]]] },
  { from: "player", to: "proxy", only: 2025, arrow: false, paths: [[[106, 634], [421, 634], [421, 684], [739, 684]], [[106, 634], [421, 634], [421, 723], [739, 723]]], labels: [{ x: 585, y: 684, width: 52, text: ["/_cdn/"] }, { x: 587, y: 723, width: 80, text: ["/_api/prod/"] }] },
  { from: "player", to: "middleware", only: 2025, paths: [[[106, 634], [421, 634], [421, 814], [733, 814]]], labels: [{ x: 575, y: 814, width: 172, text: ["/play", "/puzzle", "/_api/prod/can-subscribe"] }] },
  { from: "proxy", to: "cdn", only: 2025, paths: [[[957, 684], [1008, 684], [1008, 273]]], labels: [{ x: 1008, y: 354, width: 202, text: ["puzmo.blob.core.windows.net"] }] },
  { from: "proxy", to: "api", only: 2025, paths: [[[957, 723], [1008, 723], [1008, 968], [763, 968], [763, 1137]]], labels: [{ x: 763, y: 1017, width: 178, text: ["puzzmo-api.onrender.com"] }] },
  { from: "player", to: "ssr", only: 2026, paths: [[[106, 480], [380, 480]]], labels: [{ x: 222, y: 480, width: 124, text: ["www.puzzmo.com"] }] },
  { from: "player", to: "assetproxy", only: 2026, paths: [[[74, 450], [74, 380], [960, 380], [960, 522]]], labels: [{ x: 250, y: 380, width: 190, text: ["*.puzzmo-game-assets.com"] }] },
  visit("live", 580, 205, 116, "live.puzzmo.com", 2026),
  visit("table", 680, 205, 122, "table.puzzmo.com", 2026),
  visit("notsolitaire", 780, 205, 116, "notsolitaire.com", 2026),
  visit("world", 880, 205, 176, "puzzmoland.puzzmo.com", 2026),
  visit("data", 980, 205, 120, "data.puzzmo.com", 2026),
  visit("print", 1080, 205, 122, "print.puzzmo.com", 2026),
  visit("partners", 1180, 205, 144, "partners.puzzmo.com", 2026),
  visit("studio", 1303, 205, 136, "studio.puzzmo.com"),
  visit("thumbnails", 1404, 206, 168, "thumbnails.puzzmo.com"),
  visit("nakama", 1721, 200, 166, "multiplayer.puzzmo.com", 2025),
  visit("grafana", 1862, 205, 92, "dashboards"),

  // Game makers
  { from: "maker", to: "workshop", only: 2026, paths: [[[500, 330], [790, 330], [790, 678], [823, 678]]], labels: [{ x: 640, y: 330, width: 160, text: ["workshop.puzzmo.com", "sdk.puzzmo.com"] }] },
  { from: "maker", to: "sdk", only: 2026, paths: [[[500, 330], [790, 330], [790, 788], [823, 788]]] },
  { from: "maker", to: "cli", only: 2026, paths: [[[467, 298], [467, 228], [533, 228]]] },
  { from: "cli", to: "api", only: 2026, paths: [[[730, 228], [752, 228], [752, 330], [790, 330], [790, 1137]]] },
  { from: "api", to: "assets", only: 2026, paths: [[[838, 1176], [914, 1176], [914, 1088], [1181, 1088], [1181, 92], [844, 92], [844, 111]]] },

  // To the API, from above
  { from: "ssr", to: "cdn", only: 2026, paths: [[[597, 460], [1090, 460], [1090, 340], [1008, 340], [1008, 273]]], labels: [{ x: 690, y: 460, width: 124, text: ["/_cdn/  /_embed/"] }] },
  { from: "ssr", to: "api", only: 2026, paths: [[[597, 498], [763, 498], [763, 1137]]], labels: [{ x: 680, y: 498, width: 84, text: ["/_api/prod/"] }] },
  { from: "assetproxy", to: "assets", only: 2026, paths: [[[860, 524], [860, 273]]] },
  { from: "live", to: "api", only: 2026, both: true, paths: [[[543, 580], [763, 580], [763, 1137]]] },
  { from: "table", to: "valkey", only: 2026, both: true, paths: [[[557, 666], [641, 666]]] },
  { from: "table", to: "api", only: 2026, both: true, paths: [[[557, 712], [763, 712], [763, 1137]]] },
  { from: "notsolitaire", to: "notsolitairedb", only: 2026, paths: [[[603, 766], [641, 766]]] },
  { from: "notsolitaire", to: "api", only: 2026, both: true, paths: [[[603, 810], [763, 810], [763, 1137]]] },
  { from: "data", to: "api", only: 2026, paths: [[[543, 980], [763, 980], [763, 1137]]] },
  { from: "print", to: "api", only: 2026, paths: [[[543, 1080], [763, 1080], [763, 1137]]] },
  { from: "workshop", to: "api", only: 2026, paths: [[[824, 700], [763, 700], [763, 1137]]] },
  { from: "sdk", to: "api", only: 2026, paths: [[[824, 812], [763, 812], [763, 1137]]] },

  // To the API, from below
  { from: "studio", to: "api", paths: [[[542, 1303], [763, 1303], [763, 1246]]] },
  { from: "thumbnails", to: "api", paths: [[[577, 1404], [763, 1404], [763, 1246]]] },
  { from: "bsky", to: "api", paths: [[[585, 1505], [763, 1505], [763, 1246]]] },
  { from: "prometheus", to: "api", paths: [[[743, 1862], [763, 1862], [763, 1246]]] },
  { from: "grafana", to: "prometheus", paths: [[[555, 1862], [609, 1862]]] },
  { from: "prometheus", to: "gateway", only: 2026, paths: [[[675, 1798], [675, 1772]]] },
  { from: "gateway", to: "datalayer", only: 2026, paths: [[[750, 1726], [828, 1726]]] },
  { from: "api", to: "nakama", only: 2025, paths: [[[688, 1191], [661, 1191], [661, 1609], [466, 1609], [466, 1674]]] },
  { from: "nakama", to: "nakamadb", only: 2025, paths: [[[551, 1721], [609, 1721]]] },

  // Running game code
  { from: "api", to: "isolates", only: 2026, paths: [[[800, 1242], [800, 1890], [851, 1890]]] },
  { from: "thumbnails", to: "isolates", only: 2026, paths: [[[577, 1430], [800, 1430], [800, 1890], [851, 1890]]] },

  // The API, jobs and crons
  { from: WORKERS, to: "cdn", paths: viaTrunk([1181, 192], [1089, 192]) },
  vendor("stripe", 574, 1342, 182, "Payment Processing (Web)"),
  vendor("revenuecat", 654, 1346, 176, "Payment Processing (iOS)"),
  vendor("sailthru", 734, 1343, 128, "E-mail / Marketing"),
  vendor("sentry", 814, 1345, 108, "Error Reporting"),
  { from: "api", to: "faktory", paths: [[[840, 1191], [1014, 1191]]] },
  { from: "jobs", to: "faktory", paths: [[[1229, 1191], [1154, 1191]], [[1251, 1149], [1251, 1131], [981, 1131], [981, 1191], [1014, 1191]]] },
  { from: "crons", to: "faktory", paths: [[[1461, 1149], [1461, 1131], [981, 1131], [981, 1191], [1014, 1191]]] },
  { from: "api", to: "datalayer", paths: [[[840, 1191], [848, 1191], [848, 1315], [1301, 1315], [1301, 1356]]] },
  { from: "jobs", to: "datalayer", paths: [[[1301, 1238], [1301, 1356]]] },
  { from: "crons", to: "datalayer", paths: [[[1509, 1238], [1509, 1315], [1301, 1315], [1301, 1356]]] },
  { from: "dbbouncer", to: "db", paths: [[[1094, 1555], [1094, 1578]]] },
  { from: "replicabouncer", to: "replica", paths: [[[1334, 1555], [1334, 1578]]] },
  { from: "wvbouncer", to: "wordvault", only: 2025, paths: [[[1630, 1555], [1630, 1578]]] },
  { from: "db", to: "replica", paths: [[[1195, 1625], [1235, 1625]]] },
]
