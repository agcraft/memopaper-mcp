---
description: Show memopaper commands and help
---
Respond with the following help text exactly:

---

## memopaper commands

### /memopaper:watch [@group] [interval] [--shell]

Watch a memo group and execute each memo in order.

**Arguments:**
- `@group` — optional, default `@inbox`. Other groups (e.g. `@deploy`, `@tasks`) need a paid plan
- `interval` — optional. Seconds to wait when queue is empty (default: `5`)
- `--shell` — optional. Enable shell command execution (disabled by default)

**Execution:**
- By default, all memo content is interpreted as an AI instruction (no shell execution)
- Add `--shell` flag to allow shell command execution (see Safety below)

**Safety:**
- Without `--shell`: shell commands are never run — safe by default
- With `--shell`: each shell command is evaluated before execution; destructive commands (`rm`, `del`, `git reset --hard`, `dd`, etc.) are automatically blocked and logged to `@warning` (when the plan allows groups)
- Memos expire on their own (1 hour on the free plan); an expired memo is never executed
- **You are fully responsible for the content and consequences of every memo executed — regardless of mode**

**Stop conditions:**
- Memo content is exactly `STOP` — pops the memo and exits
- You say "stop watching", "정지해줘", or similar

**Error handling:**
- On failure, reports error and asks whether to continue
- Adds a fallback message to `@warning` group (silently skips if that fails, never writes into the watched group)

**Examples:**
```
/memopaper:watch
/memopaper:watch @deploy
/memopaper:watch @tasks 10
/memopaper:watch @tasks --shell
/memopaper:watch @tasks 10 --shell
```

---

### /memopaper:help

Show this help message.
