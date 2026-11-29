# "In this town" story format

One JSON file per video in the `stories` branch, named `NNN-slug.json` (posted in name order).
`posted.json` in the same branch lists what has gone out. The daily workflow (`.github/workflows/story.yml`)
posts the next unposted story to TikTok.

```json
{
  "id": "012-slug",
  "caption": "in this town everyone ... except me 🧦",        // TikTok caption (hashtags are added)
  "hashtags": ["inthistown", "storytime", "animation", "funny", "relatable", "fyp"],
  "time": "day",                                           // day | sunset | night (start)
  "beats": [                                                // one line of narration each, 5-9 beats, ~12-20 s total
    { "say": "In this town,", "shot": "town" },
    { "say": "everyone gets a free sandwich.", "shot": "crowd", "action": "cheer", "prop": "sandwich" },
    { "say": "Except me.", "shot": "me", "mood": "blank" },
    { "say": "There was a sock in it.", "shot": "closeup", "mood": "shocked", "action": "shocked", "prop": "sock", "hold": 0.6 }
  ]
}
```

Per beat (all optional except `say`):
- `shot`: `town` (wide street, people walking) · `crowd` (everyone else, facing camera) · `me` · `closeup` (my face) ·
  `alone` (me small on an empty street) · `them` (one other person; `who`: 0-11 picks who) · `both` (me + `who`) · `street` (me walking away)
- `mood` (faces): `neutral` `blank` `happy` `sad` `cry` `shocked` `smug` `angry`
- `action`: `idle` `walk` `run` `cheer` `dance` `jump` `wave` `sad` `shocked` `point` `spin` `shrug` `sleep` `eat` `hold` `think` `clap`
- `prop` — held: sandwich sock pizza phone trophy balloon cake icecream book money burger cookie gift box basketball umbrella rock
  coffee carrot fish banana flower key ticket hotdog guitar laptop donut apple medal shovel bread egg pencil potato leaf spoon ·
  worn: crown partyhat tophat headphones · animal beside: dog cat pigeon duck
- `others` (true/false): show the crowd in the background of `me` / `alone` / `street`; `othersAction`, `othersProp`, `otherMood`
- `time`: `day` `sunset` `night` (carries over to later beats) · `weather`: `rain` `snow` or `null`
- `hold`: extra seconds of silence after the line (use on the punchline)

Writing rules: deadpan, absurd, clean (no sexual, violent, drug or mean content; nothing about real people
or brands). Structure: "In this town," / everyone has X / "Except me." / my weird version / 1-3 escalating
lines / punchline. Write numbers as words. Keep lines short so the read stays snappy.
