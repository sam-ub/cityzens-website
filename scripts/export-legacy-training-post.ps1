param(
  [Parameter(Mandatory = $true)]
  [string]$PostIds
)

$ErrorActionPreference = 'Stop'
$email = $env:LEGACY_CITYZENS_EMAIL
$password = $env:LEGACY_CITYZENS_PASSWORD

if (-not $email -or -not $password) {
  throw 'Set LEGACY_CITYZENS_EMAIL and LEGACY_CITYZENS_PASSWORD before running the migration.'
}

$escapedEmail = [System.Security.SecurityElement]::Escape($email)
$escapedPassword = [System.Security.SecurityElement]::Escape($password)
$ids = $PostIds.Split(',') | ForEach-Object { [int]$_.Trim() }
$fields = @(
  'post_id',
  'post_title',
  'post_content',
  'post_excerpt',
  'post_type',
  'post_status',
  'link',
  'custom_fields',
  'terms'
) | ForEach-Object {
  '<value><string>' + [System.Security.SecurityElement]::Escape($_) + '</string></value>'
}

$calls = $ids | ForEach-Object {
  '<value><struct>' +
    '<member><name>methodName</name><value><string>wp.getPost</string></value></member>' +
    '<member><name>params</name><value><array><data>' +
      '<value><int>0</int></value>' +
      '<value><string>' + $escapedEmail + '</string></value>' +
      '<value><string>' + $escapedPassword + '</string></value>' +
      '<value><int>' + $_ + '</int></value>' +
      '<value><array><data>' + ($fields -join '') + '</data></array></value>' +
    '</data></array></value></member>' +
  '</struct></value>'
}

$body = '<?xml version="1.0"?><methodCall><methodName>system.multicall</methodName><params>' +
  '<param><value><array><data>' + ($calls -join '') + '</data></array></value></param>' +
  '</params></methodCall>'

$response = $null
for ($attempt = 1; $attempt -le 3; $attempt += 1) {
  try {
    $response = Invoke-WebRequest `
      -UseBasicParsing `
      -Uri 'https://cityzens.urbanbetter.science/xmlrpc.php' `
      -Method Post `
      -ContentType 'text/xml' `
      -Body $body `
      -TimeoutSec 90
    break
  } catch {
    if ($attempt -eq 3) { throw }
    Start-Sleep -Seconds ($attempt * 2)
  }
}

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::Out.Write($response.Content)
