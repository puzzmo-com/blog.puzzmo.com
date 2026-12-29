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

![alt text](<zach-notsolitaire-prototype.png>)

This cute little solitaire game took a few months to productionize with Zach, Gary and Saman getting it into a reasonable spot and turned into notsolitaire.com on October 13th.

(not) solitaire turned out to be very popular, having traffic comparable to puzzmo.com at times! Which luckily meant we had found ourselves an archetype for what a repeat play game could be on Puzzmo: Passively Massive Multiplayer Games (PMMG). They mix some of the interesting 'shared-world' mechanics from games like Elden Ring or Super Mario Wonder for short-term interest with the mystery of achievements for long-term interest.

(not) solitaire was built as a one-off, it copies code directly out of our modern shared games repo operates its own servers for the API and real-time, hosts its own data and has a deep integration between game-code and platform-code. Not a simple project, but certainly well isolated. If we were going to bring the ideas from (not) solitaire to Puzzmo it was going to be an effective re-write!

That's when it started falling into my purview and I joined the project. So, let's go through the systems Gary, Zach and I built to ship Puzzmoland between November and Decemeber.

## Repeat Play Infra

The data-models for Puzzmo really didn't anticipate a world where there isn't an exclusive puzzle for the game to boot up with. So we first spec'd out the bootstrapping process for a game to handle not being given a puzzle to work with.

As none of the games we planned to ship are curatorial we could re-use our existing puzzle pool (basically blob storage with thousands of pre-generated puzzle definitions) systems to defining the amount of possible puzzles (in Solitaire's case: shuffles.)

Then we needed a new format for data storage: we don't really have a 'user <-> game' storage system, mainly just 'user <-> puzzle' (general gameplay state) and so we needed to figure out that infrastructure.

Gary and I spec'd it out over a few days, and then he built the server side infra for it!

## Shared World Multiplayer (table.puzzmo.com)

This year we moved our multiplayer server in-house (see the 2026 write-up). For the PMMG style multiplayer, we needed something different from how that worked however.

Our multiplayer server acts mostly as a relay for gameplay, with a pretty low memory budget for a multiplayer match and we just use a big instance for tracking connected websockets and sending occasional realtime message to them. Big chunky server, vertical scaling.

With table.puzzmo.com we want to be able to instance horizontally as a scaling technique, that means centralizing state inside a caching server which treats everyone as being on a single table but algorithmically deciding where people 'sit' and who they sit next to and that instance is relaying those messages to the right folk.

## Achievements

Achievements in (not) solitaire was a system that's got some complexity but is still pretty easy to wrap your head around:

- There is a big list of achievements in the server
- In the game client it tracks events in `if` statements: `if (num(run.undos) === 0) unlock("no-regrets")`
- The client tells the server what is unlock, the server responds with info for a toast popup
- The server tracks achievements when dealing with aggregate stats

This is a good first iteration, it kept the achievements out of a quick ask of Claude and some network inspecting
