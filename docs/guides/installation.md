# Helix MCP 安装指南

本文说明如何安装 Helix MCP（含 helixd / Rust Credential Broker Daemon、ssh-mcp、browser-mcp 与独立的 http-mcp）。支持三种方式：

- **方式 A：npm 一键安装（推荐）** —— `npm install -g helix-ssh-mcp`，平台二进制自动安装，无需 Rust 工具链或本地编译。
- **方式 B：源码全量安装** —— 需要 Node.js 20+、npm、ssh、scp，以及 Rust 工具链（cargo）。
- **方式 C：release 二进制安装（离线）** —— 先把 helixd（Rust daemon）编译一次并保存为 release exe，之后安装无需 Rust 工具链，直接复用预编译二进制。

## 前置条件

- Node.js 20+：运行 MCP 服务端（三种方式都需要）
- npm：安装依赖（三种方式都需要）
- ssh / scp（OpenSSH 客户端）：SSH / SCP 传输（三种方式都需要）
- cargo（Rust 工具链）：编译 helixd（仅方式 B 需要）
- PowerShell 5.1+（Windows）：安装脚本 / 凭据录入（方式 B、C 需要）

## 方式 A：npm 一键安装（推荐）

适用于 Windows 10/11 x64 与 Linux x64（glibc ≥ 2.35）。首次安装会从 npm registry 下载
`helix-ssh-mcp` 及对应平台二进制包（`helixd-win32-x64` / `helixd-linux-x64-gnu`）。

```bash
npm install -g helix-ssh-mcp
helix-ssh-mcp install
```

`install` 会：

1. 在配置目录创建默认 `ssh-mcp.json`（Harness 设置，已存在则保留）；
2. 把包内的 `HELIX_AI_GUIDE.md` 写到配置目录，供 AI 通过 `helix_help` 的 `localGuide` 读取；
3. 向用户级 `~/.claude/CLAUDE.md` 写入带 `<!-- helix-ssh:start -->` / `<!-- helix-ssh:end -->` 标记的引用段（已有内容保留，重复执行只更新该段）；
4. 用 `claude mcp add helix-ssh --scope user` 注册 Claude Code；
5. 检测到 `codex` 时执行 `codex mcp add helix-ssh` 写入 Codex 用户配置；缺少某个客户端时打印对应手动命令。

完成后重启 Claude Code / Codex，让 AI 先调用 `helix_help` 再操作主机。

离线单文件安装：`npm install -g --omit=optional ./helix-ssh-mcp-0.5.2.tgz`。该 tarball 同时携带
`platform/win32-x64/helixd.exe` 与 `platform/linux-x64/helixd`，不依赖 registry 平台包。

安装后：

- `helix-ssh-mcp` 命令在 PATH 中；MCP 客户端无需再指定 Node 路径。
- Daemon 二进制位于全局 `node_modules` 下，由 `helix-ssh-mcp` 自动解析。
- 配置路径不变：Windows `%APPDATA%\Helix\ssh-mcp.json`，Linux `~/.config/helix/ssh-mcp.json`。

卸载必须先停止 daemon，再删除包（Windows 上运行中的 exe 无法被替换/删除）：

```bash
helix-ssh-mcp uninstall --purge         # 停 daemon；--purge 同时删除配置与 HELIX_AI_GUIDE.md
claude mcp remove helix-ssh
npm uninstall -g helix-ssh-mcp helixd-win32-x64   # Linux 换成 helixd-linux-x64-gnu
```

更新：`npm install -g helix-ssh-mcp@latest`，然后重启 MCP 客户端。

Linux/macOS 目标主机还需要：SSH 服务端（openssh-server），需要 sudo 时给本机用户相应权限。

## 方式 B：源码全量安装

Windows：

```powershell
git clone https://github.com/UIU8848UJU/Helix.git
cd Helix
.\scripts\install.ps1
```

Linux/macOS：

```bash
git clone https://github.com/UIU8848UJU/Helix.git
cd Helix
./scripts/install.sh
```

脚本依次执行：安装 npm 依赖 → 类型检查 → 单元测试 → 构建 TS → 编译 helixd（仅 Windows 脚本）→ 生成配置与 AI 指南 → 输出 MCP 客户端 JSON，并按需注册到 Claude/Codex（`register-mcp.ps1`）。

> 注：`install.sh`（Linux/macOS）使用系统 ssh/scp 的 openssh 认证路径，不编译 helixd；helixd（密码凭据 / SFTP）仅在认证类型为 `windows-credential` 的主机上使用，目前面向 Windows 本机。

## 方式 C：使用预编译 release 二进制（离线）

### 1) 首次构建并保存 release exe

在有 Rust 工具链的机器上执行一次：

```powershell
.\scripts\build-broker-release.ps1
```

产物保存在 `dist\helixd.exe`（`dist/` 已加入 `.gitignore`，不会提交到仓库），并打印 SHA-256 便于校验。可把该 exe 拷贝/分发到目标机器。

### 2) 用预编译二进制安装（无需 cargo）

```powershell
.\scripts\install.ps1 -BrokerBinary .\dist\helixd.exe
```

安装脚本会跳过 `cargo test` / `cargo build`，把给定 exe 按 SHA-256 内容寻址复制到运行时目录 `%APPDATA%\Helix\bin\helixd-<sha16>.exe`，并写入 `ssh-mcp.json` 的 `settings.credentialBrokerPath`。

## 安装产物

