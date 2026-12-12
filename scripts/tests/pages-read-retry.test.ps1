$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot '../pages-read-retry.ps1')
function Assert-True($condition,[string]$message){if(!$condition){throw $message}}
Assert-True (Test-PagesTransientError 'GET /deployments -> 503 Service Unavailable') '503 must retry'
Assert-True (Test-PagesTransientError 'no healthy upstream') 'upstream must retry'
Assert-True (!(Test-PagesTransientError 'GET -> 403 Forbidden')) '403 must stop'
Assert-True (!(Test-PagesTransientError 'invalid access token; 503 Service Unavailable')) 'auth must stop'
$script:n=0;$script:pauses=@()
$out=Invoke-PagesReadWithRetry -Read {
 $script:n++
 if($script:n -lt 3){[pscustomobject]@{ExitCode=1;Output=@();ErrorText='503 Service Unavailable'}}
 else{[pscustomobject]@{ExitCode=0;Output=@('[]');ErrorText=''}}
} -Pause {param($seconds) $script:pauses+= $seconds}
Assert-True ($script:n -eq 3 -and ($script:pauses -join ',') -eq '5,15' -and $out -eq '[]') 'Recovery failed'
$script:n=0;$script:pauses=@();$stopped=$false
try{Invoke-PagesReadWithRetry -Read {$script:n++;[pscustomobject]@{ExitCode=1;Output=@();ErrorText='no healthy upstream'}} -Pause {param($seconds) $script:pauses+=$seconds}}catch{$stopped=$_.Exception.Message -match 'tras 4 consultas'}
Assert-True ($stopped -and $script:n -eq 4 -and ($script:pauses -join ',') -eq '5,15,30') 'Retry must be bounded'
$script:n=0;$stopped=$false
try{Invoke-PagesReadWithRetry -Read {$script:n++;[pscustomobject]@{ExitCode=1;Output=@();ErrorText='403 Forbidden'}} -Pause {throw 'Must not retry authorization'}}catch{$stopped=$_.Exception.Message -match 'sin error temporal'}
Assert-True ($stopped -and $script:n -eq 1) 'Authorization must fail closed'
Write-Host '[OK] Read-only Pages retry: recovery, bounded exhaustion and authorization fail-closed.'
