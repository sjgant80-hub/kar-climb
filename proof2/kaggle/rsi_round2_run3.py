"""rsi_round2_run3.py — the RSI trial, round 2, sealed run 3 (seed 84350309), on Kaggle's GPU instead of the laptop.

Why: runs 1 and 2 ran on the laptop (about 70 minutes each), and the laptop is needed for the night's own jobs at
23:00 UTC. The sealed page said "the same laptop"; this change is written on the run itself (proof2/run-notes.json).

It uses the sealed code unchanged: the public repo at the commit that holds round 2's seal and its random number,
the same Ollama version as the laptop (0.40.17) and the same three models, whose file hashes the sealed runner
checks against proof/bodies.json before anything is asked. The runner makes the seal's three runs in order and
skips any already on file, so runs 1 and 2 (made on the laptop) are marked as on file here and only run 3 is made.
No token is used, and nothing is pushed: Kar fetches proof2/runs/84350309.json from this job's output.
"""
import json, os, subprocess, time

T0, OUT = time.time(), "/kaggle/working"
LOG = open(os.path.join(OUT, "run-log.txt"), "a", buffering=1)
COMMIT = "2d13ebf8d3fe8740df4e260829596a856d8afa4a"     # main, with round 2's SEAL.json and BEACON.json
SEED, ON_LAPTOP = "84350309", ["66567800", "59911538"]


def say(*a):
    line = f"[{time.time() - T0:7.0f}s] " + " ".join(str(x) for x in a)
    print(line, flush=True)
    LOG.write(line + "\n")


def sh(cmd, env=None):
    say("$", cmd)
    r = subprocess.run(cmd, shell=True, text=True, capture_output=True, env=env)
    LOG.write(r.stdout[-4000:] + "\n" + r.stderr[-4000:] + "\n")
    if r.returncode != 0:
        say("FAILED", r.returncode, (r.stdout + r.stderr)[-2500:])
        raise SystemExit(r.returncode)
    return r.stdout


say("gpu:", sh("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader").strip())
sh("(command -v zstd || (apt-get -qq update && apt-get -qq install -y zstd)) > /dev/null")   # the installer needs it
sh("curl -fsSL https://ollama.com/install.sh | OLLAMA_VERSION=0.40.17 sh")
subprocess.Popen("ollama serve > /kaggle/working/ollama.log 2>&1", shell=True)
for _ in range(60):
    if subprocess.run("curl -s localhost:11434/api/version", shell=True, capture_output=True).returncode == 0:
        break
    time.sleep(2)
say("ollama:", sh("curl -s localhost:11434/api/version").strip())
for m in ("qwen2.5:0.5b", "llama3.2:1b", "qwen2.5:7b"):
    sh(f"ollama pull {m}")
sh("curl -fsSL https://nodejs.org/dist/v20.18.1/node-v20.18.1-linux-x64.tar.xz -o /tmp/node.tar.xz && tar -xJf /tmp/node.tar.xz -C /tmp")
env = dict(os.environ, PATH="/tmp/node-v20.18.1-linux-x64/bin:" + os.environ["PATH"])
say("node:", sh("node -v", env=env).strip())
sh(f"git clone -q https://github.com/sjgant80-hub/kar-climb /tmp/kc && cd /tmp/kc && git checkout -q {COMMIT}")
sh("cd /tmp/kc && node proof2/seal.mjs --check", env=env)
os.makedirs("/tmp/kc/proof2/runs", exist_ok=True)
for s in ON_LAPTOP:   # made on the laptop: the sealed runner skips a run that is already on file
    open(f"/tmp/kc/proof2/runs/{s}.json", "w").write('{"placeholder": "this run was made on the laptop; it is not part of this job"}\n')
sh("cd /tmp/kc && node proof2/run.mjs --sealed", env=env)
os.makedirs(f"{OUT}/proof2/runs", exist_ok=True)
sh(f"cp /tmp/kc/proof2/runs/{SEED}.json {OUT}/proof2/runs/{SEED}.json")
json.dump({"seed": int(SEED), "hardware": sh("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader").strip(),
           "ollama": "0.40.17", "node": "v20.18.1", "repo_commit": COMMIT, "seconds": round(time.time() - T0)},
          open(f"{OUT}/provenance.json", "w"), indent=1)
say("done")
