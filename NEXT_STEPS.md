# Morning handover

**First five minutes.** Open the folder with package.json. Check MORNING.md or NIGHT_LOG.md if an overnight agent ran. Read the actual test summaries. Use Node 24. Run npm ci once, npm run verify and npm start. If your agent already verified this exact build, npm start is enough. Open http://127.0.0.1:3000/ and follow README.md. The first API call creates arrival.sqlite. A clean run never requires maps or AI keys.

**Presentation.** Use evidence/start.png, confirmed.png, breach.png, recovered.png and driver.png for a backup. The breach screenshot is the strongest single slide. Say “B agreed through 17:16. The flood changes our latest arrival to 17:21. Dispatch asks again while the vehicle continues. C is only confirmed after a second desk says yes.” Show a control where A wins and another where B extends. Explain the difference between local protection against double allocation and an external admission.

**Evidence.** Lead with the measured replay and race tests. P3 could not resolve 21 of 100 standard synthetic cases. The next research question is how often a desk can extend a short horizon when no first option covers arrival. Preserve the original benchmark. Compare a separately named manual-call policy with identical assumptions for all baselines. Do not use the report as clinical evidence.

**Remaining work estimate for one builder.** Allow 1–2 hours to rehearse on the intended machine, check browser permissions and adjust display. Budget another 3–5 hours for optional mobile, queue inspector and automation polish. A robust human conflict resolution workflow with server receipts needs separate design and testing, roughly another day. Allow 2–4 hours for the official-template slides after obtaining the template. These are planning estimates. Production identity, real GPS, partner hospital feeds, clinical validation and operational deployment are outside the demo estimate.

**Resume prompt for either CLI**

> Read AGENTS.md and execute RUNBOOK.md from the first unfinished checkpoint. Work locally, delegate by file, verify and write MORNING.md. Do not publish.

For Antigravity headless mode in a compatible terminal use the command below. Check local help and sign-in before leaving. Headless permissions may skip tools. Review stderr and the actual logs. If interrupted by a limit, rerun the same command when access is available.

```sh
agy -p "Read AGENTS.md and execute RUNBOOK.md from the first unfinished checkpoint. Work locally, delegate by file, verify and write MORNING.md. Do not publish."
```

[Headless CLI documentation](https://antigravity.google/docs/cli/headless/) · [CLI reference](https://antigravity.google/docs/cli/reference/). No automatic account behavior is assumed or configured.
