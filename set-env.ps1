$envVars = @{
    "MPESA_CONSUMER_KEY" = "BqGXfPzkAS3Ada7JAV6jNcr26hKRmzVn"
    "MPESA_CONSUMER_SECRET" = "NHfO1qmG1pMzBiVy"
    "MPESA_SHORTCODE" = "7887702"
    "MPESA_PASSKEY" = "8ba2b74132b75970ed1d1ca22396f8b4eb79106902bf8e0017f4f0558fb6cc18"
    "MPESA_CALLBACK_URL" = "https://alphabn-wifi-billing.vercel.app/api/mpesa/callback"
    "MPESA_ENV" = "production"
}

foreach ($key in $envVars.Keys) {
    Write-Host "Setting $key..."
    # Remove if exists
    npx -y vercel env rm $key production --yes 2>$null
    # Add new value
    $envVars[$key] | npx -y vercel env add $key production
    Write-Host "  Done: $key"
}

Write-Host "`nAll M-Pesa env vars configured!"
