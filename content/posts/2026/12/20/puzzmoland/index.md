+++
title = 'Puzzmoland Tech'
date = 2026-12-20T16:41:16Z
authors = ["orta"]
tags = ["tech", "multiplayer", "sandboxing"]
theme = "outlook-hayesy-beta"
+++

## Infinite Play Puzzmo

This year Zach & I had a gentleman's agreement with Andrew that we'd get around to some form of repeat play / infinite games on Puzzmo. I had spent a bit of time sketching out the shape of some of the necessary system mid-way through the year, but didn't take it too seriously.

On the creative side, we didn't really have a good idea what to do with the concept: just let you play Flipart on repeat? Is that, like, compelling? I'm sure there are people which would love that but we could have just done that anytime and it was a bit of a meh idea.

Separately, Zach turned up with 'solitaire together' a prototype of a game after having worked on a library for making card games:

![A Slack message from Zach Gage on Wednesday, July 15th at 4:41 AM: "uh ok somehow tonight im working on a sort of ultracasual hell solitaire somehow? if you want to try:", then a link to the prototype, then "it's my 2-draw klondike, but massively passively multiplayer + an insane quantity of secret achievements (a la rngdle)"](<zach-notsolitaire-prototype.png>)

This cute little solitaire game took a few months to productionize with Zach, Gary and Saman getting it into a reasonable spot and turned into notsolitaire.com on October 13th.

(not) solitaire turned out to be very popular, having traffic comparable to puzzmo.com at times! Which luckily meant we had found ourselves an archetype for what a repeat play game could be on Puzzmo: Passively Massive Multiplayer Games (PMMG). They mix some of the interesting 'shared-world' mechanics from games like Elden Ring or Super Mario Wonder for short-term interest with the mystery of achievements for long-term interest.

As I wasn't involved, I can't really write much about the project as it was happening.

(not) solitaire was built as a one-off, it copies code directly out of our modern shared games repo operates its own servers for the API and real-time, hosts its own data and has a deep integration between game-code and platform-code. Not a simple project, but certainly well isolated. If we were going to bring the ideas from (not) solitaire to Puzzmo it was going to be an effective re-write!

That's when it started falling into my purview and I joined the project. So, let's go through the systems Gary, Zach and I built to ship Puzzmoland between November and Decemeber.

## Repeat Play Infra

The data-models for Puzzmo really didn't anticipate a world where there isn't an exclusive puzzle for the game to boot up with. So we first spec'd out the bootstrapping process for a game to handle not being given a puzzle to work with.

As none of the games we planned to ship are curatorial we could re-use our existing puzzle pool system (basically blob storage with thousands of pre-generated puzzle definitions) to define the amount of possible puzzles (in Solitaire's case: shuffles.)

Then we needed a new format for data storage: we don't really have a '`user <-> game`' storage system, mainly just '`user <-> puzzle`' (general gameplay state) and so we needed to figure out that infrastructure.

Gary and I spec'd it out over a few days, and then he built the server side infra for it!

## Shared World Multiplayer (table.puzzmo.com)

This year we moved our multiplayer server in-house (see the 2026 write-up). For the PMMG style multiplayer, we needed something different from how that worked however.

Our multiplayer server acts mostly as a relay for gameplay, with a pretty low memory budget for a multiplayer match and we just use a big instance for tracking connected websockets and sending occasional realtime message to them. Big chunky server, vertical scaling.

With table.puzzmo.com we want to be able to instance horizontally as a scaling technique, that means centralizing state inside a caching server which treats everyone as being on a single table but algorithmically deciding where people 'sit' and who they sit next to and that instance is relaying those messages to the right folk.

## Achievements

Achievements in (not) solitaire was a system that's got some complexity but is still pretty easy to wrap your head around:

- There is a big list of achievements in the server
- In the game client, it tracks events in `if` statements: `if (num(run.undos) === 0) unlock("no-regrets")`
- At build time we have a vite plugin switch out the keys used to obfuscate
- The client tells the server what is unlock, the server responds with info for a toast popup
- The server tracks achievements when dealing with aggregate stats

This is a good first iteration, it kept the achievements out of a quick ask of Claude and some network inspecting but it still had a lot of client-side trust, it tied the source code to the number of achievements and the server needed to understand the game code. Reasonable trade-offs for a one-off side project where the motivations are to keep people from trivially learning the whole list.

On switching over to Puzzmo, I also had to balance the desire for our editorial team to be involved in the process, which meant adding an extra inflection point to the system that was powered by our database.

So now:

- Games can have a server-side JS bundle, which never gets sent to players
- A game's achievements live in the database (edited via Workshop), each with an expression for when it unlocks
- As you play, the game keeps a list of events: `[3808, "m", "t6", "f0", 1]`. Strictly speaking, has no idea what achievements exist
- That event list is sent up to the API every few seconds, and when the game ends
- The API passes the events to the game's server-side bundle, which runs in our isolates JavaScript server
- The bundle replays the whole game from those events, and either rejects it or hands back a bucket of 'facts': `{ won: true, undos: 0 }`
- The API adds those facts to your running totals, then runs every achievement's expression against both: `round.won && round.undos == 0`
- Anything new gets saved, and sent back to the client for a toast popup

![How a Puzzmoland achievement unlocks](achievements.svg)

This gives a game a chance to say 'this event log is impossible' (a first for Puzzmo) but also allows for editors to be able to look at achievements en-masse and make their own changes independently.

{{< imageHighlight src="workshop-achievements-editor.png" alt=`The achievements editor in Puzzmo Workshop, a spreadsheet-like table of 405 achievements. Each row has a game, emoji, name, description, tier, rule, when it's checked and status. The rows on screen are for a game called Logjam, with rules like "round.won && round.moves >= 50" for The Scenic Route. Second Draft is selected, and a sidebar on the right shows its full details above a panel for connecting a coding agent.` >}}

This separation of achievement definitions being in the db, and not in the source-code has an interesting tension though. If you want to add facts or events which influence achievements you need to have both the source code and the achievements in mind.

To solve this, we have support for an MCP and/or connecting directly to your browser. That way a tool like Claude Code / Codex etc, can work on the source code of your game and then send proposals for achievement db changes.

It's totally possible to work without, there are debugging tools for all of the seams of the system but it is a very smooth system to work with an agent.

These proposals are based on GitHub's Pull Requests but for changes to achievements for a game. Reviewable, commentable and mergable by someone else.

{{< imageHighlight src="workshop-achievements-proposal.png" alt=`A proposal called "Three not four" in the Workshop achievements editor, described as "Let's make this one easier to achieve". It changes one Logjam achievement, Off and Flowing, with the edited cells highlighted in green. A sidebar compares the saved and new versions: the description goes from four or more squares to three or more, and the rule from "round.firstGain >= 4" to "round.firstGain >= 3". Below that is a box for review comments, and a Merge button.` >}}

This gives our editors a chance to be involved, and also a way for us to be able to potentially hook in user-created achievements as they'd just be looking at the available facts. It would still require the game to have thought about that data ahead-of-time but now we've got ~4 games at a good place for achievements then a lot of the core systems are pretty tight.

## Other Player Thumbnails

(not) solitaire only needed to run the same solitaire games, for Puzzmo we need to be able to support running potentially any game's thumbnails in your browser.

When Puzzmo was originally architected we had two rendering paths for a game: the full game engine, and a small SVG thumbnail. The SVG thumbnail lives in a separate JS bundle which doesn't need all the game assets (like wordlists etc) to show a representation of the current puzzle. It's how we do our homepage.

Our first pass for rendering the other players was to re-use the SVG thumbnails and render those every so often for updates. This worked, then we tried to solve animation in this space and things really started to get messy.

I took our first shot at it by adding an animation declaration system to the SVGs and a `key`, then adding a reconciler which looked at the differences between two SVG renders and then apply CSS animations/transforms to the shapes to make it move.

This trade-off was great (same rendering path, games can opt-in to support for animations by adding attributes) but what wasn't great was the performance of both the CSS animations on large SVGs (face cards), security was dubious (we need the same origin or we're parsing and unparsing the SVG to text to do any work) and a lot of main-thread reconciliation work.

