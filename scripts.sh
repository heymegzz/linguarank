#!/usr/bin/env bash
set -euo pipefail
if [[ "${RUNNER_ENVIRONMENT:-}" != github-hosted || "${RUNNER_OS:-}" != Linux ]]; then
    echo 'Use the Measure workflow on standard hosted Linux runners for generation.'
    exit 2
fi
model="$1"
size="$2"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
read -r name revision < <(python3 -c 'import sys,json;print(*json.load(open("research/config.json"))["models"][sys.argv[1]])' "$model")
curl -fLsS --retry 3 https://github.com/ggml-org/llama.cpp/releases/download/b13759/llama-b13759-bin-ubuntu-x64.tar.gz | tar xz -C "$tmp" --strip-components=1
curl -fLsS --retry 3 "https://huggingface.co/bartowski/$name-GGUF/resolve/$revision/$name-Q4_K_M.gguf" -o "$tmp/model.gguf"
export LD_LIBRARY_PATH="$tmp"
"$tmp/llama-server" -m "$tmp/model.gguf" -t 4 -np 4 -c 4096 --port 8080 > "$tmp/server.log" 2>&1 &
pid=$!
trap 'kill "$pid" || true
tail -15 "$tmp/server.log"
rm -rf "$tmp"' EXIT
for i in {1..60}; do
  if curl -fs http://localhost:8080/health; then break; fi
  kill -0 "$pid"
  sleep 1
done
python3 research/run.py "$model" --size "$size" --part "${3:-0}"
