# Option B: restrict the "AXIOMA Website Mailer" app (Graph Mail.Send, application) so it can
# send ONLY as info@axioma-corp.com, using an Exchange Online Application Access Policy.
# Run: pwsh -File setup-mailer-policy.ps1
param(
  [string] $AppId = '69263bf5-74a4-48ca-95d2-1d5ff392991c',
  [string] $Mailbox = 'info@axioma-corp.com',
  [string] $Admin = 'stephen@axioma-corp.com',
  [string] $ControlMailbox = 'stephen@axioma-corp.com'   # must come back Denied
)
$ErrorActionPreference = 'Stop'

if (-not (Get-Module -ListAvailable ExchangeOnlineManagement)) {
  Install-Module ExchangeOnlineManagement -Scope CurrentUser -Force
}
Connect-ExchangeOnline -UserPrincipalName $Admin -ShowBanner:$false

$existing = Get-ApplicationAccessPolicy -ErrorAction SilentlyContinue | Where-Object { $_.AppId -eq $AppId }
if (-not $existing) {
  New-ApplicationAccessPolicy -AppId $AppId -PolicyScopeGroupId $Mailbox -AccessRight RestrictAccess `
    -Description 'AXIOMA website mailer: may send only as info@axioma-corp.com' | Out-Null
  Write-Host "Policy created: $AppId restricted to $Mailbox" -ForegroundColor Green
} else {
  Write-Host 'Policy already exists.' -ForegroundColor Yellow
}

Write-Host "`nVerification (expect Granted, then Denied):" -ForegroundColor Cyan
Test-ApplicationAccessPolicy -Identity $Mailbox -AppId $AppId | Format-Table Mailbox, AccessCheckResult -AutoSize
Test-ApplicationAccessPolicy -Identity $ControlMailbox -AppId $AppId | Format-Table Mailbox, AccessCheckResult -AutoSize
Disconnect-ExchangeOnline -Confirm:$false
