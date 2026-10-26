+++
title = 'Shipping All Games'
date = 2026-10-26T12:11:10Z
authors = ["orta"]
tags = ["tech"]
theme = "outlook-hayesy-beta"
+++

When we decided to commit to ship a version of Puzzmo which had a drastically reduced number of games, it meant introducing a bunch of new systems around how we define something which is subscribable, three new navigation designs and a .

## Puzzle Sources and Playlists

Earlier on in the year I was presented with the problem of a partner wanting to vendor a game we made for them, which was not going to be on puzzmo.com. We had one case in this space, the SF Gate mini crossword which was a special case of a puzzle which only shows on a single partner's subsite ([puzzmo.com/+/sfgate/today/](https://www.puzzmo.com/+/sfgate/today/).)

As it was the first of it's kind, I let it live with the rest of the puzzles we show on puzzmo.com and then added a quick hack to filter it if you're not on on that version of the page. But it was always a strange edge case, so I introduced a new concept [PuzzleFeeds](./puzzle-feeds-proposal.png) which was meant for decoupling the syndication of puzzles from the people who created them. The PuzzleFeeds still haven't got much use but it came along with a type which really has paid for itself!

```prisma
/// A producer of PuzzleDailies: a submission queue or a game schedule, one row per producer.
/// A source answers "what made this recommendation that live on the daily?"
model PuzzleFeedSource {
  id String @id

  slug String @unique

  /// What a player sees when they this. Queues have their own displayName; schedules have
  /// only a slug and a gameNameOverride, so this is where a name like "ClearArt" lives.
  displayName String

  /// What a game card says for this source, overriding its remixes' descriptions and its game's oneliner
  description String?

  /// What a game card is titled for this source, overriding its remixes' names and the game's. A pipe
  /// marks the part drawn inverted, as in a puzzle's gameNameOverride: "Really |Hard| Chess"
  gameNameOverride String?

  /// The producer. Exactly one is set, and unique so a producer cannot own two source rows.
  
  queue   PuzzleSubmissionQueue? @relation(fields: [queueID], references: [id], onDelete: SetNull)
  queueID String?                @unique

  gameSchedule   GameSchedule? @relation(fields: [gameScheduleID], references: [id], onDelete: SetNull)
  gameScheduleID String?       @unique
}
```

Now this is a useful conjugation type, it's a way to describe every currently possible way to generate a puzzle which can appear on our homepage within our codebases (right now `null` for `queueID`/`scheduleID` means hand-made/uploaded.)

I had a prototype of ability to add/remove items from your homepage by introducing a way to add a pin which would add something which wasn't our default (so you could have subscribed to the SF Gate Mini on your existing today page) or add an exception (e.g. remove something that was already added like Really Bad Chess.)

This was a pretty solid first pass, but the abstraction sucked because it didn't take account that our default puzzles will change with time.

So, I started exploring
