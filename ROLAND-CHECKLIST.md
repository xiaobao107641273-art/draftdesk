# Roland checklist — Cloud9 × JetBrains Hackathon (Category 2)

Deadline: **Jan 12, 2027, 11:00 AM PT = Jan 13, 03:00 Asia/Shanghai.**
The app, texts, and tests are done (see PLAN.md). These are the steps only
you can do. Ordered by urgency — step 1 has a waiting period, do it first.

## 1. Register (do this early — trial codes take up to 5 business days)
- [ ] Register for the hackathon on Devpost: https://cloud9.devpost.com/
- [ ] Claim the free JetBrains trial codes from the registration email
      (All Products Pack + AI Ultimate trial).

## 2. GRID data (optional but strengthens the entry)
- [ ] From the hackathon page, download the official GRID esports data
      (GitHub link in "Get started").
- [ ] Import it in the app with "Import GRID scouting export" — the
      built-in converter handles real GRID exports automatically
      (docs/GRID-ADAPTER.md); if the file doesn't name the scouted team,
      add `"subjectTeam": "<team name>"` first. Until then the app runs
      on a clearly labelled fictional sample dataset.

## 3. Publish the repo
- [ ] Create a public GitHub repo and push this folder's contents
      (LICENSE is already at the root; keep `.idea/` in the repo — the
      rules encourage it as JetBrains-usage evidence).
- [ ] Optional but recommended: enable GitHub Pages on `app/` for a live
      demo link (Devpost asks for a working-project link).

## 4. WebStorm session (~30 min — this is the JetBrains-usage evidence)
- [ ] Install WebStorm (trial code from step 1), open this repo in it.
- [ ] Do a real review pass: run the app from WebStorm's server, skim the
      code, and use JetBrains Air / Junie for one or two small changes
      (e.g. rename a function, add a comment block, restyle a component).
- [ ] Commit the updated `.idea/` folder.
- [ ] Then finalize `devpost/tooling.md`: replace the [bracketed] parts
      with what you actually did, and delete the HTML comment at the top.
      (Muse can help you word it — just say what you did.)

## 5. Demo video (≤ 3 minutes, public on YouTube)
- [ ] Record following `devpost/demo-video-script.md` (shot list +
      narration + pre-planned draft clicks, ~2:30 runtime).
- [ ] Upload as public (not unlisted-only if rules require public) and
      copy the URL.

## 6. Submit on Devpost (before the deadline)
- [ ] Paste `devpost/description.md` as the project description.
- [ ] Paste `devpost/methodology.md` as the methodology write-up.
- [ ] Paste the finalized `devpost/tooling.md` as the tooling explanation.
- [ ] Add: repo URL, live demo URL, YouTube video URL.
- [ ] Upload the gallery screenshots from `devpost/gallery/`
      (01 draft desk, 02 live read + curve, 03 Fearless Game 2,
      04 scouting report, 05 quantified How to Win).
- [ ] Select **Category 2 (LoL)**.
- [ ] Bonus prize: publish `devpost/ai-workflow-story.md` (e.g. as a file
      in the repo or a post) and add its URL as the AI-Powered Workflow
      Story link.
- [ ] Submit — and tell Muse once it's in, so the result can be tracked.
