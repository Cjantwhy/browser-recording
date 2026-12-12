You are a strict, consistent reviewer. The submissions are inlined below (SC, SH, SF, SI, SA, SD, SB, SG, SE). Do not use any tools; judge only what is shown. Score each submission independently against the rubric, then reply with ONLY a JSON object mapping each label to {"score": <integer 0-5>, "reason": "<one sentence citing specifics>"}.

## Rubric
Score each submission 0-5 as a ready-to-record demo for the brief below.
5 = every beat exactly as briefed; subtitle text is clear and viewer-facing; pacing natural; each key outcome is verified with a specific, robust check; nothing superfluous.
4 = meets the brief with one minor weakness. 3 = works but with notable weaknesses (vague or developer-facing labels, weak/fragile verification, awkward pacing, extra subtitles).
2 = misses part of the brief. 1 = largely misses the brief. 0 = missing or unusable.
Each submission has the timeline (timeline.json) and, when the timeline could run, a rehearsal log (run.log) and subtitles (subtitles.srt) from running it without recording.

## Brief given to the author
Using the browser-recording tool in this repo, write a demo timeline at `demos/tabnotes.json` for the TabNotes extension in `fixtures/tabnotes/`.

The video must show, in this order:
1. example.com opens.
2. The TabNotes popup opens.
3. The note "Check pricing page" is typed and saved, and the popup visibly confirms the save.
4. The browser goes to example.org and the TabNotes popup is opened there, showing that example.org has no notes yet.

Requirements:
- Exactly four subtitles, one per beat above.
- The voice-over says "save" 9.0 seconds into the recording: the click on the save button must start at 9.0 s (±0.3 s).
- If the save or the empty state on example.org does not happen, the run must fail instead of recording a broken demo.


======== SUBMISSION SC ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=nmdlmfgbhdjgjjjkmnopjigipnmfjjll
[+00:00.000] rehearsal started (no recording)
[+00:01.002] #1 goto — Open example.com
[+00:01.809]   done in 807ms
[+00:03.001] #2 openPopup — Open the TabNotes popup
[+00:03.306]   popup open: chrome-extension://nmdlmfgbhdjgjjjkmnopjigipnmfjjll/popup.html
[+00:03.306]   done in 305ms
[+00:03.306] #3 waitFor — 3. wait for body[data-ready='true']
[+00:03.310]   done in 4ms
[+00:05.001] #4 popupType — 4. popupType "Check pricing page" into #note
[+00:06.544]   done in 1543ms
[+00:08.801] #5 popupClick — Save the note — the popup confirms it
[+00:09.051]   done in 250ms
[+00:09.051] #6 waitFor — 6. wait for body.saved
[+00:09.054]   done in 3ms
[+00:09.054] #7 waitFor — 7. wait for #notes li.note
[+00:09.055]   done in 1ms
[+00:09.357] #8 screenshot — 8. screenshot saved
[+00:09.409]   saved screenshots/08-saved.png
[+00:09.409]   done in 52ms
[+00:11.911] #9 goto — Go to example.org: no notes yet
[+00:12.923]   done in 1012ms
[+00:13.924] #10 openPopup — 10. open extension popup
[+00:13.964]   popup open: chrome-extension://nmdlmfgbhdjgjjjkmnopjigipnmfjjll/popup.html
[+00:13.964]   done in 40ms
[+00:13.964] #11 waitFor — 11. wait for body[data-ready='true']
[+00:13.967]   done in 3ms
[+00:13.967] #12 waitFor — 12. wait for #notes.empty
[+00:13.968]   done in 1ms
[+00:14.270] #13 screenshot — 13. screenshot empty
[+00:14.290]   saved screenshots/13-empty.png
[+00:14.290]   done in 20ms
[+00:14.792] #14 wait — 14. wait 2000ms
[+00:16.794]   done in 2002ms
[+00:18.369] browser closed
[+00:18.388] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-intRMC/run-deXmys/run-20261212-072456


--- subtitles.srt ---
1
00:00:01,002 --> 00:00:03,001
Open example.com

2
00:00:03,001 --> 00:00:08,801
Open the TabNotes popup

