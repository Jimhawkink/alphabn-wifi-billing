$envVars = @{
    "MPESA_CONSUMER_KEY"    = "si4mXqec8xRu678tatWsL35aj5Gu4vlkbTD1x1yRip6olMvd"
    "MPESA_CONSUMER_SECRET" = "vDCwwVG5ImqNES435fCMUH3jrkSccildF5QT9V7rAVvvAsxrZrrCDhI87Up6GEl5"
    "MPESA_SHORTCODE"       = "4564247"
    "MPESA_TILL_NUMBER"     = "9438697"
    "MPESA_PASSKEY"         = "fd4aae0fa147c5ebc2da43f32990f583fcef3193e233a84a844e829ca4f94ed6"
    "MPESA_CALLBACK_URL"    = "https://alphabn-wifi-billing.vercel.app/api/mpesa/callback"
    "MPESA_ENV"             = "production"
}

foreach ($key in $envVars.Keys) {
    Write-Host "Updating $key..."
    $null = npx -y vercel env rm $key production --yes 2>&1
    $envVars[$key] | npx -y vercel env add $key production
    Write-Host "  Done: $key"
}

Write-Host "`nAll M-Pesa env vars updated!"
