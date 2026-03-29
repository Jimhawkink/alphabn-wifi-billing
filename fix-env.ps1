$envVars = @{
    "MPESA_CONSUMER_KEY"    = "BqGXfPzkAS3Ada7JAV6jNcr26hKRmzVn"
    "MPESA_CONSUMER_SECRET" = "NHfO1qmG1pMzBiVy"
    "MPESA_SHORTCODE"       = "7887702"
    "MPESA_PASSKEY"         = "8ba2b74132b75970ed1d1ca22396f8b4eb79106902bf8e0017f4f0558fb6cc18"
    "MPESA_CALLBACK_URL"    = "https://alphabn-wifi-billing.vercel.app/api/mpesa/callback"
    "MPESA_ENV"             = "production"
}

foreach ($key in $envVars.Keys) {
    Write-Host "Removing $key..."
    $null = npx -y vercel env rm $key production --yes 2>&1
    Write-Host "Adding $key..."
    [System.Text.Encoding]::UTF8.GetBytes($envVars[$key]) | Set-Content -Path "$env:TEMP\envval.txt" -Encoding Byte -NoNewline
    Get-Content -Path "$env:TEMP\envval.txt" -Raw | npx -y vercel env add $key production
    Write-Host "Done: $key"
}

Remove-Item "$env:TEMP\envval.txt" -ErrorAction SilentlyContinue
Write-Host "`nAll env vars set (no trailing newlines)!"