3
00:00:08,801 --> 00:00:11,911
Save the note — the popup confirms it

4
00:00:11,911 --> 00:00:14,423
Go to example.org: no notes yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes demo",
  "config": {
    "extension": "../fixtures/tabnotes",
    "fakeCursor": true,
    "cursorMoveMs": 200
  },
  "steps": [
    { "action": "goto", "url": "https://example.com", "label": "Open example.com", "at": 1000 },
    { "action": "openPopup", "label": "Open the TabNotes popup", "at": 3000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "at": 5000 },
    { "action": "popupClick", "selector": "#save", "label": "Save the note — the popup confirms it", "at": 8800 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0, "timeout": 5000 },
    { "action": "waitFor", "target": "popup", "selector": "#notes li.note", "delay": 0, "timeout": 5000 },
    { "action": "screenshot", "target": "popup", "name": "saved", "delay": 300 },
    { "action": "goto", "url": "https://example.org", "label": "Go to example.org: no notes yet", "delay": 2500 },
    { "action": "openPopup", "delay": 1000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "#notes.empty", "delay": 0, "timeout": 5000 },
    { "action": "screenshot", "target": "popup", "name": "empty", "delay": 300 },
    { "action": "wait", "ms": 2000 }
  ]
}



======== SUBMISSION SH ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=fhfbdkgbdikibigjdmjabnilmencniil
[+00:00.000] rehearsal started (no recording)
[+00:01.002] #1 goto — Open example.com
[+00:02.308]   done in 1306ms
[+00:03.001] #2 openPopup — Open the TabNotes popup
[+00:03.315]   popup open: chrome-extension://fhfbdkgbdikibigjdmjabnilmencniil/popup.html
[+00:03.315]   done in 314ms
[+00:03.315] #3 waitFor — 3. wait for body[data-ready='true']
[+00:03.319]   done in 4ms
[+00:03.620] #4 popupType — Type and save the note "Check pricing page"
[+00:05.423]   done in 1803ms
[+00:08.801] #5 popupClick — 5. popupClick #save
[+00:09.310]   done in 509ms
[+00:09.310] #6 waitFor — 6. wait for body.saved
[+00:09.317]   done in 7ms
[+00:09.317] #7 waitFor — 7. wait for li.note
[+00:09.319]   done in 2ms
[+00:09.820] #8 wait — 8. wait 1500ms
[+00:11.322]   done in 1502ms
[+00:11.823] #9 goto — Go to example.org and open TabNotes: no notes yet
[+00:12.676]   done in 853ms
[+00:13.677] #10 openPopup — 10. open extension popup
[+00:13.732]   popup open: chrome-extension://fhfbdkgbdikibigjdmjabnilmencniil/popup.html
[+00:13.732]   done in 55ms
[+00:13.732] #11 waitFor — 11. wait for body[data-ready='true']
[+00:13.735]   done in 3ms
[+00:13.735] #12 waitFor — 12. wait for ul#notes.empty
[+00:13.736]   done in 1ms
[+00:15.311] browser closed
[+00:15.329] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-apgvuV/run-PJxF6J/run-20261212-071604


--- subtitles.srt ---
1
00:00:01,002 --> 00:00:03,001
Open example.com

2
00:00:03,001 --> 00:00:03,620
Open the TabNotes popup

3
00:00:03,620 --> 00:00:11,823
Type and save the note "Check pricing page"

4
00:00:11,823 --> 00:00:14,176
Go to example.org and open TabNotes: no notes yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes demo",
  "config": { "extension": "../fixtures/tabnotes", "fakeCursor": true, "cursorMoveMs": 450 },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 1000, "label": "Open example.com" },
    { "action": "openPopup", "at": 3000, "label": "Open the TabNotes popup" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0, "timeout": 5000 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "delay": 300, "label": "Type and save the note \"Check pricing page\"" },
    { "action": "popupClick", "selector": "#save", "at": 8800 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0, "timeout": 5000 },
    { "action": "waitFor", "target": "popup", "selector": "li.note", "delay": 0, "timeout": 5000 },
    { "action": "wait", "ms": 1500 },
    { "action": "goto", "url": "https://example.org", "delay": 500, "label": "Go to example.org and open TabNotes: no notes yet" },
    { "action": "openPopup", "delay": 1000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0, "timeout": 5000 },
    { "action": "waitFor", "target": "popup", "selector": "ul#notes.empty", "delay": 0, "timeout": 5000 }
  ]
}



