param(
  [string]$Root = $PSScriptRoot,
  [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Net.Http

$script:RootPath = [System.IO.Path]::GetFullPath($Root)
$script:DataDir = Join-Path $script:RootPath "App_Data"
$script:HttpClient = [System.Net.Http.HttpClient]::new()
$script:JsonEncoding = [System.Text.UTF8Encoding]::new($false)

function Ensure-Directory([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) {
    New-Item -ItemType Directory -Path $Path | Out-Null
  }
}

function Read-Utf8File([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return "" }
  return [System.IO.File]::ReadAllText($Path, $script:JsonEncoding)
}

function Write-Utf8File([string]$Path, [string]$Content) {
  [System.IO.File]::WriteAllText($Path, $Content, $script:JsonEncoding)
}

function Ensure-JsonFile([string]$Path, $DefaultValue) {
  if (-not (Test-Path -LiteralPath $Path)) {
    $json = $DefaultValue | ConvertTo-Json -Depth 20
    Write-Utf8File $Path $json
  }
}

function Read-JsonFile([string]$Path, $Fallback) {
  $text = Read-Utf8File $Path
  if ([string]::IsNullOrWhiteSpace($text)) { return $Fallback }
  try {
    return $text | ConvertFrom-Json -Depth 100
  } catch {
    return $Fallback
  }
}

function Write-JsonFile([string]$Path, $Value) {
  $json = $Value | ConvertTo-Json -Depth 100
  Write-Utf8File $Path $json
}

function New-Id([string]$Prefix) {
  return "{0}-{1}-{2}" -f $Prefix, [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(), ([guid]::NewGuid().ToString("N").Substring(0, 8))
}

function New-Salt() {
  return [guid]::NewGuid().ToString("N")
}

function Get-PasswordHash([string]$Password, [string]$Salt) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes("$Salt|$Password")
    $hash = $sha.ComputeHash($bytes)
    return ([BitConverter]::ToString($hash)).Replace("-", "").ToLowerInvariant()
  } finally {
    $sha.Dispose()
  }
}

function New-UserRecord([string]$Role, [string]$Username, [string]$Password, [string]$Name, [string]$ClassName, [string]$StudentId, [bool]$Seeded = $false) {
  $salt = New-Salt
  return [ordered]@{
    id = New-Id "user"
    role = $Role
    username = $Username
    name = $Name
    className = $ClassName
    studentId = $StudentId
    salt = $salt
    passwordHash = Get-PasswordHash $Password $salt
    createdAt = [DateTime]::UtcNow.ToString("o")
    seeded = $Seeded
  }
}

function Verify-Password($User, [string]$Password) {
  if (-not $User) { return $false }
  return $User.passwordHash -eq (Get-PasswordHash $Password $User.salt)
}

function Sanitize-User($User) {
  if (-not $User) { return $null }
  return [ordered]@{
    id = $User.id
    role = $User.role
    username = $User.username
    name = $User.name
    className = $User.className
    studentId = $User.studentId
    createdAt = $User.createdAt
  }
}

function Get-UsersPath() { Join-Path $script:DataDir "users.json" }
function Get-SessionsPath() { Join-Path $script:DataDir "sessions.json" }
function Get-ReflectionsPath() { Join-Path $script:DataDir "reflections.json" }
function Get-LaunchesPath() { Join-Path $script:DataDir "launches.json" }
function Get-AIConfigPath() { Join-Path $script:DataDir "ai-config.json" }

function Get-Users() {
  return @(Read-JsonFile (Get-UsersPath) @())
}

function Save-Users($Users) {
  Write-JsonFile (Get-UsersPath) @($Users)
}

function Get-Sessions() {
  return @(Read-JsonFile (Get-SessionsPath) @())
}

function Save-Sessions($Sessions) {
  Write-JsonFile (Get-SessionsPath) @($Sessions)
}

function Get-Reflections() {
  return @(Read-JsonFile (Get-ReflectionsPath) @())
}

function Save-Reflections($Reflections) {
  Write-JsonFile (Get-ReflectionsPath) @($Reflections)
}

function Get-Launches() {
  return @(Read-JsonFile (Get-LaunchesPath) @())
}

function Save-Launches($Launches) {
  Write-JsonFile (Get-LaunchesPath) @($Launches)
}

function Get-AIConfig() {
  return Read-JsonFile (Get-AIConfigPath) ([ordered]@{ baseUrl = ""; model = ""; apiKey = ""; updatedAt = $null })
}

function Save-AIConfig($Config) {
  Write-JsonFile (Get-AIConfigPath) $Config
}

function Normalize-AIEndpoint([string]$BaseUrl) {
  $url = ([string]$BaseUrl).Trim()
  if (-not $url) { return "" }
  if ($url -notmatch '^https?://') {
    $url = "https://{0}" -f $url.TrimStart('/')
  }
  if ($url -notmatch '/chat/completions/?$') {
    $url = "{0}/chat/completions" -f $url.TrimEnd('/')
  }
  return $url
}

function Ensure-SeedData() {
  Ensure-Directory $script:DataDir
  Ensure-JsonFile (Get-UsersPath) @()
  Ensure-JsonFile (Get-SessionsPath) @()
  Ensure-JsonFile (Get-ReflectionsPath) @()
  Ensure-JsonFile (Get-LaunchesPath) @()
  Ensure-JsonFile (Get-AIConfigPath) ([ordered]@{ baseUrl = ""; model = ""; apiKey = ""; updatedAt = $null })

  $users = Get-Users
  if (-not ($users | Where-Object { $_.role -eq "teacher" })) {
    $seed = New-UserRecord "teacher" "teacher" "123456" "演示教师" "" "" $true
    $seed.id = "teacher-demo"
    $users += $seed
    Save-Users $users
  }
}

function Read-RequestBody($Request) {
  if (-not $Request.HasEntityBody) { return "" }
  $reader = [System.IO.StreamReader]::new($Request.InputStream, $Request.ContentEncoding)
  try {
    return $reader.ReadToEnd()
  } finally {
    $reader.Dispose()
  }
}

function Read-RequestJson($Request) {
  $text = Read-RequestBody $Request
  if ([string]::IsNullOrWhiteSpace($text)) { return $null }
  return $text | ConvertFrom-Json -Depth 100
}

function Write-ResponseBytes($Response, [int]$StatusCode, [byte[]]$Bytes, [string]$ContentType) {
  $Response.StatusCode = $StatusCode
  $Response.ContentType = $ContentType
  $Response.ContentLength64 = $Bytes.Length
  $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
  $Response.OutputStream.Close()
}

function Write-JsonResponse($Context, [int]$StatusCode, $Body) {
  $json = $Body | ConvertTo-Json -Depth 100
  $bytes = $script:JsonEncoding.GetBytes($json)
  Write-ResponseBytes $Context.Response $StatusCode $bytes "application/json; charset=utf-8"
}

function Write-TextResponse($Context, [int]$StatusCode, [string]$Text, [string]$ContentType = "text/plain; charset=utf-8") {
  $bytes = $script:JsonEncoding.GetBytes($Text)
  Write-ResponseBytes $Context.Response $StatusCode $bytes $ContentType
}

function Fail-Json($Context, [int]$StatusCode, [string]$Message, [string]$Detail = "") {
  Write-JsonResponse $Context $StatusCode ([ordered]@{ error = $Message; detail = $Detail })
}

function Get-BearerToken($Request) {
  $header = $Request.Headers["Authorization"]
  if (-not $header) { return "" }
  if ($header -match '^Bearer\s+(.+)$') { return $Matches[1].Trim() }
  return ""
}

function Get-AuthState($Request) {
  $token = Get-BearerToken $Request
  if (-not $token) {
    return [ordered]@{ token = ""; session = $null; user = $null }
  }

  $sessions = Get-Sessions
  $session = $sessions | Where-Object { $_.token -eq $token } | Select-Object -First 1
  if (-not $session) {
    return [ordered]@{ token = $token; session = $null; user = $null }
  }

  $users = Get-Users
  $user = $users | Where-Object { $_.id -eq $session.userId } | Select-Object -First 1
  return [ordered]@{ token = $token; session = $session; user = $user }
}

function Ensure-Role($Context, $AuthState, [string[]]$Roles) {
  if (-not $AuthState.user) {
    Fail-Json $Context 401 "请先登录。"
    return $false
  }
  if ($Roles -notcontains $AuthState.user.role) {
    Fail-Json $Context 403 "当前账号无权限执行此操作。"
    return $false
  }
  return $true
}

function New-SessionToken($UserId) {
  $sessions = Get-Sessions | Where-Object { $_.userId -ne $UserId }
  $token = [guid]::NewGuid().ToString("N")
  $sessions += [ordered]@{
    token = $token
    userId = $UserId
    createdAt = [DateTime]::UtcNow.ToString("o")
  }
  Save-Sessions $sessions
  return $token
}

function Remove-SessionToken([string]$Token) {
  if (-not $Token) { return }
  $sessions = Get-Sessions | Where-Object { $_.token -ne $Token }
  Save-Sessions $sessions
}

function Get-HeuristicScore($Reflection) {
  $text = [string]$Reflection.content
  $cjk = ([regex]::Matches($text, '[\u4e00-\u9fff]')).Count
  $words = ([regex]::Matches(($text -replace '[\u4e00-\u9fff]', ' '), '[A-Za-z0-9_]+')).Count
  $wordCount = $cjk + $words

  $lengthScore = 8
  if ($wordCount -ge 80) { $lengthScore = 18 }
  if ($wordCount -ge 140) { $lengthScore = 25 }
  if ($wordCount -ge 220) { $lengthScore = 30 }

  $keywords = @($Reflection.nodeName, $Reflection.simName, $Reflection.nodeDescription, "实验", "知识点", "现象", "原因", "分析", "过程", "结论") |
    Where-Object { $_ } |
    ForEach-Object { ($_ -replace '[，。；：、“”‘’（）()【】《》,.;:!?/\r\n\t]', ' ') } |
    ForEach-Object { $_.Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries) } |
    Where-Object { $_.Length -ge 2 -and $_.Length -le 18 } |
    Select-Object -Unique

  $matchCount = 0
  foreach ($keyword in $keywords) {
    if ($text.Contains($keyword)) { $matchCount++ }
  }

  $relevanceScore = [Math]::Min(35, [Math]::Round(10 + ($matchCount * 2.2)))
  $understandingScore = [Math]::Min(35, [Math]::Round(10 + ($matchCount * 2.1)))
  $totalScore = [Math]::Min(100, $lengthScore + $relevanceScore + $understandingScore)

  return [ordered]@{
    totalScore = $totalScore
    lengthScore = $lengthScore
    relevanceScore = $relevanceScore
    understandingScore = $understandingScore
    feedback = "基于后端规则评分：字数 $wordCount，检测到 $matchCount 个与实验相关的关键词。"
    source = "heuristic"
    wordCount = $wordCount
  }
}

