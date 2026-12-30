+++
title = 'Annual Writeup'
date = 2026-11-08T09:48:32Z
authors = ["orta"]
tags = ["tech"]
theme = "outlook-hayesy-beta"
+++


Well, here we are again. Another trip around the sun! This year has been a real strange one. Like last year, a significant amount of work has been going on for stuff that is behind the scenes but we did get a burst of user-facing activity via the Jubilee and end of year.

We're now 1.5 years into the Claude Code era of programming, and that has all sorts of interesting trade-offs: we're still the same size in terms of engineers, but we can pull off a more complicated architectural setup between us all.

If last year was a trend of trying to move off systems in the Puzzmo frontend, this year has been trying to consolidate and own all of our systems on the backend.

- We've migrated from [Nakama](https://heroiclabs.com/nakama/) to our own self-hosted networking infrastructure for multiplayer
- We've moved off some custom Vercel middleware implementations to an in-house React server-side rendering framework
- We've moved gameplay stats from Google Analytics to a self-hosted Clickhouse instance
- All services now default to using a self hosted prometheus/grafana observability

Then there's just a bunch of stuff which has not really hit the public around preparations for letting people make their own puzzles and games on Puzzmo.

Finally, there has been a substantial amount of work on the space of trying to allow more team members to be able to contribute code in spaces where previously it was out-of-reach due to technical constraints or stability concerns.

## Puzzmoland

There's a [full writeup on the infra for Puzzmoland here](/posts/2026/12/20/puzzmoland/).

## Backend Moves

{{< iframe src="/architecture/index.html" title="Puzzmo's architecture in 2025 and 2026, and what changed" height="90vh" wide="true" >}}

### Nakama -> live.puzzmo.com

At the start of last year, Nakama handled a few things for us:

- Friend relationships
- Group membership and metadata
- Real-time connectivity (server-side messages, multiplayer etc)

Having a second server and db for these core aspects of the social experience was somewhat painful, but not too terrible because Nakama has a  well thought our API and db schema.

Eventually though, when we switched from [Friends to Follows](/posts/2026/02/06/follows-not-friends/) I took the chance to move the player <-> player relationship system in-house.

The initial impetus here for the migration was that I wanted a way to handle multiplayer inside an iframe embed on a partner's website. Nakama's JS client was pretty heavy as a dependency and I had already factored the internal API for networking to use its own shape.

So, I worked with the team at The New Yorker last year to make a new multiplayer server which handles its own websocket and passes the games the exact same API as we use on puzzmo.com with Nakama.

Which meant we had roughly 1.5 out of 3 things Nakama handled switched over.