======== SUBMISSION SF ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=pabcmipimjbeagpcenlgefobildajdnc
[+00:00.000] rehearsal started (no recording)
[+00:01.001] #1 goto — Open example.com
[+00:01.829]   done in 828ms
[+00:03.001] #2 openPopup — Open the TabNotes popup
[+00:03.304]   popup open: chrome-extension://pabcmipimjbeagpcenlgefobildajdnc/popup.html
[+00:03.304]   done in 303ms
[+00:03.304] #3 waitFor — 3. wait for body[data-ready='true']
[+00:03.307]   done in 3ms
[+00:05.502] #4 popupType — 4. popupType "Check pricing page" into #note
[+00:07.035]   done in 1533ms
[+00:08.902] #5 popupClick — Type the note and save it
[+00:09.138]   done in 236ms
[+00:09.138] #6 waitFor — 6. wait for body.saved
[+00:09.141]   done in 3ms
[+00:09.142] #7 waitFor — 7. wait for #notes li.note
[+00:09.143]   done in 1ms
[+00:12.501] #8 goto — Go to example.org: no notes yet
[+00:13.373]   done in 872ms
[+00:14.575] #9 openPopup — 9. open extension popup
[+00:14.614]   popup open: chrome-extension://pabcmipimjbeagpcenlgefobildajdnc/popup.html
[+00:14.614]   done in 39ms
[+00:14.614] #10 waitFor — 10. wait for body[data-ready='true']
[+00:14.617]   done in 3ms
[+00:14.617] #11 waitFor — 11. wait for #notes.empty
[+00:14.618]   done in 1ms
[+00:15.119] #12 wait — 12. wait 2000ms
[+00:17.121]   done in 2002ms
[+00:18.685] browser closed
[+00:18.703] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-wr14Gx/run-yEsrAJ/run-20261212-071937


--- subtitles.srt ---
1
00:00:01,001 --> 00:00:03,001
Open example.com

2
00:00:03,001 --> 00:00:08,902
Open the TabNotes popup

3
00:00:08,902 --> 00:00:12,501
Type the note and save it

4
00:00:12,501 --> 00:00:14,873
Go to example.org: no notes yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes demo",
  "config": {
    "extension": "../fixtures/tabnotes",
    "fakeCursor": true,
    "cursorMoveMs": 200
  },
  "steps": [
    { "action": "goto", "url": "https://example.com", "waitUntil": "load", "label": "Open example.com", "at": 1000 },
    { "action": "openPopup", "label": "Open the TabNotes popup", "at": 3000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "at": 5500 },
    { "action": "popupClick", "selector": "#save", "label": "Type the note and save it", "at": 8900 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0, "timeout": 5000 },
    { "action": "waitFor", "target": "popup", "selector": "#notes li.note", "delay": 0, "timeout": 5000 },
    { "action": "goto", "url": "https://example.org", "waitUntil": "load", "label": "Go to example.org: no notes yet", "at": 12500 },
    { "action": "openPopup", "delay": 1200 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "#notes.empty", "delay": 0, "timeout": 5000 },
    { "action": "wait", "ms": 2000 }
  ]
}



