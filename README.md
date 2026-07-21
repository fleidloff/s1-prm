# S-1 Patch Explorer

A tiny, dependency-free web app for **reading Roland AIRA Compact S-1 `.PRM`
patches and re-entering them on the hardware by hand**. It's a learning /
visualising tool — it does not transfer anything to the synth.

Pick a **Bank** (1–4) and **Pattern** (01–16) and every sound-shaping parameter
is shown as a labelled dial with:

- a **knob position** (% of the parameter's range),
- the **raw stored value** (the S-1 stores continuous knobs as `0–255`),
- a **decoded, hardware-matching label** for enums/switches (waveforms, octave
  ranges, on/off, effect types, cut frequencies in Hz, chord shifts in semitones…).

The sequencer note data and per-step motion automation in the files are
**ignored on purpose** — this is about the *sound*, not the pattern.

## Features

- Grouped cards: Oscillator, Filter, Amp/Envelope, LFO, Voice & Chord,
  Portamento/Noise, Effects, OSC Draw & Chop, Global/Pattern, and an optional
  Motion/D-Motion card.
- **Drawn-waveform plot** for OSC Draw and a 16-step strip for OSC Chop.
- **"Only non-default"** filter to see just what a patch changes from the norm.
- **⌨ ← / →** (or the ‹ › buttons) to page through all 64 patches.
- Hover any parameter name for a plain-English explanation.
- A **`?`** badge marks decodings that aren't confirmed in official docs — trust
  the raw value there and treat the label as a strong guess.

## How the values were interpreted

Enum orderings and ranges were compiled from the Roland S-1 Owner's Manual
v1.02, the S-1 MIDI implementation chart, and the SH-01A manual (same synth
engine). A few enums (VCO range/foot labels, PWM source order, sub-osc types,
LFO waveform order, voice mode base index, reverb type, noise colour, OSC
Draw/Chop encoding) could not be verified byte-for-byte against official
documentation and are flagged `uncertain` in [`js/params.js`](js/params.js).
If you confirm any of them on real hardware, edit that file to remove the flag.

## Project layout

```
index.html          the app shell
css/style.css        styling
js/patches.js        AUTO-GENERATED patch data (from the .PRM files)
js/params.js         the interpretation dictionary (edit this to fix labels)
js/app.js            rendering logic
build/generate.py    regenerates js/patches.js from PRM/*.PRM
PRM/                 the original .PRM files
```

## Regenerating the data

If you add/replace `.PRM` files in `PRM/`, rebuild the bundle:

```bash
python3 build/generate.py
```

This re-parses every `PRM/S1_PTNx-yy.PRM` into `js/patches.js`. No other build
step is needed.

## Running locally

It's pure static files, but the browser must fetch the `.js` files, so use a
local server (opening `index.html` directly via `file://` also works in most
browsers):

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploying to GitHub Pages

1. Create a repo and push this folder to it (the app lives at the repo root).
2. On GitHub: **Settings → Pages → Build and deployment**.
3. Set **Source = Deploy from a branch**, **Branch = `main`**, **Folder = `/ (root)`**, Save.
4. Wait a minute; your app is live at
   `https://<your-username>.github.io/<repo-name>/`.

The included empty `.nojekyll` file tells GitHub Pages to serve the files as-is.
