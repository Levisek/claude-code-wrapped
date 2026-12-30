# Claude Code Wrapped

**Your year with Claude Code, as a 75-second 3D video.** Every day is a cube. The cubes build your streak, your peak hours, your token count and a city out of your contributions, then come back at the end as that same city.

One command, rendered on your own computer, ready for Reels, Shorts, TikTok or Reddit (1080 × 1920, with sound).

<p align="center"><img src="docs/demo.gif" width="300" alt="Sped-up preview: cubes fall, form a city, a spiral staircase, a question mark, a bar chart, big digits and a night city"></p>

<p align="center"><sub>Sample data, sped up and silent. The real video is smoother and has a soundtrack.</sub></p>

## Quick start

You need [Node 22+](https://nodejs.org), [ffmpeg](https://ffmpeg.org/download.html) and Chrome, Chromium or Edge.

```bash
git clone https://github.com/Levisek/claude-code-wrapped
cd claude-code-wrapped
node wrapped.mjs
```

There is nothing to `npm install`. Your files appear in `out/`:

| File | What it is |
|---|---|
| `claude-code-wrapped-en.mp4` | the video |
| `claude-code-wrapped-en-card.png` | the closing summary card as an image |

Want to look first? This uses made-up data and opens nothing of yours:

```bash
node wrapped.mjs --demo --preview   # play it in the browser, no sound
node wrapped.mjs --demo             # render the sample video
```

Without cloning: `npx github:Levisek/claude-code-wrapped`. Files then go to `./claude-code-wrapped/`.

<details><summary>Installing ffmpeg and the GitHub CLI</summary>

| | ffmpeg | GitHub CLI (optional) |
|---|---|---|
| macOS | `brew install ffmpeg` | `brew install gh` |
| Windows | `winget install ffmpeg` | `winget install GitHub.cli` |
| Debian/Ubuntu | `sudo apt install ffmpeg` | [instructions](https://github.com/cli/cli#installation) |

Then run `gh auth login` once.
</details>

## What's in the video

![Twelve frames from the video](docs/scenes.png)

1. **Your first prompts**, with the time you sent them
2. **Days** since then, one cube each
3. **GitHub contributions** as a city, your record day lit up
4. **Longest streak** as a spiral staircase, one step per day
5. **When you prompt**, hour by hour
6. **Tokens**, after an early prompt comes back and shatters
7. **Repos** and languages
8. **Your archetype**: Midnight Shipper, Sunrise Builder, Daylight Engineer or Golden Hour Hacker
9. **A summary card** to share

No GitHub account or `gh`? It still works: the city is built from prompts per day, and repos become the projects you used Claude Code in.

## Make it yours

The first run creates `wrapped.config.json`. Edit it and run the command again; your changes are never overwritten.

```json
{
  "quotes": [
    { "at": "2026-02-02T21:14:00", "text": "hi, can you fix one small bug?" },
    { "at": "2026-02-02T21:19:00", "text": "ok now rewrite everything" },
    { "at": "2026-02-02T23:02:00", "text": "why is it 11 pm" }
  ],
  "callback": "ok now rewrite everything",
  "projects": ["custom IDE", "family tree", "home server"],
  "archetype": "Midnight\nShipper",
  "outro": "And I only started\nin February."
}
```

| Field | Meaning | When `null` |
|---|---|---|
| `quotes` | up to three prompts for the opening; about 40 characters fit | – |
| `callback` | the line that returns before the token count | your second quote |
| `projects` | up to four things you built | your top languages |
| `archetype` | your title | picked by your peak hour |
| `outro` | the last line on the card | when you started |

`\n` breaks a line. Any text can also be `{ "en": "…", "cs": "…" }`.

### Options

| Option | |
|---|---|
| `--preview` | play in the browser instead of rendering |
| `--fast` | skip motion blur; much quicker |
| `--lang en,cs` | English, Czech, or both |
| `--year 2025` | another year (in January the default is last year) |
| `--until 2026-12-24` | last day to include |
| `--no-github` | leave GitHub out |
| `--claude-dir <dir>` | a Claude Code folder in an unusual place; repeatable |
| `--no-collect` | use only the data already in `data/machines/` |
| `--stills 12,62` | save single frames at these seconds |
| `--demo` | sample data |

`CHROME_PATH` sets the browser if it isn't found.

## More than one computer

Copy `scripts/collect.mjs` to the other computer (it needs only Node) and run it there:

```bash
node collect.mjs laptop.json
```

Put `laptop.json` into `data/machines/` here and run `node wrapped.mjs`. Anything present on both machines is counted once.

## Privacy

- **Everything runs locally.** The only network request is to GitHub, through your own `gh` login, for your contribution calendar, repo count and main languages. There is no telemetry.
- **Your transcripts are only read, never changed.** The tool keeps timestamps, token counts, model and tool names and hashed ids, not your conversations.
- **One exception: your first three prompts of the year** are kept, shortened, for the opening. E-mail addresses, links, file paths and long keys are masked, but **that is not a guarantee. Read them before you post.** They are printed on every run.
- **Repo names are never fetched or shown.** Private repos are included in the totals, and so are private contributions.
- `data/`, `out/` and `wrapped.config.json` are git-ignored.

## How the numbers are counted

- **Prompts** come from `history.jsonl` (terminal) and from transcripts (desktop app, IDEs). Subagents, system notices and headless `claude -p` runs are left out.
- **Tokens** are input + output + cache writes + cache reads. Cache reads usually make up most of it, so the video states their share.
- **Older tokens may be missing.** Claude Code deletes transcripts after 30 days by default, and the token counts go with them. The video shows the date they start from. To keep more for next year, raise `cleanupPeriodDays` in `~/.claude/settings.json`.
- **Hours and days** use your computer's time zone.

## Render time

The sample video took about 2.5 minutes on an Apple Silicon MacBook Air. Without a GPU, expect it to be considerably slower and start with `--fast`.

## Music

The soundtrack is synthesised by `scripts/sound.mjs`, so there are no samples to license. The cuts sit on the bars of a 135 BPM beat; if you swap in a song in Instagram or TikTok, pick one at that tempo and line up the first beat.

## How it works

```
wrapped.mjs           runs the steps below
scripts/collect.mjs   Claude Code files  → data/machines/<computer>.json
scripts/build.mjs     machines + GitHub + config → data/video.json
scripts/sound.mjs     soundtrack → out/
scripts/render.mjs    headless Chrome frames → ffmpeg → out/*.mp4
video/index.html      the whole animation (three.js), a pure function seek(t)
```

Because every frame depends only on `t`, frames render in parallel. Each one averages ten moments for the motion blur. To change scenes, colours or camera moves, edit `video/index.html` with `--preview` open and reload. Run the tests with `npm test`.

Tested on macOS. The code has paths for Windows and Linux, but they are untested so far; [reports are welcome](https://github.com/Levisek/claude-code-wrapped/issues).

## Credits and license

Code: [MIT](LICENSE). Bundled: [three.js](https://threejs.org) (MIT) and the [Anybody](https://github.com/Etcetera-Type-Co/Anybody) typeface (SIL OFL 1.1).

A fan project, not affiliated with or endorsed by Anthropic, GitHub or Spotify.
