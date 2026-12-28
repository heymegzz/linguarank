# Technical walkthrough

## A concise explanation

I built a paired benchmark for brand visibility on Indian shopping questions. The unit of analysis is a purchase intent. Each intent has three forms and each model answers each form three times. That lets me measure ordinary variation on identical inputs before estimating the additional disagreement across variants. I used a shuffled Python runner, constrained decoding and append-only records. I retained unsuccessful attempts, normalised recurring labels and used an intent bootstrap to keep related runs together. React reads versioned exports, so anyone can inspect raw evidence without waiting for inference.

## One minute

**0–15 seconds**  
“How much changes when someone switches from English to Hindi while shopping? This is a real run for a low-light camera phone under thirty thousand rupees in India. Follow Samsung from third place to first. The same three brands survive, but the winner changes.”

**15–30 seconds**  
“Now I repeat the question. Qwen gave the exact same English ranking three times. Its Hindi answers changed. That makes a single translation comparison hard to interpret. I needed a baseline for how much a model changes its own mind.”

**30–45 seconds**  
“I collected thirteen hundred and fifty eligible answers across fifty shopping intents, three models and three language variants. I compared brand sets within each matched group. Disagreement averaged fifty percent on repeats and fifty-eight percent across languages.”

**45–60 seconds**  
“The gap was about eight percentage points. Resampling whole intents gave an interval of six to ten. The explorer lets you inspect the raw runs and filter by category or model. Script and wording also changed, so the experiment leaves open what explains that gap.”

## Demonstration for a researcher

Use the first smartphone intent, Qwen3 1.7B and draw 2. Compare set overlap with prefix agreement. The English and Hindi rankings share all three names. At depth one the intersection is empty. At depth two one name matches. At depth three all three match. The prefix score is (0 + 1/2 + 1) / 3 = 0.5, with Jaccard overlap 1. Switch to Hindi draws 1 and 3 and open their raw outputs. Some generated names require review. Then inspect the three-name and first-attempt sensitivity analyses in Methodology.

### A design choice worth defending

Pairing arbitrary run numbers across languages would throw away six of nine available comparisons. All nine combinations provide a fuller description of each block. Their shared responses make the comparisons dependent. The resampling unit is therefore the intent, including its models, languages and repetitions.