function Try-ParseJsonFromText([string]$Text) {
  if (-not $Text) { return $null }
  $match = [regex]::Match($Text, '\{[\s\S]*\}')
  if (-not $match.Success) { return $null }
  try {
    return $match.Value | ConvertFrom-Json -Depth 50
  } catch {
    return $null
  }
}

function Invoke-AIChat($Messages) {
  $config = Get-AIConfig
  if (-not $config.baseUrl -or -not $config.model -or -not $config.apiKey) {
    throw "教师端尚未配置 AI 接口。"
  }

  $payload = @{
    model = $config.model
    messages = $Messages
    temperature = 0.2
  } | ConvertTo-Json -Depth 50

  $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post, (Normalize-AIEndpoint $config.baseUrl))
  $request.Headers.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new("Bearer", $config.apiKey)
  $request.Content = [System.Net.Http.StringContent]::new($payload, $script:JsonEncoding, "application/json")

  $response = $script:HttpClient.SendAsync($request).GetAwaiter().GetResult()
  $text = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  if (-not $response.IsSuccessStatusCode) {
    throw "AI 接口调用失败（$([int]$response.StatusCode)）：$($text.Substring(0, [Math]::Min(220, $text.Length)))"
  }

  $data = $text | ConvertFrom-Json -Depth 100
  $content = $data.choices[0].message.content
  if (-not $content) {
    throw "AI 接口返回内容为空。"
  }

  return [ordered]@{
    model = $config.model
    content = [string]$content
  }
}

