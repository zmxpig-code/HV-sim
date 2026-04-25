# 高电压技术平台部署说明

## 1. 运行环境

- Node.js 16 或更高版本
- Linux、Windows 均可
- 建议使用 `Nginx + Node.js` 方式部署到服务器

## 2. 本地或服务器启动

### Linux

```bash
cd HV-sim
chmod +x start-server.sh
./start-server.sh
```

默认监听端口为 `8080`。如果要改端口：

```bash
PORT=9000 ./start-server.sh
```

### Windows

直接双击 `start-server.bat`，或在命令行执行：

```bat
node server.js --root . --port 8080
```

## 3. 豆包 / 火山方舟接口配置

建议使用管理员账号登录后，在页面的“AI答疑”窗口中填写。已审核通过的教师账号也可以配置：

- 接口地址：`https://ark.cn-beijing.volces.com/api/v3/chat/completions`
- 模型名称：填写您在火山方舟中创建的模型接入点，例如 `ep-xxxxxxxx`
- API Key：填写火山方舟控制台生成的 Key

保存后，配置会写入后端 `App_Data/ai-config.json`，学生端会自动复用，不需要重复配置。接口地址可填写 `https://ark.cn-beijing.volces.com/api/`，后端会自动归一化为 `/api/v3/chat/completions`。

初始账号：

- 管理员：`admin / 123456`
- 演示教师：`teacher / 123456`

新注册的教师或学生账号默认处于待审核状态。管理员可审核教师和学生账号；教师只能审核学生账号。

正式部署后请尽快修改默认管理员密码，或在 `App_Data/users.json` 中更换初始账号后重启服务。

## 4. 数据存储位置

系统运行后会在项目目录下使用 `App_Data` 保存数据：

- `users.json`：账号
- `sessions.json`：登录会话
- `reflections.json`：实验心得与评分
- `launches.json`：实验打开记录
- `quiz-attempts.json`：知识点客观题自测记录
- `ai-config.json`：教师端 AI 配置

部署时请保留该目录的写权限。

## 5.1 知识点客观题配置

可在 `Knowledge.json` 的知识点中增加 `quizzes`、`tests`、`quizDocs` 或 `测试题` 字段，格式与 `docs` 类似：

```json
"quizzes": [
  { "name": "汤逊理论自测", "url": "quizzes/汤逊理论自测.docx" }
]
```

目前支持 `.docx`、`.txt`、`.json` 客观题。Word 题目建议使用如下格式：

```text
1. 汤逊理论主要适用于哪类放电？
A. pd 值较小的辉光放电
B. 长间隙先导放电
C. 固体介质热击穿
D. 液体小桥击穿
答案：A
```

不定向选择题或多选题可写为 `答案：AB`，系统会用复选框展示，必须全选正确且不能多选才得分。判断题可写为 `答案：正确`、`答案：错误`、`答案：对`、`答案：错`、`答案：√` 或 `答案：×`。旧版 `.doc` 二进制文件请先在 Word 中另存为 `.docx`。

## 6. 服务器部署建议

### Linux + Nginx 反向代理

Node 服务监听 `8080` 后，推荐让 Nginx 把整个站点都反向代理到 Node：

```nginx
server {
    listen 80;
    server_name your-domain-or-ip;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

如果您已经用 Nginx 直接托管静态文件，也必须额外把 `/api/` 转发给 Node 后端，否则登录/注册会出现 Nginx 的 `404 Not Found` HTML 页面：

```nginx
server {
    listen 80;
    server_name your-domain-or-ip;

    root /path/to/HV-sim;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:8080/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 7. 更新知识图谱数据

如果修改了 `Knowledge.json`，请重新生成 `knowledge-data.js`：

```powershell
powershell -ExecutionPolicy Bypass -File .\build-data.ps1 -Source .\Knowledge.json -Destination .\knowledge-data.js
```

生成完成后重启服务或刷新页面即可。
