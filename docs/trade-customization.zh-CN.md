# NocoCRM 外贸定制版 · 部署与使用说明

本说明对应仓库 `github.com/tedyang12345/NocoCRM`，以及已构建好的容器镜像 `ghcr.io/tedyang12345/nococrm`。

## 一、交付现状

| 项目           | 内容                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| 定制仓库       | `github.com/tedyang12345/NocoCRM`                                                                              |
| 可直接部署分支 | `main`（已同步到最新上游并叠加外贸定制）                                                                       |
| 上游基线分支   | `trade-customization`（同一份定制内容，父提交为上游最新提交，便于向上游贡献）                                  |
| 容器镜像       | `ghcr.io/tedyang12345/nococrm:latest`、`ghcr.io/tedyang12345/nococrm:c1752f51a5f0f7afe47089210abc214d1969e348` |
| 镜像可见性     | 公开，可匿名拉取，无需登录                                                                                     |
| 镜像构建流程   | `.github/workflows/docker-publish-ghcr.yml`                                                                    |
| 一次构建结果   | Actions 记录 `Publish the image to GHCR` 成功，构建与推送步骤均 success                                        |

镜像名由仓库名自动小写化生成，即 `ghcr.io/tedyang12345/nococrm`。

## 二、部署

### 2.1 一键安装（推荐）

上游自带的安装脚本是单文件自包含的，下载后直接运行即可。默认端口 `13000`、默认只监听 `127.0.0.1`、数据目录 `~/.nococrm`、数据库 PostgreSQL 16。

```bash
curl -fsSL https://raw.githubusercontent.com/tedyang12345/NocoCRM/main/scripts/get-nococrm/install.sh -o /tmp/nococrm-install.sh
NOCOCRM_IMAGE=ghcr.io/tedyang12345/nococrm:latest sh /tmp/nococrm-install.sh --lang zh-CN
```

安装脚本会写 `~/.nococrm/compose.yml`、`~/.nococrm/.env`（自动生成密码，权限 600）、`~/.nococrm/config/config.yml`，启动 NocoCRM 与 PostgreSQL，并等待 `/api/healthz` 通过。`NOCOCRM_IMAGE` 会被写入 `.env`，之后 `docker compose up -d` 也一直用这个镜像。

常用选项：

| 选项                      | 作用                                                    |
| ------------------------- | ------------------------------------------------------- |
| `--port <端口>`           | 本机端口，默认 13000                                    |
| `--host <地址>`           | 端口发布地址，默认 `127.0.0.1`，填 `0.0.0.0` 供外部访问 |
| `--origin <地址>`         | 对外访问地址，如 `https://crm.example.com`              |
| `--lang zh-CN`            | 安装输出与默认界面语言为简体中文                        |
| `--sample-data`           | 首次启动时创建示例销售团队与数据                        |
| `--dry-run`               | 只显示将执行的操作                                      |
| `--uninstall` / `--purge` | 停止并删除容器（保留数据 / 连同数据与配置一起删除）     |

### 2.2 只拉镜像

```bash
docker pull ghcr.io/tedyang12345/nococrm:latest
```

镜像内只有代码与生产依赖：运行时配置挂在 `/app/config/config.yml`，持久化数据挂在 `/app/storage`。裸 `docker run` 还需自备 PostgreSQL 与配置文件，因此常规部署建议用 2.1 的安装脚本或下面的 compose。

### 2.3 手工 compose

安装脚本生成的 `~/.nococrm/compose.yml` 里，应用容器端口是 `${BIND}:${PORT}:13000`，镜像取自 `${NOCOCRM_IMAGE}`。要手工维护，把 `.env` 里的 `NOCOCRM_IMAGE` 指向本镜像，然后：

```bash
docker compose -f ~/.nococrm/compose.yml up -d
docker compose -f ~/.nococrm/compose.yml restart nococrm   # 改完 config/config.yml 后重启
```

## 三、外贸定制内容

定制遵循项目原有约定：数据模型由 `database/main/migrations/` 定义，页面由 `client/routes.ts` 声明，接口走 `server/routes/`，权限在 `server/providers/crm/resources.ts`，文案在 `client/locales/crm/`。

### 3.1 四个外贸业务对象

| 对象            | 表              | 单据编号        | 列表主列                                    | 状态维度                                          |
| --------------- | --------------- | --------------- | ------------------------------------------- | ------------------------------------------------- |
| 产品 Products   | `crmProducts`   | —               | 名称、SKU、单位、HS 编码、FOB 价、币种、MOQ | 启用 / 停用                                       |
| 报价 Quotations | `crmQuotations` | `QT` + 3 位流水 | 报价单号、客户、总金额、币种、状态、有效期  | 草稿 / 已发出 / 谈判中 / 已接受 / 已拒绝 / 已过期 |
| 订单 Orders     | `crmOrders`     | `PI` + 3 位流水 | 订单号、客户、总金额、币种、出运状态、ETD   | 生产 + 出运 + 报关三条独立状态                    |
| 收款 Payments   | `crmPayments`   | —               | 收款日期、订单、款项类型、金额、币种、状态  | 预期 / 已到账 / 已核销 / 失败                     |

### 3.2 外贸专属字段与选项

