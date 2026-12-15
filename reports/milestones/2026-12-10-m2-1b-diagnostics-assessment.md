# M2.1b — failure diagnostics ও synthetic classification যাচাই

**তারিখ:** 2026-12-10; স্থানীয় সময় offset +06:00। **অবস্থা: আংশিক।** Actual derivative-এর synthetic regression 15/15 PASS; full source attestation ও runnable integration বাকি। Browser acceptance 0/84 normal, 0/9 failure; lifecycle NOT RUN। ঐতিহাসিক v20 throw statement UNKNOWN।

## লক্ষ্য ও পদ্ধতি

অনুমোদিত লক্ষ্য হলো Chrome বা নতুন one-shot ছাড়া failure path-এ classification diagnostics রাখা, raw flag values বাদ দেওয়া এবং synthetic member set দিয়ে actual `Classify` যাচাই। মূল source, derivative, regression assertions, JSON ফল, retained console output, source attestation এবং Git state মিলিয়ে দেখা হয়েছে। কোনো runtime host, Chrome বা নতুন one-shot শুরু হয়নি। Retained evidence পুনর্লিখিত হয়নি।

[প্রকল্পের কাজের নিয়ম](<../../AGENTS.md#text=## Definition of done>), [M2.1b acceptance](<../../docs/M2_IMPLEMENTATION_PLAN.md#text=### M2.1b - Real browser/MV3 feasibility, before adoption>) এবং [diagnostic privacy সীমা](<../../docs/SECURITY.md#text=Redact content and identifiers from errors by default.>) প্রযোজ্য। Product API, schema, dependencies, compiler flags বা cryptography বদল এই কাজের অংশ নয়।

## Diagnostics ও পরীক্ষার ফল

[মূল Classify](<evidence/2026-12-08-m2-1b-next-attempt/Classify.integrated-v20.ps1>) ও [বর্তমান derivative](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Classify.v2.pending.txt>)-এর diff-এ diagnostic collections-এর explicit initialization, bounded Add এবং `flagArguments` থেকে `flagCount` পরিবর্তন দেখা যায়। পুরোনো lazy initialization StrictMode-এ অনির্ধারিত collection পড়তে পারত; বর্তমান initialization সেই নির্দিষ্ট সমস্যা এড়ায়।

[Browser derivative](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Browser.v2.pending.txt>)-এ catch-এর শুরুতে `$primaryError=$_` এবং `Copy-ClassificationDiagnostics` আছে। Finally-এর প্রথম statement-ও একই copy। Listener readiness-এর আগে Classify throw করলেও সংগৃহীত diagnostic record result-এ আসে। Copy helper প্রতিটি array-তে প্রথম 128 record নেয়; collection-এও 128-এর বেশি record যোগ হয় না। Copy ব্যর্থ হলে fixed `classification-diagnostic-copy-failed` যোগ করার চেষ্টা হয়, secondary failure count 16-এর কম থাকলে; exception text সেখানে রাখা হয় না। এই 16 সীমা অন্য cleanup code-এর সব secondary failure-এর সর্বমোট সীমা নয়।

Raw flag names/values, positional arguments বা command line result-এ কপি হয় না। Unknown-member record-এ `argumentCount`, `flagCount` ও `commandLineChars` থাকে। Synthetic canary assertions serialized result-এ `CANARY_`, `flagArguments`, raw `Arguments` বা `CommandLine` field অনুপস্থিত দেখে। এটি পরীক্ষিত diagnostic path-এর প্রমাণ; সব সম্ভাব্য input বা অন্য telemetry sink-এর সার্বিক secret audit নয়। Real secret ব্যবহার করা হয়নি।

[Regression source](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Test-Diagnostics-v2.ps1>) derivative AST থেকে actual `Classify`, actual catch body, collection initializers এবং finally-এর প্রথম diagnostic-copy statement নেয়। Classify-এর আচরণ নতুন করে লিখে পরীক্ষা করা হয়নি। Hash এবং signature dependency synthetic; পূর্ণ native cleanup/finalization বা broker Save চালানো হয় না।

১৫টি case হলো:

| Case identifier | যাচাই |
| --- | --- |
| `clean-helper-strict-collections` | StrictMode-এ clean helper ও খালি initialized collections |
| `signed-console-earlier-parent-unassigned` | Valid Microsoft-signed console, একটি earlier owned parent; console-এর বিদ্যমান assignment ব্যতিক্রম বহাল |
| `invalid-signature-status` | Invalid signature status প্রত্যাখ্যান |
| `bad-signer` | অন্য signer প্রত্যাখ্যান |
| `missing-parent` | Console parent না থাকলে প্রত্যাখ্যান |
| `ambiguous-parent` | Console-এর duplicate parent প্রত্যাখ্যান |
| `newer-parent` | Console-এর newer parent প্রত্যাখ্যান |
| `unknown-owned-privacy` | Assigned unknown member ও earlier unique parent; raw argument বাদ, flag count 2 |
| `unknown-missing-parent` | Unknown member-এর missing parent প্রত্যাখ্যান |
| `unknown-ambiguous-parent` | Unknown member-এর duplicate parent প্রত্যাখ্যান |
| `unknown-newer-parent` | Unknown member-এর newer parent প্রত্যাখ্যান |
| `early-classification-throw` | Unassigned unknown member readiness-এর আগে throw করলেও catch/final-copy-তে একটি diagnostic থাকে |
| `bounded-records` | 140 unknown member classify হলেও diagnostic record 128 |
| `bounded-console-records` | 140 console member classify হলেও console diagnostic 128 |
| `copy-failure-preserves-primary` | Collection copy ব্যর্থ হলেও মূল helper-argument exception ও failure type অক্ষত |

[সংরক্ষিত build result](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/build-result.json>) `PASS`, parseErrors 0, integration PENDING, browserStarted false। [r3 test result](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/test-result-r3-c57dea01.json>) `PASS`, passed 15, integration PENDING, nativeBrowser UNVERIFIED। সংরক্ষিত execution output-এও exit 0 এবং একই JSON আছে। Expected negative cases-এর `Candidate stopped: ... synthetic-host-start ...` output test failure নয়; assertions প্রত্যাশিত rejection যাচাই করে। স্বাধীন read-only in-memory execution-এও একই 15টি case PASS, exitCode 0, stderr খালি।

পুরোনো [r1 test result](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r1-8a9a1d05/test-result.json>) ও [r2-এর প্রথম test result](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/test-result.json>) দুটিই `FAIL`, caseId setup, ItemNotFoundException, passed 0। আগের builder execution-এ `MissingCatchOrFinally` ছিল। পুরোনো ব্যর্থ ফল overwrite করা হয়নি; বর্তমান UTF-8 parser ফল বা r3 PASS দিয়ে সেই ব্যর্থতা মুছে দেওয়া যায় না।

## Ownership ও source পরিচয়

Source diff-এ helper argument gate, Chrome hash/root/descendant checks, console Authenticode `Valid`/Microsoft signer এবং creation-ordered unique parent checks অপরিবর্তিত। Unknown member-এর `AssignedBeforeResume` ও exactly-one-parent শর্তও অপরিবর্তিত। Console hash observation করার আগের অনুমোদিত পরিবর্তনের বাইরে নতুন ownership শিথিলতা নেই। Hash observation byte-identity gate-এর সমান assurance নয়; same-signed substitution আলাদা করে ধরা কমে।

Read-only hash যাচাইয়ে:

| Source | SHA-256 |
| --- | --- |
| `Browser104-v20.ps1` | `A504B95A731BE77F8CE54CA192C2B718B807934F24CCB12420F0F591D88FC212` |
| `Classify.integrated-v20.ps1` | `3A74CACB2F734F24E372FCC8747868CAD4B4F3E5FA89338BEFCD83075F57FCF9` |
| `Classify.v2.pending.txt` | `1D64BE41A72E8509085F4B7B786D92BDA4CEF3AFEC043BACC9E6904E68B9A7FB` |
| `Browser.v2.pending.txt` | `EB0D61AC4265F0A57177CCD8A023657786F924A6A42A2FC42365F905837EBDDA` |

[মূল v20 source attestation](<evidence/2026-12-08-m2-1b-next-attempt/browser104-v20-sources.json>)-এর 32টি entry-এর বর্তমান hash মিলে; `Build-Browser104-v20.ps1` ওই set-এ নেই। [Diagnostic builder](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Build-Diagnostics-v2.ps1>) দুই মূল hash এবং প্রতিটি replacement-এর একক মিল চায়; full candidate হিসেবে তার output attested নয়। [Derivation manifest](<evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/derivation.json>)-এর দুই derivative hash মিলে, কিন্তু state `INTEGRATION_PENDING`, `fullSourceAttestation=false`, `runnableCandidate=false`। Browser derivative-এ `throw 'Integration pending: execution prohibited'` guard আছে। Guard সরানো বা runtime চালানো হয়নি।

## ঐতিহাসিক দাবির সংশোধন

[পুরোনো one-attempt report-এর নিশ্চিত কারণের দাবি](<2026-12-10-m2-1b-v20-one-attempt.md#text=What is now known for certain>) বর্তমান মূল্যায়নে প্রত্যাহৃত। Measured console hash mismatch মূল run-এর exact failure statement বা একমাত্র কারণ প্রমাণ করে না। v20-তে hash hard gate সরানোর পরও একই class/stage-এ block হয়েছে; এটিও অন্য নির্দিষ্ট কারণ প্রমাণ করে না।

[পুরোনো timestamp ব্যাখ্যা](<2026-12-10-m2-1b-v20-one-attempt.md#text=The file timestamps are the real evidence>) একা host-exit guard বাদ দিতে পারে না। File write timestamps, observer timing এবং exception statement একই measurement নয়। Host-এর পরের listener/closed frame দিয়ে আগের guard-এর নির্দিষ্ট observation পুনর্গঠন করা যায় না।

[পুরোনো collected-record দাবি](<2026-12-10-m2-1b-v20-one-attempt.md#text=That mark was never reached, so the records were collected in memory and then discarded.>) নিশ্চিত নয়। Copy readiness-এর পরে ছিল—এটি source-এ দেখা যায়। কিন্তু collection initialize করার আগে StrictMode পড়া fail করতে পারে; তখন record সংগ্রহই নাও হতে পারে। তাই empty arrays থেকে empty enumeration বা সংগৃহীত record হারানো কোনোটিই নিশ্চিত নয়।

`System.Management.Automation.RuntimeException` একা deliberate string throw প্রমাণ করে না; undefined-variable failure-ও সম্ভব। Synthetic reproduction নির্দিষ্ট defect ও বর্তমান fix যাচাই করে, ঐতিহাসিক v20 exception শনাক্ত করে না। Exact historical failing statement **UNKNOWN**। পুরোনো report/result অপরিবর্তিত থাকবে; এই নতুন entry-ই সংশোধন।

[Retained v20 result](<evidence/2026-12-08-m2-1b-next-attempt/browser104-v20/browser-budget-v5-result.json>) ও [one-attempt console output](<evidence/2026-12-08-m2-1b-next-attempt/browser104-v20-one-attempt-console.log>) মিলে: BLOCKED, script-runtime, host-start, browserStarted false। Result-এ cleanup VERIFIED, handlesClosed true, ownedListeners 0, secondaryFailures খালি। এটি সেই run-এর evidence; এই assessment-এ fresh runtime cleanup পরীক্ষা হয়নি। একমাত্র approved v20 attempt consumed। নিচের পুরোনো held/no-attempt checkpoint বর্তমান অবস্থা নয়। Browser acceptance এখনও 0/84 ও 0/9; lifecycle NOT RUN।

## ফাইলের অবস্থা ও পরিবর্তনের প্রস্তাব

এই read-only assessment-এ তৈরি 0, পরিবর্তিত 0, মুছে ফেলা 0। Git inventory শুরু ও শেষে একই: 5 staged-only modified, 3 staged+unstaged modified, 304 staged added, 114 untracked entry; deleted entry 0। HEAD ও origin/main একই `5b462263326ad50f54c37ecc8fc1057a9510d309`; recent log-এ একমাত্র initial foundation commit আছে। Staged diff মোট 312 files, 46,816 insertions, 56 deletions—এই কাজের পরিবর্তন নয়।

পূর্ববিদ্যমান unstaged diff কেবল `docs/CURRENT_STATUS.md` (+22/-2), `docs/DECISIONS.md` (+18/-0), `reports/latest-session.md` (+21/-1); তিনটিই index-এও modified। এসব user change reset/overwrite করা হয়নি। `docs/DECISIONS.md`-এ নতুন edit প্রস্তাব করা হয়নি: console hash observation করার বিদ্যমান অনুমোদন বহাল; নতুন সিদ্ধান্ত বা approval নেই।

বর্তমান diagnostic সংশ্লিষ্ট 11টি ফাইল Git-এ untracked, আগে থেকেই উপস্থিত:

- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r1-8a9a1d05/Build-Diagnostics-v1.ps1`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r1-8a9a1d05/Test-Diagnostics-v1.ps1`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r1-8a9a1d05/test-result.json`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Build-Diagnostics-v2.ps1`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Test-Diagnostics-v2.ps1`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Classify.v2.pending.txt`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/Browser.v2.pending.txt`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/derivation.json`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/build-result.json`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/test-result.json`
- `reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0/test-result-r3-c57dea01.json`

Untracked status থেকে এসবের পুরোনো byte-level edit history নির্ধারণ করা যায় না। এই assessment-এ এগুলোর কোনোটি লেখা হয়নি।

প্রয়োগের জন্য কেবল তিনটি documentation পরিবর্তন প্রস্তুত: [বর্তমান status](<../../docs/CURRENT_STATUS.md#text=**Last updated:** 2026-12-10>)-এর পরে নতুন verified entry; [latest session-এর title](<../latest-session.md#text=Latest Session>)-এর স্থানে নতুন summary ও আগের checkpoint সংরক্ষণ; নতুন `reports/milestones/2026-12-10-m2-1b-diagnostics-assessment.md`। Local date যাচাই হয়েছে এবং নতুন report নামটি অনুপস্থিত পাওয়া গেছে। দুই edit anchor-এর মিল একবার করে। Historical report/evidence, milestone checkboxes বা ADR পরিবর্তনের প্রস্তাব নেই।

## চালানো command ও ফল

Read-only PowerShell command-এ `Get-Date -Format 'yyyy-MM-ddTHH:mm:ssK'` ও `Get-Date -Format 'yyyy-MM-dd'` চালানো হয়েছে: local date 2026-12-10, offset +06:00। `git status --short`, `git status --porcelain=v1`, `git log -3 --oneline`, `git rev-parse HEAD origin/main`, `git diff --stat`, `git diff --cached --stat`, `git diff --name-status`, `git diff --numstat`, `git diff --cached --numstat` এবং scoped status/name-status/ls-files চালানো হয়েছে। ফলের inventory উপরে দেওয়া আছে; নতুন mutation দেখা যায়নি।

`Get-Content package.json -Raw`, `Get-Content apps/api/package.json -Raw`, `Get-Content packages/config/package.json -Raw` দিয়ে declared commands দেখা হয়েছে। Root-এ pnpm 11.7.0, Node >=24.16.0 <25, test/lint/typecheck/build আছে। Relevant health/config test source পড়া হয়েছে। Config tests temporary files লেখে এবং API scripts build output মুছে/লেখে; read-only সীমায় এসব চালানো হয়নি।

দুটি `git diff --no-index -- <original> <derived>` দিয়ে `Classify.integrated-v20.ps1` বনাম `Classify.v2.pending.txt` এবং `Browser104-v20.ps1` বনাম `Browser.v2.pending.txt` দেখা হয়েছে। Diagnostic initialization/count/bounds/copy, primary-error reference, pending source path ও execution guard ছাড়া নতুন diff নেই। `--no-index`-এ পৃথক source-এর difference স্বাভাবিক; এটি test failure নয়। `Get-FileHash -Algorithm SHA256 -LiteralPath ...` দিয়ে উপরের চার hash ও manifests যাচাই হয়েছে।

`[Management.Automation.Language.Parser]::ParseInput([IO.File]::ReadAllText(...), ...)` দিয়ে `Build-Diagnostics-v2.ps1`, `Test-Diagnostics-v2.ps1`, `Classify.v2.pending.txt`, `Browser.v2.pending.txt` parse করা হয়েছে: চারটিতেই 0 errors। পুরোনো v20 attestation-এর 32টি entry loop করে hash পরীক্ষা: mismatches 0; builderAttested false। Derivation-এর দুই entry-ও hash মেলে।

In-memory regression-এর প্রথম adapter `$PSScriptRoot` ধরে রাখতে পারেনি: `Cannot bind argument to parameter 'Path' because it is an empty string.`; exitCode 1। দ্বিতীয় adapter path ঠিক করলেও script-scope counter mismatch-এ `clean-helper-strict-collections`, passed 0; exitCode 1। Diagnostic-only তৃতীয় execution-এ `VariableIsUndefined`, `Exercise`-এর counter line নিশ্চিত হয়েছে; exitCode 1। এটি `-File` থেকে in-memory scriptblock-এ স্থানান্তরের scope সমস্যা; derivative defect নয়। কোনো source/result file বদলানো হয়নি।

শেষ সফল read-only command নিচে হুবহু দেওয়া হলো। Test-এর writer tail ও existing-log guard বাদ দেওয়া হয়েছে; `$PSScriptRoot` read-path literal এবং `$passed` counter script-scope করা হয়েছে। Classification/catch/privacy/negative assertions অপরিবর্তিত। Command exitCode 0, stderr খালি, report `PASS`, passed 15, integration PENDING, nativeBrowser UNVERIFIED:

```powershell
$p=(Resolve-Path 'reports/milestones/evidence/2026-12-08-m2-1b-next-attempt/diagnostics-proposal-20261210-r2-4b7e29c0').Path; $s=[IO.File]::ReadAllText((Join-Path $p 'Test-Diagnostics-v2.ps1')).Replace("`r`n","`n"); $end=$s.IndexOf("try{`n `$f=[IO.File]::Open(`$log"); if($end -lt 0){throw 'Writer boundary absent'}; $s=$s.Substring(0,$end); $guard=' Check (-not (Test-Path -LiteralPath $log))'; if([regex]::Matches($s,[regex]::Escape($guard)).Count -ne 1){throw 'Log guard boundary mismatch'}; $s=$s.Replace($guard,'').Replace('$PSScriptRoot',"'$($p.Replace("'","''"))'").Replace('$passed','$script:passed'); & ([scriptblock]::Create($s+"`n `$report | ConvertTo-Json -Compress; if(`$code -ne 0 -or `$script:passed -ne 15){throw 'Read-only synthetic failed'}"))
```

শেষে `Test-Path reports/milestones/2026-12-10-m2-1b-diagnostics-assessment.md` False; দুই documentation anchor-এর regex match count 1 করে। Builder/persisted test `-File` command এই assessment-এ পুনরায় চালানো হয়নি; saved PASS আলাদা evidence। কোনো host/Chrome/Node runtime, native job, runtime Verify/Run, নতুন one-shot, process signaling, /tmp, file write/delete, commit বা push ব্যবহার হয়নি।

## Validation-এর পৃথক অবস্থা

| যাচাই | ফল |
| --- | --- |
| Actual extracted synthetic regression | PASS — saved r3 15/15; স্বাধীন read-only 15/15 |
| বর্তমান PowerShell UTF-8 parse | PASS — 4 source, 0 errors |
| মূল v20 attestation | PASS — 32/32 hash; builder set-এর বাইরে |
| Derivative integrity | PASS — 2/2 hash; পূর্ণ attestation নয় |
| Diagnostic builder পুনরায় execution | NOT RUN — saved build PASS আলাদা |
| Product unit/integration tests | NOT RUN |
| Lint | NOT RUN |
| Typecheck | NOT RUN |
| Product build | NOT RUN |
| Database tests | NOT RUN |
| Runtime host/Chrome/নতুন one-shot | NOT RUN |
| Browser acceptance | 0/84 normal, 0/9 failure |
| Browser lifecycle | NOT RUN |

## অজানা বিষয় ও পরের সুপারিশ

Full source attestation, নতুন runnable integration ও broker persistence/সম্পূর্ণ native cleanup validation বাকি। Synthetic tests actual Classify/catch/copy যাচাই করে; actual browser identity, loading, grant, handshake, CSP, RNG/WASM ও lifecycle যাচাই করে না। Chrome classification branch-এর পূর্ণ নতুন regression matrix এই 15 case-এর অংশ নয়; source diff-এ সেই gates অপরিবর্তিত দেখা গেছে।

Copy helper-এর একটি collection copy fail করলে একই try-এর পরের collection copy নাও হতে পারে; বর্তমান test মূল exception ও fixed secondary category সংরক্ষণ যাচাই করে, সব ধরনের আংশিক corruption থেকে সম্পূর্ণ diagnostics উদ্ধারের নিশ্চয়তা দেয় না। Collection/result bounded হওয়া broker byte policy-র নতুন end-to-end proof নয়।

ঐতিহাসিক v20 exact throw UNKNOWN। পুরোনো one-shot পুনর্ব্যবহার করা যাবে না। পরের সুপারিশ কেবল full-source attestation ও নিরাপদ integration gap সমাধান; runnable candidate বা নতুন attempt-এর অনুমোদন ধরে নেওয়া যাবে না। কোনো পরের কাজ শুরু হয়নি। M2.2, package adoption বা production security claim নেই। M1/M1.4b, M2.1b এবং overall M2 অসম্পূর্ণ; documentation প্রস্তাব প্রয়োগ ও বাকি validation ছাড়া Definition of Done পূর্ণ নয়।