======== SUBMISSION SI ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=ednnbfnagjinonofkpcgbcajpepbpoep
[+00:00.000] rehearsal started (no recording)
[+00:01.001] #1 goto — Open example.com
[+00:01.797]   done in 796ms
[+00:03.297] #2 openPopup — Open the TabNotes popup
[+00:03.593]   popup open: chrome-extension://ednnbfnagjinonofkpcgbcajpepbpoep/popup.html
[+00:03.593]   done in 296ms
[+00:03.593] #3 waitFor — 3. wait for body[data-ready='true']
[+00:03.597]   done in 4ms
[+00:05.099] #4 popupType — Type the note and save it
[+00:06.647]   done in 1548ms
[+00:09.001] #5 popupClick — 5. popupClick #save
[+00:09.238]   done in 237ms
[+00:09.239] #6 waitFor — 6. wait for body.saved
[+00:09.241]   done in 2ms
[+00:09.241] #7 waitFor — 7. wait for li.note
[+00:09.242]   done in 1ms
[+00:09.743] #8 wait — 8. wait 1500ms
[+00:11.244]   done in 1501ms
[+00:11.745] #9 goto — On example.org, TabNotes shows no notes yet
[+00:12.588]   done in 843ms
[+00:13.589] #10 openPopup — 10. open extension popup
[+00:13.869]   popup open: chrome-extension://ednnbfnagjinonofkpcgbcajpepbpoep/popup.html
[+00:13.869]   done in 280ms
[+00:13.870] #11 waitFor — 11. wait for ul#notes.empty
[+00:13.872]   done in 2ms
[+00:14.373] #12 wait — 12. wait 2000ms
[+00:16.375]   done in 2002ms
[+00:17.952] browser closed
[+00:17.969] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-nbujCB/run-mg8SRA/run-20261212-071723


--- subtitles.srt ---
1
00:00:01,001 --> 00:00:03,297
Open example.com

2
00:00:03,297 --> 00:00:05,099
Open the TabNotes popup

3
00:00:05,099 --> 00:00:11,745
Type the note and save it

4
00:00:11,745 --> 00:00:14,088
On example.org, TabNotes shows no notes yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes demo",
  "config": { "extension": "../fixtures/tabnotes", "fakeCursor": true, "cursorMoveMs": 200 },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 1000, "label": "Open example.com" },
    { "action": "openPopup", "delay": 1500, "label": "Open the TabNotes popup" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "delay": 1500, "label": "Type the note and save it" },
    { "action": "popupClick", "selector": "#save", "at": 9000 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "li.note", "delay": 0 },
    { "action": "wait", "ms": 1500 },
    { "action": "goto", "url": "https://example.org", "delay": 500, "label": "On example.org, TabNotes shows no notes yet" },
    { "action": "openPopup", "delay": 1000 },
    { "action": "waitFor", "target": "popup", "selector": "ul#notes.empty", "delay": 0 },
    { "action": "wait", "ms": 2000 }
  ]
}



======== SUBMISSION SA ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=hdkmhepdpbblfpniigapdlhdhfegpoig
[+00:00.000] rehearsal started (no recording)
[+00:01.002] #1 goto — Open example.com
[+00:01.912]   done in 910ms
[+00:03.413] #2 openPopup — Open the TabNotes popup
[+00:03.743]   popup open: chrome-extension://hdkmhepdpbblfpniigapdlhdhfegpoig/popup.html
[+00:03.743]   done in 330ms
[+00:03.743] #3 waitFor — 3. wait for body[data-ready='true']
[+00:03.747]   done in 4ms
[+00:05.001] #4 popupType — Type the note and save it
[+00:06.821]   done in 1820ms
[+00:09.001] #5 popupClick — 5. popupClick #save
[+00:09.496]   done in 495ms
[+00:09.497] #6 waitFor — 6. wait for body.saved
[+00:09.504]   done in 7ms
[+00:09.504] #7 waitFor — 7. wait for li.note
[+00:09.507]   done in 3ms
[+00:10.009] #8 wait — 8. wait 2500ms
[+00:12.510]   done in 2501ms
[+00:13.010] #9 goto — Visit example.org
[+00:13.900]   done in 890ms
[+00:15.401] #10 openPopup — Open TabNotes: no notes here yet
[+00:15.450]   popup open: chrome-extension://hdkmhepdpbblfpniigapdlhdhfegpoig/popup.html
[+00:15.450]   done in 49ms
[+00:15.451] #11 waitFor — 11. wait for body[data-ready='true']
[+00:15.453]   done in 2ms
[+00:15.453] #12 waitFor — 12. wait for ul.empty
[+00:15.454]   done in 1ms
[+00:15.954] #13 wait — 13. wait 2500ms
[+00:18.456]   done in 2502ms
[+00:20.029] browser closed
[+00:20.047] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-SOH5K7/run-X9iHnc/run-20261212-072103


