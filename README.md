# memopaper-mcp

MCP server for [memopaper](https://memopaper.dev) — gives AI agents direct access to your memo buffer.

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

Get your API key at [memopaper.dev](https://memopaper.dev) under **Dashboard → API Keys**.

> **Note:** Never commit `.mcp.json` containing your API key to version control. Add it to `.gitignore`.

## Tool

Exposes a single `memo` tool with the following actions:

| Action | Description | Required params |
|--------|-------------|-----------------|
| `add` | Save a memo | `text` |
| `list` | List memos | — |
| `get` | Get a memo by UUID | `uuid` |
| `get_nth` | Get the Nth latest memo (1=newest) | `index` |
| `latest` | Get the latest memo | — |
| `oldest` | Get the oldest memo | — |
| `pop` | Get and delete the latest memo | — |
| `delete` | Delete a memo by UUID | `uuid` |
| `edit` | Edit a memo's text | `uuid`, `text` |
| `stats` | Show total count and per-group breakdown | — |

Optional params on most actions: `group`, `visibility`, `limit`.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `MEMOPAPER_API_KEY` | Yes | API key from the dashboard, starting with `mp_` |

## Related

- [memopaper.dev](https://memopaper.dev) — web dashboard
- [memopaper](https://www.npmjs.com/package/memopaper) — CLI client
