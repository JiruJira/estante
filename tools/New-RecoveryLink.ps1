[CmdletBinding()]
param(
  [Parameter(Mandatory)]
  [string] $Email
)

$ErrorActionPreference = 'Stop'
$accountEmail = [System.Net.Mail.MailAddress]::new($Email).Address
$secret = Read-Host 'Supabase legacy service_role key (hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
  $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  $response = Invoke-RestMethod -Method Post `
    -Uri 'https://isagkvvzvcgsbljjnmgl.supabase.co/auth/v1/admin/generate_link' `
    -Headers @{ apikey = $key; Authorization = "Bearer $key" } `
    -ContentType 'application/json' `
    -Body (@{
      type = 'recovery'
      email = $accountEmail
      redirect_to = 'https://jirujira.github.io/estante/?recover=1'
    } | ConvertTo-Json)
  if (!$response.action_link) { throw 'Supabase did not return a recovery link.' }
  $response.action_link
}
finally {
  Remove-Variable key -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  $secret.Dispose()
}
