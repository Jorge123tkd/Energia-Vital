# Only for safe read-only Pages queries; no secrets, no writes.
function Test-PagesTransientError([string]$Text){
 # Retry recognizable upstream/network failures, never authorization failures.
 if($Text -match '(?i)\b(401|403)\s+(Unauthorized|Forbidden)\b|authentication error|invalid access token|not authorized|permission denied'){return $false}
 return ($Text -match '(?i)\b(429|502|503|504)\s+(Too Many Requests|Bad Gateway|Service Unavailable|Gateway Timeout)\b|no healthy upstream|upstream connect error|connection termination|ECONNRESET|ETIMEDOUT|EAI_AGAIN')
}
function Invoke-PagesReadWithRetry {
 param([Parameter(Mandatory=$true)][scriptblock]$Read,[scriptblock]$Pause={param($seconds) Start-Sleep -Seconds $seconds})
 $delays=@(5,15,30)
 for($attempt=1;$attempt -le 4;$attempt++){
  $result=& $Read
  if($result.ExitCode -eq 0){return $result.Output}
  $message=[string]$result.ErrorText
  $transient=Test-PagesTransientError $message
  if(!$transient -or $attempt -eq 4){
   # Print only known error classification and Ray ID, not raw output or credentials.
   $ray=[regex]::Match($message,'(?i)Cloudflare Ray ID:\s*([a-f0-9]+-[A-Z]{3})')
   if($ray.Success){Write-Host ('[DIAGNOSTICO] Cloudflare Ray ID: '+$ray.Groups[1].Value)}
   if($transient){throw 'Pages API sigue inaccesible tras 4 consultas de solo lectura. No se publico. Comprueba Cloudflare o prueba otra conexion.'}
   throw 'Consulta Pages fallida sin error temporal reconocido. No se publico. Revisa autenticacion y el registro local de Wrangler.'
  }
  $seconds=$delays[$attempt-1]
  Write-Host "[AVISO] Pages API temporalmente inaccesible (intento $attempt/4). Reintento seguro de lectura en $seconds segundos."
  & $Pause $seconds
 }
}
