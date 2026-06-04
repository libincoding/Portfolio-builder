# Supabase MCP (Trae) setup

Trae reads MCP servers from:

`C:\Users\ASUS\AppData\Roaming\Trae\User\mcp.json`

## Hosted Supabase MCP (recommended)

Use this config (note: no backticks, no extra spaces):

```json
{
  "mcpServers": {
    "supabase": {
      "type": "http",
      "url": "https://mcp.supabase.com/mcp?project_ref=jfqajcpihkebemcvxlmf"
    }
  }
}
```

After saving, restart Trae and connect to the Supabase MCP server. Most MCP clients will open a browser window to sign in and authorize the connection. ⟦2⟧

## CI / non-interactive auth (if your client can't do browser auth)

Create a Supabase personal access token (PAT) and pass it as an `Authorization: Bearer ...` header. ⟦2⟧

```json
{
  "mcpServers": {
    "supabase": {
      "type": "http",
      "url": "https://mcp.supabase.com/mcp?project_ref=${SUPABASE_PROJECT_REF}",
      "headers": {
        "Authorization": "Bearer ${SUPABASE_ACCESS_TOKEN}"
      }
    }
  }
}
```

