# LinguaRank

**Same intent. Different brands?** A matched experiment on brand labels generated for shoppers in India.

[Open the interactive study](https://heymegzz.github.io/linguarank/) · [Explore the responses](https://heymegzz.github.io/linguarank/#explorer) · [Download the dataset](https://heymegzz.github.io/linguarank/#dataset) · [Read the methods](https://heymegzz.github.io/linguarank/#methodology)

![Recorded ranking movement across English, Hinglish and Hindi](docs/desktop.png)

## How much would a repeat have changed?

If a brand disappears when a shopper switches languages, it might also have disappeared on the next draw in the same language. We measure both kinds of variation on the same intents and models.

Across 50 shopping intents the mean Jaccard distance rose from **50.1% on repeats to 58.1% across languages**. The paired difference was **+8.0 percentage points** (95% intent bootstrap interval +6.0 to +10.0).

| Result | Same language | Across languages | Excess, percentage points |
| --- | ---: | ---: | ---: |
| All models | 50.1% | 58.1% | +8.0 |
| Qwen3 1.7B | 35.4% | 40.6% | +5.2 |
| Gemma 3 1B | 45.5% | 57.7% | +12.1 |
| Llama 3.2 1B | 69.4% | 76.0% | +6.6 |

- English–Hindi had the largest observed excess among the three pairs (+9.5 pp). The pairwise intervals overlap.
- Restricting to the 76 intent–model groups where all nine lists contained three names yielded +6.8 pp. Restricting to the 106 groups with no retries yielded +8.6 pp.
- Laptop and skincare questions behaved differently. Laptops had 40.2% cross-language distance and skincare 86.8%. Model-generated labels may include invented names, especially for skincare. These are exploratory category estimates.

The [metrics file](data/metrics.json) includes category, model and language-pair summaries, uncertainty, directional brand loss and sensitivity checks.

### Replay a single case

Open the [recorded playground](https://heymegzz.github.io/linguarank/#playground), choose the ₹30,000 low-light smartphone, Qwen3 1.7B, run 2. Samsung goes from third in English and Hinglish to first in Hindi. All three brand sets match. Open the repeatability section on the overview. All three English lists match, while the Hindi winner and line-up vary. The example is illustrative. The estimate uses all 50 intents.

## Design

[Qwen3](https://huggingface.co/Qwen/Qwen3-1.7B) · [Gemma 3](https://huggingface.co/google/gemma-3-1b-it) · [Llama 3.2](https://huggingface.co/meta-llama/Llama-3.2-1B-Instruct)

The English output constraint, alias audit and repeated-run design target model-generated brand labels. The question is whether between-variant distance exceeds the matched sampling baseline. We did not prespecify a direction or preregister the hypothesis.


- Five categories × ten unique purchase intents. English, Latin-script Hinglish and Devanagari Hindi variants preserve market and budget. Translation review is pending. The dataset is editable in [CSV](data/intents.csv).
- 50 × 3 languages × 3 families × 3 fresh repetitions = 1,350 eligible responses. Each response has one to three ranked brand and product labels. The separate 180-response pilot used an earlier grammar and is excluded. Inspection found product fragments and introductory prose in brand fields, prompting the labelled grammar.
- Each family uses a separate GGUF checkpoint. [Engine version, exact revisions, prompt and settings](research/config.json) are pinned. All runs used hosted Linux CPU workers with llama.cpp and Q4_K_M weights. Qwen thinking was suppressed. Each sampled attempt has a fresh seed, a new conversation and no prompt cache. Input order was shuffled within each ten-intent shard.
- 1,477 attempts produced 1,350 accepted slots, including 1,149 lists of three and 201 lists of one. The first audit removed numeric placeholders and repeated normalised brands. We resumed the affected slots, then raised the retry ceiling from 4 to 10 total attempts for the final two. All failures and retry histories remain available. Parser success does not verify product facts.
- For each language pair in each complete nine-run block, compare all nine cross-language combinations with the mean of the two within-language distances, each calculated over three unordered pairs. Jaccard distance is one minus intersection over union. We average paired differences by intent and bootstrap whole intents 2,000 times. The 450 language-pair blocks share prompts and models. The 50 intents are the sampling units.
- Rank agreement averages overlap at depths 1, 2 and 3, normalising by the longer available prefix. Visibility is the fraction mentioning a label, first share counts winners, and reciprocal rank scores absence as zero. Directed disappearance conditions on a mention in the source response. See [data definitions](docs/dictionary.md) and [matching logic](research/analysis.py).

### What happens to a brand?

As a directional example, Samsung appeared in 101 English responses. Of 303 comparisons with Hindi answers to the same question from the same model, 82 omitted the label (27.1%). These comparisons reuse source draws. Treat the rate as a conditional description of the recorded answers. The disappearance table lets you reverse direction.

## Architecture

```mermaid
flowchart LR
    A[Intent CSV] --> B[Shuffled Python scheduler]
    B --> C[Hosted llama.cpp]
    C --> D[Append-only JSONL]
    D --> E[Parsing and brand review]
    E --> F[Paired analysis and bootstrap]
    F --> G[Static CSV and JSON]
    G --> H[React and TypeScript explorer]
    H --> I[GitHub Pages]
```

The site computes filtered statistics in the browser. Raw messages open on demand. Hash links preserve filters. The optional Node gateway is isolated from the recorded data. Runs in the experiment viewer can be replayed without accounts or inference calls.

## Reproduce

Python 3.12, Node 24 and npm are sufficient for the published analysis and site. The collection script requires a hosted Linux runner. Replaying committed outputs requires no model downloads. No provider account is required for recorded mode.

```sh
git clone https://github.com/heymegzz/linguarank.git
cd linguarank
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m pytest research/tests
python research/analysis.py
npm ci
npm test
npm run build
npm run dev
```

The analysis reads [attempt logs](records/) and writes metrics, recommendations, attempts and the static snapshot. Vite serves the source dataset after export. The installed JS dependencies include React, TypeScript, Vite, Lucide and self-hosted fonts. The runner uses Python with HTTPX and the standard library. Browser verification uses Playwright. [Production workflow](.github/workflows/site.yml) runs tests, rebuilds the data, type checks, deploys Pages and opens a fresh public browser session.

### Refresh the benchmark

1. Preserve the release commit. Update [questions](research/questions.txt) and regenerate with `python research/intents.py` if prompts change. Increment dataset and prompt versions as appropriate. Inspect matched constraints, the current alias map, model revisions and distribution terms.
2. In Actions → Measure choose size 10 for a new pilot. Inspect the unmodified JSONL artifacts before choosing 50. Size 50 starts a fresh run. Inference stays on standard hosted Linux jobs. Keep billing disabled. Shards have at most four workers, a per-shard daily request cap and an attempt ceiling. Capacity and sampled completions can change.
3. Download the run artifacts promptly. Replace the record set on a new branch, verify 15 distinct shard files, then run the reproduction commands. To continue an interrupted shard, place its partial JSONL in records, keep its original configuration, and select the affected model and part in the resume matrix. Resume skips valid slots and counts prior attempts. Never combine different benchmark versions.
4. Review exclusions and flags, refresh the article and screenshots, inspect the diff and merge to main. Pages regenerates all statistics. Verify the public deployment under the production workflow. Compare saved outputs for exact score reproduction. New stochastic generations need not match byte-for-byte.

### Optional live setup

The public site runs in recorded mode. The opt-in [gateway](server/playground.mjs) uses the Groq chat completions endpoint with one fixed model. To test an authorised free-only setup, set the server-only variables documented in [.env.example](.env.example), run `node server/playground.mjs` behind a trusted HTTPS reverse proxy on a single host, and set VITE_PLAYGROUND_ORIGIN to the public gateway origin before building. SITE_ORIGIN is the frontend origin without a path. Never prefix provider credentials with VITE_. A blank gateway URL disables generation.

The adapter restricts methods, origins, question length, JSON shapes and output lengths. It admits six calls per address per minute, four concurrent requests and 80 calls globally per UTC day per process. Quotas reset when the process restarts. It retains transient counters and does not persist visitor questions. A proxy sharing a single socket address shares one limit. The optional provider receives submitted text. The deployed static site sends no visitor prompts. Model availability and costs depend on the account.

## Inspect the site

[Mobile screenshot](docs/mobile.png) · [Explorer screenshot](docs/explorer.png) · [Verification checklist](CHECKLIST.md) · [One-minute walkthrough](docs/walkthrough.md)

## Scope and next steps

These are generated labels from small, quantised checkpoints answering constrained queries. A model may invent a brand, recommend a product outside the budget or confuse its maker. 267 responses include at least one label outside the mapping table. Translation equivalence needs human review. Script changes with language, variants use a fixed English instruction, and the intents are a purposive sample. Selection, unequal lengths, model training dates, sampling variance, provider differences and regional shopping patterns restrict generalisation. No causal, market-share or purchasing conclusion follows. A follow-up would collect script-controlled paraphrases, obtain bilingual adjudication and test larger systems against a dated product catalogue.

## Reading

- [GEO: Generative Engine Optimization](https://arxiv.org/abs/2311.09735) for answer-level visibility.
- [Marketing-Bench](https://arxiv.org/abs/2611.32012) for inspectable marketing evaluation.
- [MuBench](https://arxiv.org/abs/2506.19468) for aligned multilingual comparisons.
- [llama.cpp server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) for decoding and serving.
- [Groq JSON mode](https://console.groq.com/docs/structured-outputs) for the optional gateway.

## Creator

[Meghna Nair](https://megzzportfolio.vercel.app/) · [GitHub](https://github.com/heymegzz). Independent research on multilingual generative AI evaluation.
