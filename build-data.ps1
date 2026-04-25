param(
  [string]$Source = (Join-Path $PSScriptRoot "Knowledge.json"),
  [string]$Destination = (Join-Path $PSScriptRoot "knowledge-data.js")
)

$text = [System.IO.File]::ReadAllText($Source, [System.Text.Encoding]::UTF8)
$data = $text | ConvertFrom-Json
$json = $data | ConvertTo-Json -Depth 100 -Compress
$topLevelNames = @(
  $data |
    ForEach-Object {
      $firstStringProperty = $_.PSObject.Properties | Where-Object { $_.Value -is [string] } | Select-Object -First 1
      if ($firstStringProperty) {
        [string]$firstStringProperty.Value
      }
    } |
    Where-Object { $_ }
)
$meta = @{
  source = [System.IO.Path]::GetFileName($Source)
  generatedAt = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")
  topLevelCount = $topLevelNames.Count
  topLevelNames = $topLevelNames
}
$metaJson = $meta | ConvertTo-Json -Depth 20 -Compress
$content = @"
window.HV_SIM_KNOWLEDGE_META = $metaJson;
window.HV_SIM_KNOWLEDGE = $json;
"@
[System.IO.File]::WriteAllText($Destination, $content, [System.Text.UTF8Encoding]::new($false))

Write-Output "Generated $Destination"