function Score-ReflectionRecord($Reflection) {
  $heuristic = Get-HeuristicScore $Reflection
  $config = Get-AIConfig
  if (-not $config.baseUrl -or -not $config.model -or -not $config.apiKey) {
    return $heuristic
  }

  $prompt = @"
请你作为《高电压技术》课程教师，对学生虚拟仿真实验心得进行评分。

评分维度：
1. 字数与完整度，0-30 分
2. 与对应实验和知识点的贴切程度，0-35 分
3. 对知识点理解程度，0-35 分

请严格返回 JSON，不要输出 JSON 之外的文字：
{
  "lengthScore": 0,
  "relevanceScore": 0,
  "understandingScore": 0,
  "totalScore": 0,
  "feedback": "不超过120字的评语"
}

知识点：$($Reflection.nodeName)
实验名称：$($Reflection.simName)
知识点说明：$($Reflection.nodeDescription)
学生心得：
$($Reflection.content)
"@

  try {
    $result = Invoke-AIChat @(
      @{ role = "system"; content = "你是一名严谨的高电压技术课程教师，擅长对实验心得进行结构化评分。" },
      @{ role = "user"; content = $prompt }
    )
    $parsed = Try-ParseJsonFromText $result.content
    if (-not $parsed) { return $heuristic }
    return [ordered]@{
      totalScore = [Math]::Min(100, [Math]::Max(0, [int]$parsed.totalScore))
      lengthScore = [Math]::Min(30, [Math]::Max(0, [int]$parsed.lengthScore))
      relevanceScore = [Math]::Min(35, [Math]::Max(0, [int]$parsed.relevanceScore))
      understandingScore = [Math]::Min(35, [Math]::Max(0, [int]$parsed.understandingScore))
      feedback = [string]$parsed.feedback
      source = "ai:$($result.model)"
      wordCount = $heuristic.wordCount
    }
  } catch {
    return $heuristic
  }
}

