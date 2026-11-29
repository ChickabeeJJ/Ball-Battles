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
  "beats": [                                                // one line of narration each: 22-30 beats, 150-175 words (~65-75 s)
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
- `action`: `idle` `walk` `run` `cheer` `dance` `jump` `wave` `sad` `shocked` `point` `spin` `shrug` `sleep` `eat` `hold` `think` `clap` `pushup`
- `prop` — held: sandwich sock pizza phone trophy balloon cake icecream book money burger cookie gift box basketball umbrella rock
  coffee carrot fish banana flower key ticket hotdog guitar laptop donut apple medal shovel bread egg pencil potato leaf spoon ·
  dumbbell gamepad microphone skateboard drumstick energydrink popcorn sword ·
  worn: crown partyhat tophat headphones sunglasses · animal beside: dog cat pigeon duck
- `others` (true/false): show the crowd in the background of `me` / `alone` / `street`; `othersAction`, `othersProp`, `otherMood`
- `time`: `day` `sunset` `night` (carries over to later beats) · `weather`: `rain` `snow` or `null`
- `hold`: extra seconds of silence after the line (use on the punchline)
- `fx`: `bang` (white flash, explosion sound, the animal beside me bursts into feathers) · `petGone`: true (animal no longer shown)
- `place` (story-level default, or per beat; carries over): `street` (default) `park` `beach` `party` (string lights, DJ booth, confetti) `shop` (striped awning; `sign`: the shop's name, e.g. "BAKERY", no logos) `school` `city` (skyscrapers, cars, billboards) `forest` `snow` (snowmen, snowfall) and indoors `bedroom` (bed, desk, laptop; `sign` = poster text) `gym` (`sign` = wall slogan) `supermarket` (shelves, checkout; `sign`). Indoors, use me/closeup/them/both/crowd shots (not town/street). Pick places that fit the story and change place when the story moves.
- `gender`: `f` or `m` for the other person in `them`/`both` (f = long hair and lashes). Always match real characters' genders.
- `set`: `fountain` (with shot `alone`: me facing the town fountain) · `outfit`: `kfc` (red-and-white striped shirt on `them`/`both`)

Writing rules: deadpan, absurd, built on a current meme/brainrot trend when one fits (e.g. Gary the pigeon riffs on
the "one little pigeon... the rest got shot by KFC" song). Dark cartoon jokes are OK (Gary's KFC ending); nothing
sexual, no slurs or insults, no real private people, nothing gory. Brand names only as the punchline of a meme. Each video is a full story of about one minute with a real ending:
1. Setup (4-5 beats): "In this town," / everyone has X (2-3 examples) / "Except me." / my weird version.
2. How it goes for me (5-7 beats), getting sillier.
3. I try to change it, or find out why (6-8 beats).
4. A twist that reframes everything (3-5 beats), often warm or surprising.
5. A conclusive ending plus one last deadpan line (2-3 beats; `hold` on the last).
Write numbers as words. One short sentence or phrase per beat. Vary the shots; use `closeup` for reactions.

## Voice (narrator only, no music)
Piper `en_US-john-medium`: measured median F0 ~113 Hz (p10-p90 101-130 Hz), lifted 7% with formant-preserving
pitch shift to ~119 Hz, ~155 words per minute, calm, deadpan, dry (no reverb), gentle compression, mono 48 kHz.
