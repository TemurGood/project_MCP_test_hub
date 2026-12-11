# Publishes post.html to a Telegram channel via Bot API.
# Reads BOT_TOKEN and CHANNEL_ID from .env next to this script.
param([string]$PostFile = "post.html")

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$envFile = Join-Path $root ".env"
if (-not (Test-Path $envFile)) { throw ".env not found: $envFile" }

$cfg = @{}
foreach ($line in [System.IO.File]::ReadAllLines($envFile, [System.Text.Encoding]::UTF8)) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
        $cfg[$Matches[1]] = $Matches[2].Trim('"', "'", ' ')
    }
}
$token = $cfg["BOT_TOKEN"]
$chat = if ($cfg["CHANNEL_ID"]) { $cfg["CHANNEL_ID"] } else { "@test_mcp_news_hub_good" }
if (-not $token -or $token -eq "PASTE_YOUR_TOKEN_HERE") { throw "BOT_TOKEN is not set in .env" }

$text = [System.IO.File]::ReadAllText((Join-Path $root $PostFile), [System.Text.Encoding]::UTF8)
$body = @{ chat_id = $chat; text = $text; parse_mode = "HTML"; disable_web_page_preview = $true } | ConvertTo-Json -Compress
$bytes = [System.Text.Encoding]::UTF8.GetBytes($body)

try {
    $resp = Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/sendMessage" `
        -ContentType "application/json; charset=utf-8" -Body $bytes
    Write-Output "OK: message_id=$($resp.result.message_id) chat=$($resp.result.chat.username)"
} catch {
    $msg = $_.ErrorDetails.Message
    if (-not $msg) { $msg = $_.Exception.Message }
    Write-Output "FAILED: $msg"
    exit 1
}