So, [Gary](https://madebygare.com) took on the task of re-creating the group infrastructure in-house, building a dual-write system to ensure a smooth migration when we stopped writing to Nakama's group infra.

Next, he took on figuring out how to convert my prototype one-off for The New Yorker and turn it into a scalable multiplayer server in our usual server-side setup of TypeScript/Vite/Fastify so that any external embed can have multiplayer from the same servers as we do.

### Server-side Puzzmo.com

Puzzmo started off live as a small [expo app](https://expo.dev) using React Native. Now it's running on a few reasonably hefty server instances on Render.

I had a few goals in mind with this one, and it's taken a few years to get here:

- Replace janky pre-rendering on deploys for certain pages
- Replace Vercel middleware with native hooks for things like OpenGraph tags
- Allow for server-side queries for our Relay queries

I wanted to be able to server render our pages, but I'm not that excited about a lot of the machinery involved in the React Server Components APIs. When I audited existing frameworks for server-side rendering, I was looking to take on an incredible amount of client, server and tooling (types) surface area for API's which overlapped considerably with Relay's.

It seems like while the [Artsy Omakase](https://deepwiki.com/artsy/artsy.github.io/3.3-omakase-technology-stack) stack is solid - it's just not popular enough for other people to be making great integrations with their existing server-side infra.

So, in the 2024 I went and audited to Artsy's server-side rendering (SSR) framework built into the core of it's application: [Force](https://github.com/artsy/force). I took notes, asked alumni and current Artsy folks what they'd do differently and started to build a [server-side rendering example](https://github.com/orta/relay-vite-ssr-example) which baked in the assumption of you using the the Artsy Omakase.

With that example as a baseline, the next server-side app we were building was going to act as the test-case for this new SSR framework. That turned out to be some prototypes I made when talking with the New Yorker, and those eventually turned into the base for the first implementation of Puzzmo Workshop and a separate library called [Tapped](https://github.com/puzzmo-com/Tapped#tapped) for handling the SSR only.

With Tapped now existing and not having any obvious blockers, I started the work to migrate off React Native and that eventually unblocked moving Puzzmo over to a server-side framework. It just didn't feel worth trying to manage React Native complications also on the server, too many abstractions!

It took a long while for me to come back and get my hands dirty in building out the second implementation of Workshop which gave tapped all the necessary features and routing options to handle all the edge cases for a pretty mature codebase. I feel like I haven't had to go down to the Tapped level abstraction in many months.

The 'convert to server-side rendering' PR is our (current) longest running PR at just under a year of work every few months! Landing SSR came with some very drastic perf improvements: loading the homepage of Puzzmo went down from about 3-4 seconds, to 0.5 seconds.

It also came with an interesting downside in that the daily changeover started to crash once again because so many clients were (quickly) connecting instantly because we have a 'reload people on the homepage' feature and also all caches need to be evicted etc. This hasn't happened since Gary discovered that we were re-creating the whole GraphQL API per-request.

It took me and Gary a week or two to hammer out enough API and db performance overhead that we didn't get downtime for 5-10m each morning at daily puzzle changeover.

One surprising win, is that our server bills roughly halfed when switching over to Render from Vercel. Mostly bandwidth costs, I assume because render uses the Cloudflare cache vs Vercel needing to run middleware across all requests to do opengraph stuff.

## Making Puzzles, making Games

### Goals

A few months into using Claude Code, it was becoming pretty obvious to me that we were going to be looking at a whole new set of people being able to make games. Web games are literally in the test suites and are baked into the models.

So, I worked with Zach and Andrew to pitch upwards that we should start looking at making it possible for people to be able to make and upload their own games on Puzzmo. This got a nod of approval and we've been exploring the space since.

My internal pitch last October was: we make a new platform for Crossword editors which we offer partners, we take that and make it available to the public for people to be able to embed on their blogs. While that is happening we start building a whole new game creation system and SDK which is simpler and requires no custom code to be written server-side.

### SDK and Simulator

All new games this year shipped using the new Puzzmo SDK, and I expect by the end of December I'll have finished migrating all prior games (~~only 6 more to go!~~ All of them have a PR now)

While we got a lot of value from React + Redux for our games, it's not realistic to expect others to use the same technical foundations. So, the Puzzmo SDK can go as low-abstraction as a `<script>` tag, but for our usage it's a mix of a Vite plugin and an npm import for the SDK.

The SDK therefore aims to feel much closer to a web 1.0 library: event emitters, callbacks and string in/out. It comes with no state or framework style opinions and is flexible enough to work with something like pico8 or Godot if needed.

This simplicity meant that a lot of our prototypes games are first built entirely in a single `index.html` with a `<script>` using an agent like Claude Code or Codex.

I consolidated all build infra into Vite plugins, which is useful because we can use it to inject a Puzzmo simulator into the document in development builds. The simulator is an re-write of the games jig with a focus on portability. The simulator will respond and send the same types of messages Puzzmo would - but inside the same DOM, greatly reducing the need for others to maintain a custom environment.

There's a pretty extensive SDK documentation and guides for people making games which I've been writing over the last year.

### Workshop

Our first version of workshop was built with the help of the Boston Globe, [Saman](https://trashmoon.com) led a lot of the _'get a partner making puzzles'_ phase of the project.

At the same time, Zach and I had been building separate infrastructure for handling game development which was separated from puzzle management. Sorta like how apple has developer.apple.com and the appstoreconnect.apple.com.

We released Headline Shuffle, Ribbit and Hue Complete Me using this infrastructure and the new SDK. That meant rolling out uploading systems, new ways to bootstrap a game, migrating more hard-coded systems which were previously handled by game plugins into db and building more deed-driven systems which moved more control to game devs and building new game previewing systems.

Once the Boston Globe had launched, we look at the two sets of infrastructure and concluded that it's a simpler world if there's just one "Workshop" concept and consolidated on the game development codebase.

### Losing Trust

When you start to bake in the assumption that you don't trust the code in your application, it turns out you have to do a significant amount of work to isolate and sandbox that code!

Some key changes I have made in the last year:

- The per-game thumbnails now have their code evaluated on a null-origin iframe, and the same for displaying the SVG it outputs
- Games are given a per-team `<team>.puzzmo-game-assets.com` URL so that they don't have access to puzzmo.com's cookies etc
- We have a new isolates server which is a mix of Rust and TypeScript which acts as a queuing system for isolated short-term JavaScript evaluation
- All server-side thumbnail rendering in OpenGraph calls happens via the isolate system

Things which were traditionally 'just run in the browser' for us now assume potential malicious intent.

### Bringing info to the Game Developer

The Workshop web UI for games contains a lot of data for understanding how your game is going, and there's a lot of user-facing docs in the SDK site explaining how to make a game.

One thing which has been working out well for having games dev not need access to the Puzzmo source code is providing a MCP for agentic tools to be able to answer informed requests about games being played.

To make that possible we expose quite a few tools via the MCP server which provides developers with insight which is typically only available to the platform admins. These let you stay in the editor for longer!

Managing your game's metadata:

- `list_accessible_games`: given team tokens (e.g. from ~/.puzzmo/config.json), says which games each one can manage.
- `get_integration_docs`: lists the integration docs available to a team, or returns one doc's markdown.
- `get_integrations_context`: fetches the schema, an example, the rule docs and recent deed samples a game needs before its puzzmo.json integrations are edited.
- `validate_integrations`: checks an edited integrations block against the schema so the agent can fix it before saving.

Getting a game ready to launch:

- `get_game_todo`: the game's checklist of platform features in suggested build order, with what's done and what to do next.
- `set_game_features`: ticks features off that checklist once they've shipped, or un-ticks them.
- `get_game_help`: returns the game's how-to-play page, whether it's still the template, and two Puzzmo help pages to model it on.
- `get_playtest`: your game's playtest, which is up to 20 puzzles people can play from one link before the game is out, and who can open it.
- `set_playtest`: picks the playtest's puzzles and their order, and whether it's open to anyone with the link or just your team and beta testers.

Managing your daily puzzles:

- `get_puzzle_format`: recent puzzles as complete files, plus supported remixes, so new puzzles can be modelled on real ones.
- `validate_puzzles`: checks puzzle files aren't empty or too big before upload; the puzzle content itself is left to the game's own parser.
- `upload_puzzles`: adds puzzles to the end of the game's pool, scheduled in filename order and shown to players without further review.
- `get_puzzle_schedule`: shows whether daily scheduling is running, what's queued, and which upcoming days have no puzzle.
- `remove_pool_puzzles`: takes puzzles out of the pool before they're scheduled.

Building a PMMG:

We've been trying to ensure that working with the MCP should be on par with using the Workshop UI for building a PMMG

- `get_repeat_play`: how your game's repeat play is set up, where the team can play it, and what's stopping everyone else from playing it.
- `set_repeat_play`: sets your game up for repeat play, or changes things like its opening dates, background, puzzle source and genres.
- `use_repeat_play_pool_version`: switches players over to a new pool of puzzles, once you've uploaded it with the CLI.
- `get_achievements_status`: what your game measures, every achievement with its rule and any problems with it, and what to do next.
- `get_achievement_genres`: the genres which share achievements across games (like `cards`), and what your game needs to report for those to unlock.
- `list_achievement_rounds`: the last ten rounds each team member played, how they ended and what they unlocked.
- `explain_round`: goes through one round step by step to say why an achievement did or didn't unlock.
- `evaluate_expression`: tries out a draft achievement rule against your team's real rounds.
- `replay_round`: runs those rounds through a new build to see which achievements would change before you ship it.
- `validate_achievements`: checks a drafted achievements file for problems, without changing anything.
- `propose_achievements`: puts that file up for review in Workshop, like a pull request. Nothing reaches players until someone merges it.
- `get_achievement_proposal`: reads back the reviewers' comments so the agent can make changes and propose again.

I've found that I can often answer 'Did you ask Claude/Codex in that project?' when people ask me about how different parts of the leaderboard, user storage, completion sidebar info, tutorials etc.

## The Crossword

Our Crossword hit a level of gameplay-stability this year, but has a near constant need for tweaks for platform-level cases. Settings which we don't really want to ship to Puzzmo users, novel ways to handle attribution, different layouts, hidden buttons, keyboard settings, custom fonts & colours etc.

This made it a strange game for our games team to maintain, the adjustments weren't coming from inside the house and it was hard for them to schedule or understand the work needed.

So, after having successfully shipped two games using the SDK with Zach (Ribbit and Hue Complete Me) I took the Crossword to be the first "original" Puzzmo game which should be ported to the SDK. In the process, I could migrate it into the Puzzmo monorepo, along with some of the servers which re-used its code: the opengraph renderer and printing servers.

It was a complicated port to the SDK, as the Crossword used almost all of our core platform features (including a bunch we don't want to make available to the public in the DSK) but with some patience, and many test deploys outside of US timezones we eventually got it migrated and the responsibilities for maintaining the Crossword now lives with the app team instead of the game team.

Related, this year also had me working on a 6 month project to really nail down the xd crossword format that we've been using and extending. I chatted with [Ryan Fitzgerald](https://github.com/rf-) (who maintains [Ingrid](https://ingrid.cx), a popular modern Crossword construction tool) about what it could mean to make the file format be useful for both players and editors.

We worked with [Saul](https://saul.pw), the original spec creator, on a shape for a version 4 of the format. Then [Alex DeJarnett](https://github.com/alexdej), [flat-tiger](https://github.com/flat-tiger) (yep) and [Michael Camilleri](https://github.com/pyrmont) got involved in trying to really firm up the spec. I've been treating it as a release candidate as of last week.

This new xd version means we (Puzzmo) don't have a forked implementation, and I think we've really worked through the problem domain very thoroughly and have a really great, readable way to describe all of the Crosswords which have been archived by [gxd](https://xd.saul.pw), and all of the ones in the Puzzmo database.

## Allowing a Second Language in The Stack

I've been pretty adamant about only have TypeScript inside Puzzmo, I'm not deeply against other languages but I have seen cases where someone gets to use their pet languages and no-one else is too interested in working in that space at prior jobs. So, it really took a cultural shift in JavaScript toolmakers that Rust is a good systems language and should be respected. We use it via Vite, Relay Compiler, Turborepo, SWC, oxlint and StyleX - that's like nearly all of our core tools!

I tested the water a bit back in 2024 by making a "TypeScript type to Swift struct" conversion tool for the iOS native app. _Yes_, I was forced to include Swift in the codebase but that's basically non-negotiable for interacting with iOS. This was in the pre-Agent LLM days, so I had to learn all the tooling and culture for Rust myself.

This was useful when I was reflecting that maybe we would need to build our JavaScript isolates system in a native language. Trying to evaluate JavaScript safely is tricky to do from _inside_ JavaScript, so maybe we have an isolates system which interacts with v8 from Rust? After exploring the space, I didn't go that route but it kinda broke my seal on mentally allowing Rust.

The main place where we currently write our own Rust is in build scaffolding and codegen. I ported [sdl-codegen](https://github.com/puzzmo-com/sdl-codegen) to Rust, which reads Prisma files, GraphQL, TypeScript resolvers and JSON Schemas to really tighten the edges of the API. It used to take 20 odd seconds for a full run, and I had built dev servers for it but when you are doing a `git pull` you really need to do a clean slate run.

So, `git pull`'s hooks went from 20s to under 1s - and that was fast enough to also add in a few more tasks like db migrations, yarn installs and the relay compiler. I wanted to avoid requiring us JavaScript folks from needing a full rust development environment in the monorepo so I have the build process actually happen inside our [open source repo](https://github.com/puzzmo-com/oss/blob/main/.github/workflows/publish-codegen.yml).

## Games

We shipped a bunch of games!

- Headline shuffle (limited run)
- Ribbit
- Hue Complete me
- Draw 2 Solitaire
- Flipflop Solitaire
- Freecell
- notsolidaire.com

We even ended support for a game:

- Wordbind ended jan 15th

## Partners

- ~4x more new partners than last year
- MSN
- USA Today
- Ziosk
Games;

## State of Our Git

Scale: about 1,600 merged PRs, workspaces 19 → 35, Prisma models 78 → 105, and CLAUDE.md files 1 → 27.