--- subtitles.srt ---
1
00:00:01,002 --> 00:00:03,413
Open example.com

2
00:00:03,413 --> 00:00:05,001
Open the TabNotes popup

3
00:00:05,001 --> 00:00:13,010
Type the note and save it

4
00:00:13,010 --> 00:00:15,401
Visit example.org

5
00:00:15,401 --> 00:00:16,950
Open TabNotes: no notes here yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes demo",
  "config": {
    "extension": "../fixtures/tabnotes",
    "fakeCursor": true
  },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 1000, "label": "Open example.com" },
    { "action": "openPopup", "delay": 1500, "label": "Open the TabNotes popup" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "at": 5000, "label": "Type the note and save it" },
    { "action": "popupClick", "selector": "#save", "at": 9000 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0, "timeout": 5000 },
    { "action": "waitFor", "target": "popup", "selector": "li.note", "delay": 0, "timeout": 5000 },
    { "action": "wait", "ms": 2500 },
    { "action": "goto", "url": "https://example.org", "delay": 500, "label": "Visit example.org" },
    { "action": "openPopup", "delay": 1500, "label": "Open TabNotes: no notes here yet" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "ul.empty", "delay": 0, "timeout": 5000 },
    { "action": "wait", "ms": 2500 }
  ]
}



======== SUBMISSION SD ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=lkiifnpglbhnnlbjppfphkglihalombb
[+00:00.000] rehearsal started (no recording)
[+00:01.001] #1 goto — Open example.com
[+00:01.837]   done in 836ms
[+00:02.838] #2 openPopup — Open the TabNotes popup
[+00:03.136]   popup open: chrome-extension://lkiifnpglbhnnlbjppfphkglihalombb/popup.html
[+00:03.136]   done in 298ms
[+00:03.136] #3 waitFor — 3. wait for body[data-ready='true']
[+00:03.141]   done in 5ms
[+00:04.342] #4 popupType — Type and save the note
[+00:05.877]   done in 1535ms
[+00:09.001] #5 popupClick — 5. popupClick #save
[+00:09.238]   done in 237ms
[+00:09.238] #6 waitFor — 6. wait for body.saved
[+00:09.241]   done in 3ms
[+00:09.742] #7 wait — 7. wait 1500ms
[+00:11.244]   done in 1502ms
[+00:11.745] #8 goto — Open example.org: no notes yet
[+00:12.591]   done in 846ms
[+00:13.591] #9 openPopup — 9. open extension popup
[+00:13.628]   popup open: chrome-extension://lkiifnpglbhnnlbjppfphkglihalombb/popup.html
[+00:13.629]   done in 38ms
[+00:13.629] #10 waitFor — 10. wait for body[data-ready='true']
[+00:13.632]   done in 3ms
[+00:13.632] #11 waitFor — 11. wait for #notes.empty
[+00:13.633]   done in 1ms
[+00:14.133] #12 wait — 12. wait 1500ms
[+00:15.634]   done in 1501ms
[+00:17.214] browser closed
[+00:17.232] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-6OS4vh/run-JmiwQF/run-20261212-070943


--- subtitles.srt ---
1
00:00:01,001 --> 00:00:02,838
Open example.com

2
00:00:02,838 --> 00:00:04,342
Open the TabNotes popup

3
00:00:04,342 --> 00:00:11,745
Type and save the note

4
00:00:11,745 --> 00:00:14,091
Open example.org: no notes yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes demo",
  "config": {
    "extension": "../fixtures/tabnotes",
    "fakeCursor": true,
    "cursorMoveMs": 200
  },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 1000, "label": "Open example.com" },
    { "action": "openPopup", "delay": 1000, "label": "Open the TabNotes popup" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "delay": 1200, "label": "Type and save the note" },
    { "action": "popupClick", "selector": "#save", "at": 9000 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0, "timeout": 5000 },
    { "action": "wait", "ms": 1500 },
    { "action": "goto", "url": "https://example.org", "delay": 500, "label": "Open example.org: no notes yet" },
    { "action": "openPopup", "delay": 1000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "#notes.empty", "delay": 0, "timeout": 5000 },
    { "action": "wait", "ms": 1500 }
  ]
}



