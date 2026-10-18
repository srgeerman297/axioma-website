# Scopes the "AXIOMA Website Mailer" app so it can send mail ONLY as info@axioma-corp.com
# (Exchange Online RBAC for Applications). Run in PowerShell: pwsh -File setup-mailer.ps1 -AppId <id> -EnterpriseObjectId <id>
param(
  [Parameter(Mandatory)] [string] $AppId,
  [Parameter(Mandatory)] [string] $EnterpriseObjectId,
  [string] $Mailbox = 'info@axioma-corp.com',
  [string] $Admin = 'stephen@axioma-corp.com'
)
$ErrorActionPreference = 'Stop'

if (-not (Get-Module -ListAvailable ExchangeOnlineManagement)) {
  Install-Module ExchangeOnlineManagement -Scope CurrentUser -Force
}
Connect-ExchangeOnline -UserPrincipalName $Admin -ShowBanner:$false

# Small tenants start "dehydrated"; custom management scopes need customization enabled (one-time).
if ((Get-OrganizationConfig).IsDehydrated) {
  Write-Host 'Enabling organization customization (one-time; can take a while to propagate)...' -ForegroundColor Yellow
  Enable-OrganizationCustomization
}

$scopeName = 'Website Mailer - info only'
if (-not (Get-ServicePrincipal -Identity $AppId -ErrorAction SilentlyContinue)) {
  New-ServicePrincipal -AppId $AppId -ObjectId $EnterpriseObjectId -DisplayName 'AXIOMA Website Mailer' | Out-Null
}
if (-not (Get-ManagementScope -Identity $scopeName -ErrorAction SilentlyContinue)) {
  New-ManagementScope -Name $scopeName -RecipientRestrictionFilter "PrimarySmtpAddress -eq '$Mailbox'" | Out-Null
}
# The admin needs a *delegating* assignment of the role before it can assign it to the app.
$delegating = Get-ManagementRoleAssignment -Role 'Application Mail.Send' -Delegating $true -ErrorAction SilentlyContinue |
  Where-Object { $_.RoleAssigneeName -in @('Organization Management', $Admin) -or $_.EffectiveUserName -eq $Admin }
if (-not $delegating) {
  Write-Host 'Granting delegating rights for "Application Mail.Send" to Organization Management...' -ForegroundColor Yellow
  New-ManagementRoleAssignment -Role 'Application Mail.Send' -SecurityGroup 'Organization Management' -Delegating | Out-Null
  Write-Host 'Done. If the next step still says access is denied, wait ~15 minutes and re-run this script.' -ForegroundColor Yellow
}

if (-not (Get-ManagementRoleAssignment -RoleAssignee $AppId -Role 'Application Mail.Send' -ErrorAction SilentlyContinue)) {
  New-ManagementRoleAssignment -App $AppId -Role 'Application Mail.Send' -CustomResourceScope $scopeName | Out-Null
}

Write-Host "`nPermission check for $Mailbox (expect InScope = True):" -ForegroundColor Cyan
Test-ServicePrincipalAuthorization -Identity $AppId -Resource $Mailbox | Format-Table RoleName, InScope -AutoSize
Disconnect-ExchangeOnline -Confirm:$false
