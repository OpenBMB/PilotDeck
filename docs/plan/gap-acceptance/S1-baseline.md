# S1 冻结执行基线

2026-10-21。源码为`git archive 2412469877d8862fc5ae963590dc50cdb81ba257`解包，独立根`/tmp/pilotdeck-gap-acceptance-20261021-E/source`，证据根相邻`evidence`，官方工具根相邻`tools`。原checkout的dirty lock/node_modules/shared dist未改。

Node `/opt/homebrew/opt/node@22/bin/node` =22.23.3；pnpm缓存入口`/Users/a1/.cache/node/corepack/v1/pnpm/10.32.1/bin/pnpm.cjs` =10.32.1。所有命令前缀`env -u NODE_OPTIONS PATH=/opt/homebrew/opt/node@22/bin:$PATH`，cwd使用上述独立source。

| 操作 | 命令 | 实际exit/工件 |
| --- | --- | --- |
| 冻结安装 | `node /Users/a1/.cache/node/corepack/v1/pnpm/10.32.1/bin/pnpm.cjs install --frozen-lockfile` | 0，S1-install.log；5.4s，无改lock/manifest |
| SDK编译 | `node node_modules/typescript/bin/tsc -p packages/sdk/tsconfig.json` | 0，S1-sdk-build.log；独立source/packages/sdk/dist |
| memory编译 | `node node_modules/typescript/bin/tsc -p src/context/memory/edgeclaw-memory-core/tsconfig.json` | 0，S1-memory-build.log；独立source内lib |
| ACP闭包编译 | `node node_modules/typescript/bin/tsc --target ES2022 --module NodeNext --moduleResolution NodeNext --strict --esModuleInterop --skipLibCheck --jsx react-jsx --types node --rootDir . --outDir .acceptance/build src/cli/pilotdeck-acp.ts` | 0，S1-acp-build.log；独立.acceptance/build |

各组同步：只将本组新增`tests/gap-acceptance/A-*`（对应B/C/D/E）及其明确拥有、因实际反例改动的生产文件，按相同相对路径复制到独立source；不要同步package.json、任何lock、node_modules、dist/lib。由原组维护自己文件，复制清单记录到本组S文档。C-provider-contract为E的显式共享输入，C写E只读。若涉及跨writer生产修改先直接交原owner。基线源码加本轮精确overlay是运行版本，不能称原commit零修改。

动态入口：`node --import tsx --test --test-timeout=60000 tests/gap-acceptance/<本组精确文件>.spec.ts`；定向strict入口：`node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext --moduleResolution NodeNext --esModuleInterop --jsx react-jsx --types node <本组精确文件>`。日志输出到相邻evidence的本组前缀文件，进程退出码由各组收取。不要调用原checkout的tsx/tsc，不在此重新安装依赖，不运行宽套。

官方工具单独package.json精确固定`@agentclientprotocol/sdk:2.0.0`、`@a2a-js/sdk:1.3.0`，首次独立安装exit0、S3-tools-install.log，生成自身lock；不加入生产依赖。SDK驱动互通不等于独立编辑器应用或真实provider认证。