This technique only lasted a week or two before we called it on this technique. Gary then pitched an alternative which first re-used the reconciler then eventually dropped the SVG renderer entirely.

Gary's alternative was to add a third renderer which is only used for PMMGs. This renderer acts more like a small state machine for representing small SVGs in a `<canvas />`. His technique would could draw the SVGs into re-usable sprites on an off-screen worker, then the thumbnail code from the game describes the sprites and their transforms.

{{< iframe src="/table-boards/index.html" title="How Puzzmo draws another player's Flipart board: a turn is sent as a string, the game's sandboxed code makes a scene from it, and Puzzmo animates what changed" height="max(480px, min(622px, (700px - 100vw) * 999))" >}}

Or how our solitaire renderer works:

{{< iframe src="/table-boards/freecell.html" title="How Puzzmo draws another player's Freecell board: a move is sent as a string, the game's sandboxed code makes a scene with a node for each card, and Puzzmo slides the cards which moved" height="min(640px, max(560px, (100vw - 700px) * 999))" >}}

It's safe to say that I wasn't wild on adding a third renderer for game developers to manage but this technique really nails a bunch of issues:

- Game code is fully sandboxed in null origin workers
- Canvas rendering is very fast, it looked to be about 8x times faster
- Canvas rendering can also be moved to a background thread
- We only work with re-usable bitmaps, so the memory for 52 cards was significantly smaller

The game code is very reasonable to work with but quite foreign to web developers in the way that 'render an SVG' is.

## "Puzzmoland"

We settled on Puzzmoland quite late in the process ('unlimited' and 'infinite' were in the running.) Zach offered the name in a standup, and I threw it into the app the next day to see if it fits. The day after that, Zach dropped a rough implementation of the lobby background and I was bowled over:

{{< iframe-when-visible src="puzzmoland.puzzmo.com/" title="Puzzmoland, a little 3D world of characters wandering about and playing games" height="480px" themed="true" >}}

I wanted to give Zach and [Andy](https://www.mobygames.com/person/230907/andrew-hull/) the freedom to iterate on the background for the Puzzmoland lobby independent of the complicated deploy / CI infra for Puzzmo, and so it lives as its own little static-site over at <https://puzzmoland.puzzmo.com> and we simply iframe it in the application.

## Migration

Given how successful (not) solitaire was we needed a path to have a user bring over their progress to Puzzmoland. This was both a lot of work, but also not. A lot of my work in this space was trying to figure out how the two very different systems could work together. In the end, because they both used the same game engine, I could rely on re-running each stored gameplay to fill up a user's fact buckets in Puzzmoland and then simply trust that the achievements unlocked were indeed legitimate and directly ported the unlocked state for our corresponding achievement definitions.

This gave an around 90-95% parity, which is certainly good enough for most folks without breaking the back of the server-side implementation to try and replicate every possible feature of a freeform system.

You can play Puzzmoland at <https://puzzmo.land>
