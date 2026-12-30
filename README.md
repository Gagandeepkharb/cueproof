# CueProof

Review SRT and WebVTT subtitles offline. Catch overlapping cues, impossible durations, out-of-order timestamps, blank captions and text that may be hard to read before a video goes live.

## Try it in a browser

Download **Code → Download ZIP**, extract the folder and open **index.html**. Keep cueproof.js beside it. The sample has a 250 ms overlap and a fast caption. Change the second cue to start at 00:00:03,000 and end at 00:00:05,000 to clear both warnings.

Open a UTF-8 file or paste captions. Edit the text or adjust the review limits to see results immediately. Save JSON exports the findings without the caption text. Edits stay in the page, so copy any changes before closing. No build, account or upload is required.

## Check files in a build

Use Node.js 22 or later. No dependencies.

    node cueproof.js intro.srt trailer.vtt
    node --test

The command prints one JSON object per readable file. Exit codes are 0 for clean files, 1 for findings and 2 for usage or file errors. Line numbers point to timing rows, starting at 1.

### Example: one clean file and one overlap

Save this as `clean.srt`:

    1
    00:00:01,000 --> 00:00:03,000
    Welcome to the garden.

    2
    00:00:03,500 --> 00:00:05,500
    The roses are in bloom.

Save this as `overlap.srt`. Its second cue starts 500 ms before the first one ends:

    1
    00:00:01,000 --> 00:00:03,000
    The kettle is on.

    2
    00:00:02,500 --> 00:00:04,500
    Tea is almost ready.

Check both files:

    node cueproof.js clean.srt overlap.srt

Output:

    {"file":"clean.srt","cues":2,"issues":[]}
    {"file":"overlap.srt","cues":2,"issues":[{"line":6,"code":"OVERLAP","message":"Overlaps cue on line 2 by 500 ms"}]}

The exit code is 1 because at least one file has a finding. It covers the whole batch, so look for a non-empty `issues` list to see which file needs attention. Here `clean.srt` passed and `overlap.srt` needs a fix on line 6.

### Example: checking a WebVTT file

WebVTT files start with a `WEBVTT` header followed by a blank line, use dots (`.`) before milliseconds, and may include optional cue identifiers. Save this as `demo.vtt`:

    WEBVTT

    intro
    00:00:01.000 --> 00:00:03.200
    Hello from the rooftop garden.

    next
    00:00:02.750 --> 00:00:05.000
    Here are the morning tomatoes.

Run the check:

    node cueproof.js demo.vtt

Output (exit code `1`):

    {"file":"demo.vtt","cues":2,"issues":[{"line":8,"code":"OVERLAP","message":"Overlaps cue on line 4 by 450 ms"}]}

Line 8 (`00:00:02.750 --> 00:00:05.000`) overlaps the previous cue on line 4 by `450 ms`. Change its start timestamp to `00:00:03.500` and run `node cueproof.js demo.vtt` again:

    {"file":"demo.vtt","cues":2,"issues":[]}

The exit code is now `0` because there are no findings.

## Use the JavaScript API

    const { review } = require("./cueproof.js");
    const result = review("00:01.000 --> 00:02.000\nHello", {
      width: 42, speed: 20, lines: 2
    });
    // { cues: 1, issues: [] }

These defaults are editorial preferences. Each issue has a line, code and message. Intentional overlapping speakers can trigger a warning. Counts use normalized Unicode code points, joining lines with one space and ignoring simple tags. `&amp;`, `&lt;` and `&gt;` each count as the one character they display. Other entities, emoji sequences and rendered widths can differ. This is a readability checker for blank-line-separated cues, not a complete format validator.

After the end timestamp, CueProof accepts [WebVTT cue settings](https://www.w3.org/TR/webvtt1/#webvtt-cue-settings) such as `align:start position:20%` and complete SRT coordinates such as `X1:100 X2:600 Y1:050 Y2:100`. A stray word or malformed setting produces a `TIMING` finding on that line. The cue is skipped and review continues with the next block.

## Contributing

Please include a small invented subtitle example, expected findings and a regression test. Avoid posting private transcripts. Useful first contributions include entity handling, grapheme-aware counts and test cases for right-to-left captions. Run the tests above and check the browser sample before opening a pull request.

MIT licensed. See LICENSE.
