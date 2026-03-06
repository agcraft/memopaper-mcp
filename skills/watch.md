---
description: Watch a memo group and execute each memo sequentially
---
Watch a memo group and execute each memo sequentially until stopped.

## Arguments

Parse from `$ARGUMENTS`:
- First token starting with `@` → group name (strip the `@` for API calls)
- Second token (numeric) → interval in seconds (default: 5)
- `--shell` flag anywhere in arguments → enable shell execution (see Safety below)
- If no `@group` argument provided → print error and stop:
  `Error: group is required. Usage: /memopaper:watch @groupname [interval] [--shell]`

## Safety

**Shell execution is disabled by default.**

- Without `--shell`: all memos are treated as AI instructions, never run via Bash.
- With `--shell`: shell commands are allowed, but each command is evaluated for safety before execution (see step 4 below).

> **Warning**: All memo execution — whether as AI instructions or shell commands — runs on your machine with your permissions.
> You are fully responsible for the content and consequences of every memo in the queue.
> Use only with memo groups you fully control and trust.

## Loop

Repeat the following until a stop condition is met:

### 1. Check queue

Call: `memo` tool with `action: list`, `group: <group>`, `limit: 1`

### 2a. Memo exists → Execute

1. Call: `memo` tool with `action: pop`, `group: <group>`
2. Read the popped memo text
3. **If text is exactly `STOP`** (case-insensitive, trimmed):
   - Print: `[memopaper:watch] STOP received. Exiting.`
   - Exit loop
4. **Otherwise, execute the memo content:**
   - **Without `--shell`**: always interpret as an AI instruction and perform it fully before continuing. Never run via Bash regardless of how the content looks.
   - **With `--shell`**:
     - If content appears to be a shell command (starts with `$`, `!`, or looks like CLI syntax):
       - **Safety check**: Evaluate whether the command is destructive or irreversible. Examples of destructive commands: `rm`, `del`, `rmdir`, `git reset --hard`, `git clean`, `dd`, `format`, `mkfs`, `truncate`, `shred`, overwriting files with `>`, dropping databases, killing processes, modifying system files.
       - If destructive or ambiguous: **refuse to execute**. Print: `[memopaper:watch] Blocked: "<command>" looks destructive. Skipping.` then log to `@warning` group and continue loop.
       - If safe: run via Bash tool.
     - Otherwise: interpret as an AI instruction and perform it fully before continuing.
5. On success → continue loop from step 1
6. **On failure:**
   - Report the error clearly to the user
   - Ask: "Continue watching or stop?"
   - Attempt: `memo` tool with `action: add`, `group: warning`, `text: "[watch error] <error summary> — from @<group> watch"`
     (If this fails for any reason, silently ignore)
   - If user says continue → restart loop from step 1
   - If user says stop → exit loop

### 2b. No memos → Wait

- Print: `[memopaper:watch] Queue empty. Waiting <interval>s...`
- Run: `sleep <interval>` via Bash tool
- Continue loop from step 1

## Stop Conditions

| Condition | Action |
|-----------|--------|
| Popped memo text is `STOP` | Exit with message |
| User sends a stop-related message ("stop", "정지", "중단", "그만", etc.) | Exit immediately |

## Notes

- Always pop BEFORE executing (never execute without popping first)
- Wait for execution to fully complete before looping
- Do not modify the MCP server — use the existing `memo` tool only