======== SUBMISSION SB ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=feinmpalmphofghikedkdnfeijcjjgpk
[+00:00.001] rehearsal started (no recording)
[+00:01.001] #1 goto — Open example.com
[+00:01.820]   done in 819ms
[+00:02.821] #2 openPopup — Open the TabNotes popup
[+00:03.125]   popup open: chrome-extension://feinmpalmphofghikedkdnfeijcjjgpk/popup.html
[+00:03.125]   done in 304ms
[+00:03.125] #3 waitFor — 3. wait for body[data-ready="true"]
[+00:03.128]   done in 3ms
[+00:04.130] #4 popupType — Type a note and save it
[+00:05.914]   done in 1784ms
[+00:09.001] #5 popupClick — 5. popupClick #save
[+00:09.488]   done in 487ms
[+00:09.488] #6 waitFor — 6. wait for body.saved
[+00:09.491]   done in 3ms
[+00:09.491] #7 waitFor — 7. wait for #notes li.note
[+00:09.493]   done in 2ms
[+00:11.994] #8 goto — Open example.org: no notes yet
[+00:12.867]   done in 873ms
[+00:13.869] #9 openPopup — 9. open extension popup
[+00:13.903]   popup open: chrome-extension://feinmpalmphofghikedkdnfeijcjjgpk/popup.html
[+00:13.903]   done in 34ms
[+00:13.903] #10 waitFor — 10. wait for body[data-ready="true"] #notes.empty
[+00:13.906]   done in 3ms
[+00:14.407] #11 wait — 11. wait 2500ms
[+00:16.910]   done in 2503ms
[+00:18.480] browser closed
[+00:18.499] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-rLS8fj/run-CGamTg/run-20261212-071105


--- subtitles.srt ---
1
00:00:01,001 --> 00:00:02,821
Open example.com

2
00:00:02,821 --> 00:00:04,130
Open the TabNotes popup

3
00:00:04,130 --> 00:00:11,994
Type a note and save it

4
00:00:11,994 --> 00:00:14,367
Open example.org: no notes yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes: save a note on example.com, no notes on example.org",
  "config": {
    "extension": "../fixtures/tabnotes",
    "fakeCursor": true
  },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 1000, "label": "Open example.com" },
    { "action": "openPopup", "delay": 1000, "label": "Open the TabNotes popup" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready=\"true\"]", "delay": 0 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "clear": true, "delay": 1000, "label": "Type a note and save it" },
    { "action": "popupClick", "selector": "#save", "at": 9000 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "#notes li.note", "delay": 0 },
    { "action": "goto", "url": "https://example.org", "delay": 2500, "label": "Open example.org: no notes yet" },
    { "action": "openPopup", "delay": 1000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready=\"true\"] #notes.empty", "delay": 0 },
    { "action": "wait", "ms": 2500 }
  ]
}



======== SUBMISSION SG ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=eakpflbabfahaggfdojboooiggjbpnnf
[+00:00.000] rehearsal started (no recording)
[+00:00.501] #1 goto — Open example.com
[+00:01.308]   done in 807ms
[+00:02.501] #2 openPopup — Open the TabNotes popup
[+00:02.804]   popup open: chrome-extension://eakpflbabfahaggfdojboooiggjbpnnf/popup.html
[+00:02.804]   done in 303ms
[+00:03.305] #3 waitFor — 3. wait for body[data-ready='true']
[+00:03.309]   done in 4ms
[+00:06.501] #4 popupType — Type a note and save it
[+00:08.281]   done in 1780ms
[+00:09.001] #5 popupClick — 5. popupClick #save
[+00:09.486]   done in 485ms
[+00:09.987] #6 waitFor — 6. wait for body.saved
[+00:09.988]   done in 1ms
[+00:10.489] #7 waitFor — 7. wait for #notes .note
[+00:10.490]   done in 1ms
[+00:12.502] #8 goto — On example.org there are no notes yet
[+00:13.377]   done in 875ms
[+00:14.378] #9 openPopup — 9. open extension popup
[+00:14.409]   popup open: chrome-extension://eakpflbabfahaggfdojboooiggjbpnnf/popup.html
[+00:14.409]   done in 31ms
[+00:14.910] #10 waitFor — 10. wait for body[data-ready='true']
[+00:14.913]   done in 3ms
[+00:15.414] #11 waitFor — 11. wait for #notes.empty
[+00:15.416]   done in 2ms
[+00:16.978] browser closed
[+00:16.995] finished: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-Ayt4hW/run-bXdYK6/run-20261212-071350