function Get-BootstrapPayload($AuthState) {
  $config = Get-AIConfig
  $user = Sanitize-User $AuthState.user
  $reflections = @()
  $launches = @()

  if ($AuthState.user) {
    $allReflections = Get-Reflections
    if ($AuthState.user.role -eq "teacher") {
      $reflections = @($allReflections)
    } else {
      $reflections = @($allReflections | Where-Object { $_.userId -eq $AuthState.user.id })
      $launches = @(Get-Launches | Where-Object { $_.userId -eq $AuthState.user.id })
    }
  }

  return [ordered]@{
    user = $user
    reflections = $reflections
    launches = $launches
    aiConfig = [ordered]@{
      configured = [bool]($config.baseUrl -and $config.model -and $config.apiKey)
      baseUrl = $config.baseUrl
      model = $config.model
      canEdit = [bool]($AuthState.user -and $AuthState.user.role -eq "teacher")
    }
  }
}

function Build-CsvResponse($Records) {
  $rows = @('"班级","学号","姓名","知识点","实验","提交时间","字数","总分","字数与完整度","贴切程度","理解程度","评语"')
  foreach ($item in $Records) {
    $values = @(
      $item.className, $item.studentId, $item.studentName, $item.nodeName, $item.simName, $item.createdAt,
      $item.score.wordCount, $item.score.totalScore, $item.score.lengthScore, $item.score.relevanceScore, $item.score.understandingScore, $item.score.feedback
    ) | ForEach-Object {
      '"' + ([string]$_).Replace('"', '""') + '"'
    }
    $rows += ($values -join ",")
  }
  return [string]::Join("`r`n", $rows)
}

