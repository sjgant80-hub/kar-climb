"""rsi_round3.py — the RSI trial, round 3, on Kaggle's free GPU (a Tesla T4). Every round-3 run is made here, practice
runs included (proof3/CLAIMS.md, "What counts").

MODE is "--practice <seed>" (written to proof3/practice/, never counted) or "--sealed" (the three runs the seal
names, written to proof3/runs/). It uses the public repository at COMMIT, the same Ollama as rounds 1 and 2 (0.40.17)
and the same three model files, whose hashes the runner checks against proof/bodies.json before anything is asked.
No token is used, and nothing is pushed: Kar fetches the records from this job's output.
"""
import json, os, subprocess, time

MODE = "--practice 301"
COMMIT = "ec8423939fcc927ecefb067930b4f569a336476f"

T0, OUT = time.time(), "/kaggle/working"
LOG = open(os.path.join(OUT, "run-log.txt"), "a", buffering=1)


def say(*a):
    line = f"[{time.time() - T0:7.0f}s] " + " ".join(str(x) for x in a)
    print(line, flush=True)
    LOG.write(line + "\n")


def sh(cmd, env=None):
    say("$", cmd)
    r = subprocess.run(cmd, shell=True, text=True, capture_output=True, env=env)
    LOG.write(r.stdout[-6000:] + "\n" + r.stderr[-4000:] + "\n")
    if r.returncode != 0:
        say("FAILED", r.returncode, (r.stdout + r.stderr)[-2500:])
        raise SystemExit(r.returncode)
    return r.stdout


gpu = sh("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader").strip()
say("gpu:", gpu)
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
if MODE == "--sealed":
    sh("cd /tmp/kc && node proof3/seal.mjs --check", env=env)
out = sh(f"cd /tmp/kc && node proof3/run.mjs {MODE}", env=env)
say(out[-3000:])
folder = "practice" if MODE.startswith("--practice") else "runs"
os.makedirs(f"{OUT}/proof3/{folder}", exist_ok=True)
sh(f"cp /tmp/kc/proof3/{folder}/*.json {OUT}/proof3/{folder}/")
json.dump({"mode": MODE, "hardware": gpu, "ollama": "0.40.17", "node": "v20.18.1", "repo_commit": COMMIT,
           "seconds": round(time.time() - T0)}, open(f"{OUT}/provenance.json", "w"), indent=1)
say("done")