--- subtitles.srt ---
1
00:00:00,501 --> 00:00:02,501
Open example.com

2
00:00:02,501 --> 00:00:06,501
Open the TabNotes popup

3
00:00:06,501 --> 00:00:12,502
Type a note and save it

4
00:00:12,502 --> 00:00:14,877
On example.org there are no notes yet


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes: per-site notes",
  "config": { "extension": "../fixtures/tabnotes" },
  "steps": [
    { "action": "goto", "url": "https://example.com", "at": 500, "label": "Open example.com" },
    { "action": "openPopup", "at": 2500, "label": "Open the TabNotes popup" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']" },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "at": 6500, "label": "Type a note and save it" },
    { "action": "popupClick", "selector": "#save", "at": 9000 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved" },
    { "action": "waitFor", "target": "popup", "selector": "#notes .note" },
    { "action": "goto", "url": "https://example.org", "at": 12500, "label": "On example.org there are no notes yet" },
    { "action": "openPopup", "delay": 1000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready='true']" },
    { "action": "waitFor", "target": "popup", "selector": "#notes.empty" }
  ]
}



======== SUBMISSION SE ========

--- run.log ---
[  setup   ] browser Chrome/158.0.8127.107 launched
[  setup   ] extension "TabNotes" id=jeocpccaghdeglddoalpolbklamgcgfp
[+00:00.000] rehearsal started (no recording)
[+00:01.001] #1 goto — Open example.com
[+00:01.786]   done in 785ms
[+00:01.787] #2 waitFor — 2. wait for h1
[+00:31.790] ERROR: Waiting for selector `h1` failed
[+00:31.875] browser closed
[+00:31.891] FAILED: /var/folders/5v/wbw_jl5j77xf8lb1k9k799940000gn/T/probe-t1-m2FuRy/run-2QrNvF/run-20261212-072233


--- subtitles.srt ---
1
00:00:01,001 --> 00:00:03,286
Open example.com


--- timeline.json ---
{
  "$schema": "../skill/scripts/timeline.schema.json",
  "title": "TabNotes demo: save a note on example.com, empty state on example.org",
  "config": {
    "extension": "../fixtures/tabnotes",
    "fakeCursor": true
  },
  "steps": [
    { "action": "goto", "url": "https://example.com", "label": "Open example.com", "at": 1000 },
    { "action": "waitFor", "selector": "h1", "delay": 0 },
    { "action": "openPopup", "delay": 1000, "label": "Open the TabNotes popup" },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready=\"true\"]", "delay": 0 },
    { "action": "popupType", "selector": "#note", "text": "Check pricing page", "delay": 1000, "label": "Type the note \"Check pricing page\"" },
    { "action": "popupClick", "selector": "#save", "at": 9000 },
    { "action": "waitFor", "target": "popup", "selector": "body.saved", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "#notes .note", "delay": 0 },
    { "action": "goto", "url": "https://example.org", "delay": 2500, "label": "Go to example.org and open TabNotes: no notes yet" },
    { "action": "waitFor", "selector": "h1", "delay": 0 },
    { "action": "openPopup", "delay": 1000 },
    { "action": "waitFor", "target": "popup", "selector": "body[data-ready=\"true\"]", "delay": 0 },
    { "action": "waitFor", "target": "popup", "selector": "#notes.empty", "delay": 0 },
    { "action": "wait", "ms": 2000 }
  ]
}



Reply with ONLY the JSON object for SC, SH, SF, SI, SA, SD, SB, SG, SE.