| 产物 | 默认位置 |
| --- | --- |
| MCP 服务端入口 | `apps/ssh-mcp/build/index.js` |
| HTTP MCP 服务端入口 | `apps/http-mcp/build/index.js` |
| SSH 配置 | `%APPDATA%\Helix\ssh-mcp.json`（Windows）/ `~/.config/helix/ssh-mcp.json`（Linux/macOS） |
| Daemon (helixd) | `%APPDATA%\Helix\bin\helixd-<sha16>.exe` |
| AI 操作指南 | `%APPDATA%\Helix\HELIX_AI_GUIDE.md` |
| 凭据管理脚本 | `%APPDATA%\Helix\helix-admin.ps1` |
| 浏览器 MCP 配置 | `%APPDATA%\Helix\browser-mcp.json` |
| HTTP MCP 配置 | `%APPDATA%\Helix\http-mcp.json`（可用 `HELIX_HTTP_CONFIG` 覆盖） |

方式 A（npm）的入口是全局 `helix-ssh-mcp` 可执行文件，daemon 随平台包安装在全局
`node_modules` 内，不写入上表的 `helixd-<sha16>.exe` 路径。

## MCP 客户端注册

安装脚本末尾会输出 `mcpServers` JSON（`helix-ssh` + `helix-browser`）；`http-mcp` 可按需以 `node apps/http-mcp/build/index.js` 注册，也可用 `register-mcp.ps1` 自动注册已有服务：

```powershell
.\scripts\register-mcp.ps1 -Client Auto
```

卸载：`unregister-mcp.ps1 -IncludeBrowser`。

## 平台支持矩阵

| 方向 | 认证 | 命令执行 | 文件传输 |
| --- | --- | --- | --- |
| Windows → Linux | openssh（密钥）/ windows-credential（密码，经 helixd） | ✅ | ✅ SCP / SFTP |
| Linux/macOS → Linux | openssh（密钥 / Agent） | ✅ | ✅ SCP |
| Windows → Windows | windows-credential（密码，经 helixd SFTP） | ✅（PowerShell） | ✅ SFTP |

### SSH backend 兼容性

主机可选配置 `sshBackend`：`auto`（默认）、`libssh2` 或 `openssh`。`auto` 保持旧的认证路由；当 `libssh2` 仅在握手算法阶段失败且主机配置了 `identityFile` 时，普通命令、PTY、job 和 SCP 会自动回退到本机 OpenSSH。认证失败、权限失败和网络失败不会触发回退。显式 `sshBackend="openssh"` 使用 OpenSSH key/agent；若同时保留 `windows-credential`，必须配置 `identityFile`（不要将密码写入命令行）。

持久 `terminal_*` 当前仍要求 `libssh2` backend；OpenSSH backend 在实现独立的 PTY/session registry 前不能用于持久 terminal。

密钥协商边界（Windows/Linux 的 libssh2 均使用 OpenSSL 后端）：支持 `curve25519-sha256`、`curve25519-sha256@libssh.org`、`ecdh-sha2-nistp256/384/521`、DH group-exchange/group14/group16/group18（含 legacy sha1 回退）；主机密钥与公钥认证支持 `ssh-ed25519`、ECDSA、`rsa-sha2-256/512`、`ssh-rsa`；不提供后量子混合 KEX（`sntrup761x25519*`、`mlkem768x25519*`）、UMAC 与 DSA。

**win→win 命令执行已支持（PowerShell）。** 对 `os: windows` 的主机，`ssh_exec` / `ssh_check` / `environment_probe` 会生成 PowerShell 脚本，并用 `-EncodedCommand`（UTF-16LE Base64）整体传参，避免命令行引号转义问题：脚本以 UTF-8 输出、`Set-Location -LiteralPath` 切换 cwd、`$env:` 注入环境变量、支持 `.` 点源 PowerShell 脚本，并按 `$LASTEXITCODE` / `$?` 返回退出码。`sudo_exec` 在 Windows 主机上暂不支持；`job_*` / `docker_*` / `compose_*` 仍生成 POSIX sh 脚本，仅适用于 unix 主机。win→win 的文件传输走 helixd 的 libssh2 SFTP，只要远端 Windows OpenSSH Server 启用 SFTP 子系统（默认开启）即可工作。

## 大文件传输

- **没有文件大小上限**：`ssh_upload` / `ssh_download` 使用 `scp`（openssh 认证）或 Broker SFTP（windows-credential 认证）流式拷贝；`maxOutputBytes` 只限制命令 stdout/stderr 的抓取，不影响传输字节。
- **超时**：默认 `defaultTimeoutSeconds = 60s`，大文件或慢网络建议显式传 `timeoutSeconds`（上限 3600）。超时会中断传输，目前没有断点续传和校验和验证。
- **目录**：`recursive=true` 支持整个目录。

## 升级与常见问题

- 升级：npm 方式是 `npm install -g helix-ssh-mcp@latest` 后重启客户端；脚本方式重新运行安装脚本即可。脚本保留已有 `ssh-mcp.json`，并以内容寻址文件名原子替换 helixd 二进制，运行中的旧 exe 不会被破坏。
- Windows 远端执行走 PowerShell（`-EncodedCommand`），`printf` 等 POSIX 命令不可用 → 见平台支持矩阵。
- 卸载后清理：npm 方式先执行 `helix-ssh-mcp uninstall`（可加 `--purge`），再 `npm uninstall -g`；脚本方式用 `unregister-mcp.ps1` 移除注册，`helix-admin.ps1` 可删除本机存储的凭据。
