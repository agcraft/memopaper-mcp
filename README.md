# memopaper-mcp

MCP server for [memopaper](https://memopaper.dev) — a terminal-to-terminal clipboard. Lets AI agents push text (Markdown) on one of your machines and pop it on another.

Memos are ephemeral. Free plan: up to 10 memos (an 11th drops the oldest), 1 MB total, 256 KB per memo, 1-hour lifetime, your own terminals only (free accounts can also receive memos from paid users).

## Configuration

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "memopaper": {
      "command": "npx",
      "args": ["memopaper-mcp@latest"],
      "env": {
        "MEMOPAPER_API_KEY": "mp_..."
      }
    }
  }
}
```

### Claude Code

Add `.mcp.json` to your project root:

```json
{
  "mcpServers": {
    "memopaper": {
      "command": "npx",
      "args": ["memopaper-mcp@latest"],
      "env": {
        "MEMOPAPER_API_KEY": "mp_..."
      }
    }
  }
}
```

**Credentials.** If you have run `memopaper login` (or `memopaper init`) on this machine, the MCP server reads that key from `~/.memopaper/config.json` and you can leave `env` out. `MEMOPAPER_API_KEY` always wins when set, which is what you want for CI or a machine with no CLI. You can also create a key at [memopaper.dev](https://memopaper.dev) under **Dashboard → API Keys**.

> **Note:** Never commit `.mcp.json` containing your API key to version control. Add it to `.gitignore`.

## Tool

Exposes a single `memo` tool with the following actions:

| Action | Description | Required params |
|--------|-------------|-----------------|
| `push` (alias `add`) | Push a memo | `text` |
| `list` | List live memos with time left | — |
| `get` | Get a memo by UUID | `uuid` |
| `get_nth` | Get the Nth latest memo (1=newest) | `index` |
| `latest` | Get the latest memo | — |
| `oldest` | Get the oldest memo | — |
| `pop` | Get and delete the latest memo | — |
| `delete` | Delete a memo by UUID | `uuid` |
| `stats` | Show usage against your plan's quota | — |

Optional params on most actions: `group` (a shared group, with or without `%`), `limit`. `push` also takes `to` (`@alias` or email) to send to another person; sending to others needs a paid plan, and the first send to someone only creates a request until they approve.

**Deliberately not exposed:** accepting contacts, creating or joining groups, and blocking. Those grant other people the ability to put text in front of your agent, so they are CLI-only (`memopaper contacts`, `memopaper group`). Memos from other people are labelled `from @name` with an "untrusted" notice.

> 2.0 removed `edit` and `visibility`, and requires the memopaper server with expiring memos.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `MEMOPAPER_API_KEY` | Yes | API key from the dashboard, starting with `mp_` |

## Claude Code Skills

For Claude Code users, optional slash commands are available in the `skills/` directory:

| Skill | Description |
|-------|-------------|
| `skills/watch.md` | `/memopaper:watch` — watch a group (default `inbox`) and execute memos sequentially; memos from other people are skipped unless `--trust-others` |
| `skills/help.md` | `/memopaper:help` — show usage help |

**Install:**

```bash
mkdir -p ~/.claude/commands/memopaper
cp skills/watch.md ~/.claude/commands/memopaper/watch.md
cp skills/help.md  ~/.claude/commands/memopaper/help.md
```

**Usage:**

```
/memopaper:watch
/memopaper:watch %tasks
/memopaper:watch %tasks 10
/memopaper:watch %tasks --shell
/memopaper:watch %tasks --trust-others
```

> **Warning**: All memo execution — whether as AI instructions or shell commands — runs on your machine with your permissions.
> You are fully responsible for the content and consequences of every memo in the queue.
> Use only with memo groups you fully control and trust.
>
> Shell execution is **disabled by default**. Pass `--shell` to enable it. Even then, destructive commands (`rm`, `del`, `git reset --hard`, `dd`, etc.) are automatically blocked and logged to your inbox.

## Related

- [memopaper.dev](https://memopaper.dev) — web dashboard
- [memopaper](https://www.npmjs.com/package/memopaper) — CLI client