function Handle-ApiRequest($Context) {
  $request = $Context.Request
  $path = $request.Url.AbsolutePath.TrimEnd('/')
  if (-not $path) { $path = "/" }
  $method = $request.HttpMethod.ToUpperInvariant()
  $auth = Get-AuthState $request

  if ($method -eq "GET" -and $path -eq "/api/health") {
    Write-JsonResponse $Context 200 @{ ok = $true; time = [DateTime]::UtcNow.ToString("o") }
    return
  }

  if ($method -eq "GET" -and $path -eq "/api/bootstrap") {
    Write-JsonResponse $Context 200 (Get-BootstrapPayload $auth)
    return
  }

  if ($method -eq "POST" -and $path -eq "/api/auth/login") {
    $body = Read-RequestJson $request
    $role = [string]$body.role
    $username = [string]$body.username
    $password = [string]$body.password
    $user = Get-Users | Where-Object { $_.role -eq $role -and $_.username -eq $username } | Select-Object -First 1
    if (-not (Verify-Password $user $password)) {
      Fail-Json $Context 401 "用户名、密码或角色不正确。"
      return
    }
    $token = New-SessionToken $user.id
    Write-JsonResponse $Context 200 @{ token = $token; user = (Sanitize-User $user) }
    return
  }

  if ($method -eq "POST" -and $path -eq "/api/auth/register") {
    $body = Read-RequestJson $request
    $role = [string]$body.role
    $username = ([string]$body.username).Trim()
    $password = ([string]$body.password).Trim()
    $name = ([string]$body.name).Trim()
    $className = ([string]$body.className).Trim()
    $studentId = ([string]$body.studentId).Trim()
    if (-not $username -or -not $password -or -not $name) {
      Fail-Json $Context 400 "请完整填写注册信息。"
      return
    }
    if ($role -eq "student" -and ((-not $className) -or (-not $studentId))) {
      Fail-Json $Context 400 "学生注册时必须填写班级和学号。"
      return
    }
    $users = Get-Users
    if ($users | Where-Object { $_.role -eq $role -and $_.username -eq $username }) {
      Fail-Json $Context 409 "该角色下用户名已存在。"
      return
    }
    $newUser = New-UserRecord $role $username $password $name $className $studentId
    $users += $newUser
    Save-Users $users
    $token = New-SessionToken $newUser.id
    Write-JsonResponse $Context 201 @{ token = $token; user = (Sanitize-User $newUser) }
    return
  }

  if ($method -eq "POST" -and $path -eq "/api/auth/logout") {
    Remove-SessionToken $auth.token
    Write-JsonResponse $Context 200 @{ ok = $true }
    return
  }

  if ($method -eq "GET" -and $path -eq "/api/config/ai") {
    $config = Get-AIConfig
    Write-JsonResponse $Context 200 @{
      configured = [bool]($config.baseUrl -and $config.model -and $config.apiKey)
      baseUrl = $config.baseUrl
      model = $config.model
      canEdit = [bool]($auth.user -and $auth.user.role -eq "teacher")
    }
    return
  }

  if ($method -eq "PUT" -and $path -eq "/api/config/ai") {
    if (-not (Ensure-Role $Context $auth @("teacher"))) { return }
    $body = Read-RequestJson $request
    $config = [ordered]@{
      baseUrl = Normalize-AIEndpoint ([string]$body.baseUrl)
      model = ([string]$body.model).Trim()
      apiKey = ([string]$body.apiKey).Trim()
      updatedAt = [DateTime]::UtcNow.ToString("o")
      updatedBy = $auth.user.id
    }
    Save-AIConfig $config
    Write-JsonResponse $Context 200 @{
      configured = [bool]($config.baseUrl -and $config.model -and $config.apiKey)
      baseUrl = $config.baseUrl
      model = $config.model
      canEdit = $true
    }
    return
  }

  if ($method -eq "POST" -and $path -eq "/api/launches") {
    if (-not (Ensure-Role $Context $auth @("student"))) { return }
    $body = Read-RequestJson $request
    $launches = Get-Launches | Where-Object { -not (($_.userId -eq $auth.user.id) -and ($_.nodeId -eq $body.nodeId) -and ($_.simUrl -eq $body.simUrl)) }
    $launches += [ordered]@{
      id = New-Id "launch"
      userId = $auth.user.id
      nodeId = [string]$body.nodeId
      nodeName = [string]$body.nodeName
      simUrl = [string]$body.simUrl
      simName = [string]$body.simName
      openedAt = [DateTime]::UtcNow.ToString("o")
    }
    Save-Launches $launches
    Write-JsonResponse $Context 201 @{ ok = $true; launches = @($launches | Where-Object { $_.userId -eq $auth.user.id }) }
    return
  }

  if ($method -eq "POST" -and $path -eq "/api/reflections") {
    if (-not (Ensure-Role $Context $auth @("student"))) { return }
    $body = Read-RequestJson $request
    $reflection = [ordered]@{
      id = New-Id "reflection"
      userId = $auth.user.id
      studentName = $auth.user.name
      className = $auth.user.className
      studentId = $auth.user.studentId
      nodeId = [string]$body.nodeId
      nodeName = [string]$body.nodeName
      nodeDescription = [string]$body.nodeDescription
      simName = [string]$body.simName
      simUrl = [string]$body.simUrl
      content = [string]$body.content
      createdAt = [DateTime]::UtcNow.ToString("o")
      score = $null
    }
    $reflections = Get-Reflections
    $reflections = @($reflection) + $reflections
    Save-Reflections $reflections
    Write-JsonResponse $Context 201 $reflection
    return
  }

  if ($method -eq "POST" -and $path -match '^/api/reflections/([^/]+)/score$') {
    if (-not (Ensure-Role $Context $auth @("teacher"))) { return }
    $reflectionId = $Matches[1]
    $reflections = Get-Reflections
    $target = $reflections | Where-Object { $_.id -eq $reflectionId } | Select-Object -First 1
    if (-not $target) {
      Fail-Json $Context 404 "未找到对应心得。"
      return
    }
    $score = Score-ReflectionRecord $target
    $target.score = [ordered]@{
      totalScore = $score.totalScore
      lengthScore = $score.lengthScore
      relevanceScore = $score.relevanceScore
      understandingScore = $score.understandingScore
      feedback = $score.feedback
      source = $score.source
      wordCount = $score.wordCount
      scoredAt = [DateTime]::UtcNow.ToString("o")
    }
    Save-Reflections $reflections
    Write-JsonResponse $Context 200 $target
    return
  }

  if ($method -eq "POST" -and $path -eq "/api/reflections/score-pending") {
    if (-not (Ensure-Role $Context $auth @("teacher"))) { return }
    $body = Read-RequestJson $request
    $nodeId = [string]$body.nodeId
    $reflections = Get-Reflections
    $targets = @($reflections | Where-Object { -not $_.score })
    if ($nodeId) {
      $targets = @($targets | Where-Object { $_.nodeId -eq $nodeId })
    }
    foreach ($item in $targets) {
      $score = Score-ReflectionRecord $item
      $item.score = [ordered]@{
        totalScore = $score.totalScore
        lengthScore = $score.lengthScore
        relevanceScore = $score.relevanceScore
        understandingScore = $score.understandingScore
        feedback = $score.feedback
        source = $score.source
        wordCount = $score.wordCount
        scoredAt = [DateTime]::UtcNow.ToString("o")
      }
    }
    Save-Reflections $reflections
    Write-JsonResponse $Context 200 @{ updated = $targets.Count; reflections = $reflections }
    return
  }

  if ($method -eq "GET" -and $path -eq "/api/reports/scores") {
    if (-not (Ensure-Role $Context $auth @("teacher"))) { return }
    $nodeId = [string]$request.QueryString["nodeId"]
    $records = Get-Reflections | Where-Object { $_.score }
    if ($nodeId) {
      $records = @($records | Where-Object { $_.nodeId -eq $nodeId })
    }
    $csv = Build-CsvResponse @($records)
    Write-TextResponse $Context 200 ("`uFEFF" + $csv) "text/csv; charset=utf-8"
    return
  }

  if ($method -eq "DELETE" -and $path -eq "/api/students/data") {
    if (-not (Ensure-Role $Context $auth @("teacher"))) { return }
    $users = @(Get-Users | Where-Object { $_.role -ne "student" })
    $sessions = @(Get-Sessions | Where-Object { $_.userId -in ($users.id) })
    Save-Users $users
    Save-Sessions $sessions
    Save-Reflections @()
    Save-Launches @()
    Write-JsonResponse $Context 200 @{ ok = $true }
    return
  }

  if ($method -eq "POST" -and $path -eq "/api/ai/chat") {
    if (-not (Ensure-Role $Context $auth @("teacher", "student"))) { return }
    $body = Read-RequestJson $request
    try {
      $messages = @(
        @{ role = "system"; content = "你是《高电压技术》课程 AI 助教。请用清晰、准确、适合高校学生理解的中文回答。" }
      )
      if ($body.nodeContext) {
        $messages += @{ role = "system"; content = "当前知识点：$($body.nodeContext.name)`n知识点说明：$($body.nodeContext.description)`n教学目标：$($body.nodeContext.objective)" }
      }
      foreach ($msg in @($body.messages)) {
        $messages += @{ role = [string]$msg.role; content = [string]$msg.content }
      }
      $result = Invoke-AIChat $messages
      Write-JsonResponse $Context 200 @{ reply = $result.content; model = $result.model }
    } catch {
      Fail-Json $Context 500 "AI 对话失败。" $_.Exception.Message
    }
    return
  }

  Fail-Json $Context 404 "未找到接口。"
}

