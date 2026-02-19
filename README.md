# memopaper-mcp

MCP server for [memopaper](https://github.com/agcraft/memopaper) — gives AI agents direct access to your memo buffer.

## Installation

```bash
npm install -g memopaper-mcp
```

Or run without installing:

```bash
MEMOPAPER_API_URL=https://your-instance.com \
MEMOPAPER_API_KEY=mp_... \
npx memopaper-mcp
```

## Configuration

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "memopaper": {
      "command": "node",
      "args": ["/path/to/memopaper-mcp/dist/index.js"],
      "env": {
        "MEMOPAPER_API_URL": "https://your-instance.com",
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
      "command": "node",
      "args": ["./node_modules/.bin/memopaper-mcp"],
      "env": {
        "MEMOPAPER_API_URL": "https://your-instance.com",
        "MEMOPAPER_API_KEY": "mp_..."
      }
    }
  }
}
```

Get your API key from the web dashboard under **Dashboard → API Keys**.

## Tools

| Tool | Description | Parameters |
|------|-------------|------------|
| `memo_add` | Save a memo | `text` (required), `group`, `visibility` |
| `memo_last` | Get the latest memo | `group`, `visibility` |
| `memo_list` | List memos | `group`, `visibility`, `limit` |
| `memo_get` | Get a memo by UUID | `uuid` (required) |
| `memo_get_nth` | Get the Nth latest memo | `index` (required, 1=newest), `group` |
| `memo_pop` | Get and delete the latest memo | `group` |
| `memo_delete` | Delete a memo by UUID | `uuid` (required) |
| `memo_edit` | Edit a memo's text | `uuid` (required), `text` (required) |

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `MEMOPAPER_API_URL` | Yes | Base URL of your memopaper instance |
| `MEMOPAPER_API_KEY` | Yes | API key starting with `mp_` |

## Related

- [memopaper](https://github.com/agcraft/memopaper) — REST API + web dashboard
- [memopaper-cli](https://github.com/agcraft/memopaper-cli) — CLI client