- **Incoterms 2020 全部 11 种**：EXW、FCA、FAS、FOB、CFR、CIF、CPT、CIP、DAP、DPU、DDP。
- **付款条件**按风险从低到高排列：TT 预付、TT 定金、即期 LC、远期 LC、DP、DA、OA、账期、其他。
- **运输方式**：海运、空运、快递、铁路、陆运、多式联运。
- **目标市场**（按买家销售区域而非办公室所在地）：北美、拉美、欧盟、英国、独联体、中东、非洲、南亚、东南亚、东亚、大洋洲、其他。
- **客户类型**：进口商、分销商、批发商、零售商、代理商、终端用户、OEM、其他。
- **询盘来源**：阿里国际、中国制造网、环球资源、展会、官网、社媒、转介绍、主动开发、其他。
- **决策角色**：决策人、影响人、把关人、使用人、财务、物流、其他。
- **样品阶段**：未开始、已索取、备样中、已寄样、已认可、已否决。
- **产品维度**：HS 编码、单位（件/套/双/箱/纸箱/袋/桶/卷/千克/吨/平方米/立方米）、包装方式（纸箱/木箱/托盘/袋/桶/柜/其他）、FOB 价与 CIF 价、MOQ、交期天数、装箱数量与体积、毛净重。
- **订单物流与资金**：订金比例与订金金额、已收金额、PI 号、合同日期、ETD/ETA、船名、提单号、箱号。
- **报价丢单原因**：价格、付款方式、交期、质量、被竞品拿到、无回复、其他。
- **收款**：款项类型（定金/尾款/全款/退款）、方式（TT/LC/DP/DA/OA/西联/PayPal/其他）、银行水单或信用证参考号。

### 3.3 服务端行为

- 单据号在首次保存时由服务端生成（报价 `QT`、订单 `PI`，3 位流水，只读字段）。
- 报价行项目按「数量 × 单价」重算金额，并汇总出小计与含运费、折扣的总金额；订单同理汇总总金额与已收金额，前端无法篡改。
- 订单一旦有收款记录，删除会被拒绝（返回 409）。
- 记录归属、创建人、时间戳由服务端写入，表单只读展示。

### 3.4 权限与入口

- 权限资源 `crm.trade`：支持查看 / 新增 / 编辑 / 删除，并可限定记录范围；页面授权 `page('crm-trade')` 与接口校验同一份权限。
- 左侧导航新增「外贸」入口（`/trade`），一页四个 Tab：产品、报价、订单、收款。
- 表单字段、列表列与选项全部由 `GET /api/trade/definitions` 下发，页面不硬编码，新增字段会在列表、表单、详情同时生效。

### 3.5 接口

`/api/trade/definitions`、`/api/trade/references`、`/api/trade/counts`，以及 `/api/trade/{对象}`、`/api/trade/{对象}/{id}`（GET / POST / PATCH / DELETE）。权限与服务端一致：无 `crm.trade` 查看权限的读者被拒，越权修改返回 403 / 409。

文案（对象名、字段名、选项标签、单据前缀说明）均已按 12 种语言补齐，其中简体中文与英文为完整翻译。

## 四、在 GitHub 上重新构建镜像

1. 打开仓库 Actions 页，选择 **Publish the image to GHCR**，点 **Run workflow**，分支选 `main`。
2. 或推送一个 `v*` 标签触发。
3. 构建成功后镜像同时打上 `latest` 与该次提交的 sha 两个标签。

仓库的 Actions 令牌默认权限原本是只读，为让流程能推送镜像，已调整为 **Read and write**（Settings → Actions → General → Workflow permissions）。

## 五、回退与后续维护

- **回退**：`main` 更新前的提交是 `2afd0dfa7b65ed1f91ab3ca532860a885d066b45`，需要时把分支指针移回该提交即可。
- **更新上游**：当前 fork 与上游已是分叉状态（上游领先 95 个提交），网页上的 Sync fork 无法直接用，需要本地 merge 后再推送。
- **镜像公开性**：当前镜像包是公开的，可匿名拉取；如需改为私有，在 GitHub 的 Packages 设置里调整该容器包的可见性。
- **升级应用**：改完 `~/.nococrm/config/config.yml` 后执行 `docker compose -f ~/.nococrm/compose.yml restart nococrm`；换镜像版本时把 `.env` 里的 `NOCOCRM_IMAGE` 改成新的标签再 `up -d`。

## 六、本次改动清单

- 新增：`server/providers/trade/schema.ts`、`server/providers/trade/service.ts`、`server/routes/trade.ts`、`server/routes/schemas/trade.ts`、`client/pages/crm-trade.tsx`、`database/main/migrations/202612280001_crm_trade_fields.ts`、`database/main/migrations/202612280002_crm_trade_objects.ts`、`.github/workflows/docker-publish-ghcr.yml`。
- 修改：`client/routes.ts`、`server/routes/crm-paths.ts`、`server/routes/crm.ts`、`server/providers/crm/resources.ts`、`server/providers/crm/authorization.ts`、`client/locales/crm/*`（12 种语言）。
- 质量校验：`tsc -b`（typecheck）、`oxlint` + `lint-ui`、`prettier --check` 全部通过；镜像构建与推送已在 GitHub Actions 上跑通。