function Get-ContentType([string]$Path) {
  switch ([System.IO.Path]::GetExtension($Path).ToLowerInvariant()) {
    ".html" { return "text/html; charset=utf-8" }
    ".css" { return "text/css; charset=utf-8" }
    ".js" { return "application/javascript; charset=utf-8" }
    ".json" { return "application/json; charset=utf-8" }
    ".jpg" { return "image/jpeg" }
    ".jpeg" { return "image/jpeg" }
    ".png" { return "image/png" }
    ".gif" { return "image/gif" }
    ".svg" { return "image/svg+xml" }
    ".pdf" { return "application/pdf" }
    ".ppt" { return "application/vnd.ms-powerpoint" }
    ".pptx" { return "application/vnd.openxmlformats-officedocument.presentationml.presentation" }
    default { return "application/octet-stream" }
  }
}

function Handle-StaticRequest($Context) {
  $requestPath = [System.Uri]::UnescapeDataString($Context.Request.Url.AbsolutePath.TrimStart('/'))
  if (-not $requestPath) { $requestPath = "index.html" }
  $candidate = [System.IO.Path]::GetFullPath((Join-Path $script:RootPath $requestPath))
  if (-not $candidate.StartsWith($script:RootPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    Write-TextResponse $Context 403 "禁止访问。"
    return
  }
  if ((-not (Test-Path -LiteralPath $candidate)) -or (Get-Item -LiteralPath $candidate).PSIsContainer) {
    $candidate = Join-Path $script:RootPath "index.html"
  }
  $bytes = [System.IO.File]::ReadAllBytes($candidate)
  Write-ResponseBytes $Context.Response 200 $bytes (Get-ContentType $candidate)
}

Ensure-SeedData

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://*:$Port/")
$listener.Start()
Write-Host "HV Sim server running at http://localhost:$Port/ serving $script:RootPath"

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    try {
      if ($context.Request.HttpMethod -eq "OPTIONS") {
        $context.Response.StatusCode = 204
        $context.Response.OutputStream.Close()
        continue
      }
      if ($context.Request.Url.AbsolutePath.StartsWith("/api/")) {
        Handle-ApiRequest $context
      } else {
        Handle-StaticRequest $context
      }
    } catch {
      Fail-Json $context 500 "服务器内部错误。" $_.Exception.Message
    }
  }
} finally {
  if ($listener.IsListening) { $listener.Stop() }
  $listener.Close()
  $script:HttpClient.Dispose()
}
