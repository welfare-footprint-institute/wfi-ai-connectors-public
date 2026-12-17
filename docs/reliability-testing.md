# Side-by-side testing before a reliability release

The release owner must **hold production** until a reviewer has checked a comparison of the live version and the proposed change. This applies to every WFI workflow, including changes to copied prompts, reference loading, the connector, packaging, saving and reopening. It covers manual releases and merges that trigger deployment. Staging is for gathering evidence.

## Before testing

- State the user-visible failure and the outcome that would justify the change. Identify the deployed and candidate builds, prompts and package versions. List the affected tools and routes. Test each affected route and keep the results separate.
- Choose the cases and number of pairs before looking at results. Include the reported failure and a normal case. For intermittent failures repeat pairs in both orders. Use fresh conversations, fictional data and the same account type, product mode, displayed model setting, inputs and approval procedure within each pair. Change only what is under test.
- For reference-dependent work, record the Canon revision and coverage. If a revision or other condition changes within a pair, report the difference and repeat the pair under matched conditions. Preserve the interrupted results.

## Run and record

Run the actual user journey. For a service-only issue, compare equivalent requests or fault scenarios across builds and confirm the affected user journey in the product. For a reopening fix, give both versions the same untouched assessment ZIP. For a change to authoring or saving, start each version separately, complete its stages, download the save and reopen it in a fresh chat. Verify the recovered report, record and stages against **that run’s own saved files**. Confirm that existing saves still open with their original checker. Check that denials, incorrect versions and verification failures stop safely when applicable.

Count a first-attempt pass only when the expected result is verified without technical help. Normal scope confirmations and a requested one-time approval are allowed. A repeated approval, “continue”, corrective hint, manual setup upload or fresh-chat retry cannot turn a failed first attempt into a pass. Record recovery separately. Record interruptions, including usage limits, without dropping them or counting them as passes. Product tests and automated checks answer different questions.

Copy this table into the change record. Use one row per pair. Keep raw chats, private inputs and account information out of public reports.

| Case and route | Order | Live first attempt | Candidate first attempt | Help, retries and final outcome | Verification evidence |
|---|---|---|---|---|---|
| | | | | | |

## Release decision

- Report first-attempt passes over planned attempts, assisted recoveries, failures and interruptions for each version. Explain any missing or unmatched runs. Keep exploratory runs separate.
- **Hold** for missing evidence, fewer first-attempt passes, any new failure mode, incomplete required reading, weakened verification or lost or changed saved content in the candidate. Investigate and rerun before release. A better aggregate cannot conceal a regression on one route.
- For a reliability improvement, show the targeted failure improved. A tie or a small clean sample alone cannot establish that. A recovery-only change needs a demonstrated recovery benefit without a regression. Describe the remaining limit explicitly.
- Record the reviewer, evidence, decision and previous known-good build in the PR before deployment. Repeat affected checks if the candidate changes. Verify the promoted version in the product and roll back if it regresses. Preserve ordinary CI, scientific review and publication requirements.

This is a release-owner and reviewer check. Automated tests alone cannot establish what happened in a real chat.
