# MoneyMate — thiết kế hệ thống, ERD và data flow

Đối chiếu mã nguồn ngày **02/11/2026**, migrations **0000–0010**, models, services/repositories và frontend. Tài liệu mô tả **hiện trạng đã có trong repo**, không phải thiết kế LLM tương lai. Không đọc dữ liệu tài khoản thật, file .env hay catalog của Supabase trong lần tổng hợp này; schema thực tế của môi trường triển khai vẫn cần kiểm tra drift riêng khi cần.

[Mở bộ sơ đồ nền trắng](diagrams/index.html) · [Từ điển từng bảng/cột/PK/FK/index/CHECK](database-reference.md) · [API](api.md) · [Telegram](telegram.md) · [Hiệu năng](performance.md)

## 1. Phạm vi và các hệ thống con

| Thành phần               | Trách nhiệm                                                                 | Dữ liệu được giữ                                      | Không thực hiện                                                            |
| ------------------------ | --------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------- |
| MoneyMate-fe             | React Native/Expo Router; màn hình, Atomic Design, form, biểu đồ và gọi API | Form state, phiên SDK và cache tháng trong bộ nhớ     | Không truy cập DB trực tiếp; không quyết định chủ sở hữu từ input          |
| MoneyMate-be             | Express; Better Auth; CRUD, báo cáo, Telegram và quy tắc tài chính          | PostgreSQL qua Drizzle; inbox/outbox bền vững         | Không tin validation frontend hoặc intent AI như dữ liệu đã hợp lệ         |
| MoneyMate-ai             | HTTP /interpret, hiểu câu theo luật tiếng Việt/Anh và trả intent            | Request/biến xử lý trong tiến trình; chưa có DB riêng | Chưa LLM, chưa agent/tool calling; không tự đọc/ghi DB                     |
| PostgreSQL trên Supabase | Lưu trữ và ràng buộc quan hệ                                                | 19 bảng ứng dụng                                      | Không phải Firebase/document DB; app không dùng Supabase Auth để đăng nhập |
| Telegram                 | Kênh giao tiếp ngoài app                                                    | Chat do nền tảng Telegram quản lý                     | Không dùng Telegram username làm bằng chứng quyền sở hữu MoneyMate         |

![System context](diagrams/current/system-context.svg)

Frontend trợ lý hiện dùng tính toán/quy tắc thống kê; không nên hiểu sự tồn tại của folder AI là đã có chatbot LLM xuyên toàn ứng dụng. Chưa có push/WebSocket đồng bộ từ Telegram sang app, SQLite offline, vector database, Redis queue hay cơ chế tỷ giá đa tiền tệ trong mã hiện tại.

## 2. Danh sách dữ liệu và ERD

Có **19 bảng**, chia thành ba nhóm, cùng dùng một bảng users:

| Nhóm            | Bảng                                                                                                                                  | Vai trò                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Lõi tài khoản   | users                                                                                                                                 | Định danh, email, timezone, hồ sơ, avatar                |
| Tài chính (7)   | asset_accounts, categories, monthly_category_plans, transactions, transaction_allocations, transfers, asset_adjustments               | Tài sản mở đầu, kế hoạch, thu/chi thực tế và biến động   |
| Better Auth (3) | auth_accounts, auth_sessions, auth_verifications                                                                                      | Credential/provider, phiên và cấu trúc xác minh          |
| Legacy (1)      | sessions                                                                                                                              | Schema phiên cũ còn giữ, không dùng để xác thực hiện tại |
| Telegram (7)    | telegram_links, telegram_link_requests, telegram_conversations, telegram_actions, telegram_inbox, telegram_outbox, telegram_bot_state | Danh tính, flow hỏi đáp, đề xuất, queue và cursor        |

![Quan hệ tổng thể](diagrams/current/erd-overview.svg)

Đọc chi tiết qua [ERD tài chính](diagrams/current/erd-finance.svg), [ERD auth](diagrams/current/erd-auth.svg), [ERD Telegram](diagrams/current/erd-telegram.svg). Nguồn Mermaid có cardinality và mọi cột: [toàn bộ](diagrams/current/erd-all.mmd), [finance](diagrams/current/erd-finance.mmd), [auth](diagrams/current/erd-auth.mmd), [Telegram](diagrams/current/erd-telegram.mmd). SVG ghi FK tại chân bảng để tránh đường nối cắt qua danh sách thuộc tính.

### Quan hệ chính và cardinality

- users 1 → 0..N với tài sản, danh mục, kế hoạch, giao dịch, allocations, chuyển tiền, điều chỉnh, auth accounts/sessions và phiên legacy. Queue có user_id nullable nên một row có thể chưa xác định được user.
- users 1 → 0..1 telegram_links và 1 → 0..1 telegram_link_requests nhờ unique user_id. Liên kết hiện tại còn unique telegram_user_id và chat_id toàn bảng; việc thêm bot_id không tự biến các unique này thành unique ghép theo bot.
- categories 1 → 0..N transactions/plans qua FK ghép **(user_id, category_id, kind)** → categories(user_id, id, kind). Nó bảo vệ đồng thời chủ sở hữu và loại thu/chi, không chỉ kiểm tra category_id tồn tại.
- transactions N ↔ N asset_accounts qua transaction_allocations; mỗi allocation có đúng một transaction và một asset. Các FK ghép bao gồm user_id.
- transfers có hai FK khác vai trò tới asset_accounts: nguồn và đích. asset_adjustments có FK tới một asset.
- telegram_links 1 → 0..1 conversation (link_id vừa PK vừa FK), 1 → 0..N actions. Thu hồi liên kết cascade xóa draft/action của liên kết.
- auth_verifications và telegram_bot_state không có FK tới users. bot_id/source_key/guardLinkId có quan hệ logic trong code, không phải tất cả đều là FK.

## 3. Dữ liệu gốc, dữ liệu tính toán và quy tắc tiền

| Dữ liệu                         | Nguồn lưu bền vững                       | Cách sử dụng                                                 |
| ------------------------------- | ---------------------------------------- | ------------------------------------------------------------ |
| Số dư mở đầu                    | asset_accounts.opening_value/opening_at  | Mốc bắt đầu tài sản                                          |
| Thu/chi thực tế                 | transactions + transaction_allocations   | Một transaction phân bổ vào nhiều nguồn nếu cần              |
| Planned tháng                   | monthly_category_plans.planned_amount    | Một plan chưa xóa cho user/category/month                    |
| Actual tháng                    | Không có cột/bảng riêng                  | SUM transactions theo category/kind và cửa sổ tháng timezone |
| currentBalance                  | Không lưu trong asset_accounts           | Tính từ opening và các movement đến thời điểm đọc            |
| remaining, growth, chart series | Không có bảng báo cáo riêng              | Service dựng từ tập SQL aggregates                           |
| Hội thoại chưa hoàn tất         | telegram_conversations.intent + awaiting | Nhớ trường đang hỏi, TTL 10 phút                             |
| Mutation chờ xác nhận           | telegram_actions.operation               | Đề xuất có thể hết hạn/cancel; chưa phải transaction đã lưu  |

**Số dư tài sản A tại t:** opening(A) + tổng phân bổ thu − tổng phân bổ chi + chuyển vào − chuyển ra + điều chỉnh; chỉ cộng các mốc đã hiệu lực, bản ghi chưa bị xóa theo logic truy vấn. Không cộng opening trước opening_at. Không lấy tổng một trang giao dịch để suy ra số dư.

**Actual danh mục/tháng:** tổng amount của transactions chưa xóa đúng danh mục trong cửa sổ tháng theo timezone. Tính một transaction một lần, không JOIN allocations rồi cộng amount lặp theo số nguồn. Chuyển tiền và adjustment không tính vào actual thu/chi.

**Remaining = Planned − Actual.** Chi tiêu: dương là còn ngân sách, âm là vượt. Thu nhập: dương là còn cần đạt, âm là vượt mục tiêu thu. Không có plan trả planned/remaining null, khác plan bằng 0. Tổng tài sản không đổi khi chuyển nội bộ; điều chỉnh valuation có thể đổi tổng tài sản mà không tạo thu nhập kinh doanh. Growth khi mốc gốc bằng 0 trả null thay vì chia cho 0; biểu đồ có thể đổi khi người dùng sửa/xóa hoặc nhập lùi ngày vì đây chưa phải immutable accounting ledger.

Toàn hệ thống dùng **VND nguyên**: PostgreSQL bigint → backend BigInt → JSON chuỗi số nguyên → frontend kiểm tra safe integer trước đổi sang number. Dấu ngăn cách chỉ để hiển thị. Không có currency per bank hay bảng exchange_rates. Tiền đầu tư/nguồn khác hiện được quy về một giá trị VND, không có engine tính lãi chứng khoán.

occurred_at là thời điểm nghiệp vụ, created_at là lúc tạo, updated_at là lần sửa; không dùng thay thế nhau. Timestamp truyền ISO UTC, ranh giới ngày/tháng tính theo users.timezone. date_of_birth và plan.month là date-only. version cập nhật bởi code để chống ghi đè dữ liệu cũ, không phải PostgreSQL trigger hay bản lịch sử đầy đủ.

## 4. Data flow frontend → backend → database

![CRUD](diagrams/current/flow-crud.svg)

Trình tự: component nhập → hook quản lý interaction → schemas frontend → helpers tạo payload → finance-actions.service → api.service → route/middleware → controller → service → repository → model/Drizzle → PostgreSQL. Response quay lại API service → provider refresh/revision → screen/chart render.

Controller xử lý HTTP và lấy user/session, không tự viết SQL. Service điều phối validation nghiệp vụ/transaction và tính toán. Repository đọc/ghi có điều kiện owner/deleted/version. Models mô tả bảng, types mô tả TypeScript, schemas validate runtime; constants là lựa chọn/thông báo, utils/helpers chứa logic dùng lại. Better Auth đi qua adapter riêng, không bị ép vào lớp CRUD tài chính tự viết.

AppProviders lắp SafeArea/Paper/AuthProvider; FinanceProvider bao trong main layout. useFinanceData giữ month states; useFinanceMutation điều phối ghi và refresh sau thành công. Một record lấy từ màn hình chi tiết vẫn phải giữ version, không chỉ tìm trong page hiện có. 401 làm mất trạng thái đăng nhập; 409 cần tải lại dữ liệu hiện tại và để người dùng quyết định; mất mạng không được giả vờ đã lưu.

GET /api/state có month dùng stateWindowRepository: transactions là page giới hạn, summary/currentBalance là tổng authoritative. Nhánh không có month còn hỗ trợ snapshot lịch sử để tương thích; không phải lựa chọn cho màn hình dữ liệu lớn. List giao dịch dùng cursor với timestamp microseconds + id; các list khác có pagination riêng. Không đồng nhất page/cursor của mọi resource.

### Ví dụ nghiệp vụ, dữ liệu giả minh họa

Người dùng có tiền mặt 1.000.000, VCB 5.000.000; đặt planned Ăn uống tháng này 2.000.000. Ghi Ăn tối 120.000 với tiền mặt 20.000 + VCB 100.000:

- 1 transactions expense, amount 120000, category Ăn uống; 2 allocations tổng 120000.
- Sau commit: tiền mặt 980.000, VCB 4.900.000, tổng 5.880.000; nếu trước đó chưa có chi, actual Ăn uống 120.000 và remaining 1.880.000.
- Chuyển 200.000 từ VCB sang tiền mặt: tiền mặt 1.180.000, VCB 4.700.000; tổng và actual giữ nguyên.
- Đối soát tiền mặt thực tế 1.150.000: tạo adjustment reconciliation −30.000; tổng giảm 30.000, actual Ăn uống vẫn 120.000. Đây không tự động coi chênh lệch là chi tiêu chưa phân loại.

### Transaction, đồng thời và toàn vẹn

withUserWrite dùng database transaction và advisory transaction lock theo user. Update/delete/reconcile kiểm tra version hiện tại. Service kiểm tra chủ tài sản/danh mục, archive/delete, opening date, không ghi thời điểm tương lai và quy tắc phân bổ. Transaction + allocations ghi cùng transaction; sửa nguồn cần touch version các tài sản cũ/mới liên quan. Lỗi rollback, không được để một nguồn đã trừ và nguồn kia chưa cập nhật.

DB có FK/unique/CHECK bảo vệ một phần. Điều kiện ít nhất một allocation và SUM allocations = amount là validation/service, **không phải CHECK tổng liên bảng**. Một số enum TypeScript/Zod không có CHECK DB tương ứng; xem chính xác database-reference.md. Xóa asset/category đã được sử dụng bị chặn; archive giữ lịch sử và chặn lựa chọn mới. Xóa mềm loại record khỏi tính toán; allocations không có deleted_at riêng, query phụ thuộc transaction cha và service quản lý.

## 5. Auth và hồ sơ

![Auth flow](diagrams/current/flow-auth.svg)

Đăng ký/sign-in dùng Better Auth SDK, /api/auth/* và Drizzle adapter. Email/password hooks validate bằng validations/auth.validation.ts. Credential hash ở auth_accounts.password; auth_sessions là phiên hiện tại. Legacy verifier chỉ phục vụ nâng cấp hash cũ; không có hệ thống JWT/session-cookie song song. Bảng sessions/token_hash và users.password_hash còn trong schema nhưng không dùng làm nguồn đăng nhập hiện hành.

Cookie web HttpOnly và cookie native do Expo plugin lưu qua SecureStore. requireAuth xác định userId; request không được chọn user_id của người khác. Avatar JPEG lưu users.avatar_data và chỉ qua profile API; không nhét ảnh vào session/SecureStore. Tên/gender/dateOfBirth cập nhật qua profile service. users.image là field thư viện khác với avatar_data.

Cấu hình hiện cho đổi email chưa có luồng xác minh mail hoàn chỉnh; auth_verifications không đồng nghĩa đã có SMTP. Google OAuth và Telegram OIDC có thể bật bằng credentials; xem social-auth.md. Middleware Helmet/CORS/origin/rate limit là lớp HTTP; ownership và FK vẫn cần thiết. RLS không thay thế kiểm tra owner của backend dùng DB credential quyền cao.

## 6. Báo cáo và hiệu năng đọc

![Reports](diagrams/current/flow-statistics.svg)

statisticsService validate start/end/period và timezone → statisticsRepository aggregate SQL → buildStatisticsFromAggregates dựng opening, wealth deltas, actual theo ngày, monthly và category planned/actual → serialize BigInt → biểu đồ frontend hoặc báo cáo Telegram. Giới hạn khoảng báo cáo hiện tại 731 ngày; dữ liệu tương lai được chặn/cắt theo semantics thời điểm hiện tại. Planned danh mục theo tháng vẫn có semantics cả tháng dù series dùng khoảng ngày; xem test/reference và performance.md trước thay đổi.

Index bao gồm active user/date/id, user/kind/date, category/date, allocation owner/reference, partial unique plan và owner index. Query lọc user + deleted_at sớm, giới hạn page và aggregate trước trả. Đây là kiến trúc giảm tải; không có cam kết mỗi query là O(1), không khẳng định mọi truy vấn Telegram offset được keyset hóa. NLP nhận diện tên dùng tìm kiếm có giới hạn kết quả; không suy ra đã có trigram/full-text index. Các số benchmark cũ được giữ ở performance.md, không dựng số đo mới trong tài liệu này.

## 7. Telegram — quyền và data flow

![Link](diagrams/current/flow-telegram-link.svg)

Một ứng viên đã Start chưa được quyền truy cập tài chính. Deep link một lần hết hạn 10 phút; yêu cầu lưu hash token, inbox đổi token Start hợp lệ sang digest. App xác nhận bằng phiên Better Auth của đúng user và requestId/candidate ID. Backend ghi links theo bot ID + numeric Telegram user ID/private chat ID. Username chỉ hiển thị. Callback không tự cung cấp quyền; mỗi lần xác nhận lại kiểm tra link/TTL/owner/version.

![Execute](diagrams/current/flow-telegram-execute.svg)

Polling getUpdates hoặc webhook kiểm tra secret header → receive inbox + cursor trong transaction → worker leader theo bot → engine. Lệnh/callback hỗ trợ điều hướng ngay; câu tự nhiên gọi MoneyMate-ai. Chưa có LLM, nên nhận diện hiện phụ thuộc pattern và có thể hỏi lại/menu khi chưa hiểu. Backend không đưa credential/DB access cho NLP, không tin userId/id/version nội bộ do interpreter đề xuất.

Read gọi financeRead/statistics/profile service. Mutation thu thập đủ dữ liệu rồi ghi telegram_actions pending và outbox preview. Người dùng xác nhận ở **update tiếp theo**: khóa user, khóa action, kiểm tra trạng thái và phiên bản, thực thi dịch vụ chung. Mutation, completed action, inbox và outbox được commit cùng transaction; callback lặp trả kết quả cũ trong vòng đời action, không tạo thêm giao dịch.

Inbox PK (bot_id, update_id) chống nhận trùng; next_offset lưu bền vững. Sender kiểm tra guardLinkId trước gửi dữ liệu riêng tư và có backoff/retry_after. Có thể trùng thông báo nếu Telegram đã nhận mà backend chưa ghi sent; không tuyên bố exactly-once delivery. Worker dùng advisory **session lock**, cần direct connection/Session pooler phù hợp; không chạy polling cùng webhook và không dùng Transaction pooler cho leader session lock.

conversations/actions có TTL 10 phút. Cleanup yêu cầu/hội thoại hết hạn; actions cũ hơn 7 ngày; inbox đã xử lý/thất bại sau 7 ngày và outbox đã gửi/thất bại sau 1 ngày. Pending queue không bị cleanup theo tuổi. Hết lần retry xử lý inbox hiện tại sẽ complete kèm thông báo thất bại; không mô tả mọi lỗi đều chuyển sang inbox.failed. UI app chỉ thấy mutation Telegram khi đọc/refresh lại, chưa có realtime subscription.

## 8. Xóa tài khoản và vòng đời dữ liệu

![Delete](diagrams/current/flow-delete-account.svg)

DELETE /api/users/me yêu cầu phiên và đúng mật khẩu. Trong withUserWrite: khóa credential, verifyPassword, xóa bản sao Telegram theo owner, xóa allocations và các bản ghi tài chính trước category/assets, cuối cùng xóa users. Financial FK RESTRICT yêu cầu thứ tự này; CASCADE dọn auth/links/requests/drafts/actions và queue đã có user_id. SignOut chạy sau commit, không nằm cùng DB transaction.

user_id của inbox/outbox giữ dấu chủ sở hữu kể cả khi đổi hoặc ngắt liên kết. Một số queue legacy chưa xác định chủ chỉ được quy về user khi có bằng chứng liên kết/nguồn tương ứng; không xóa bừa toàn bộ bot/chat. Queue không xác định chủ còn theo retention; bot_state dùng chung không bị xóa theo user. Không gọi Telegram API xóa lịch sử chat. Xóa auth_verifications không tự cascade theo user vì không có FK user, nên không khẳng định mọi cấu trúc verification luôn bị xóa cùng user.

Không có audit log bất biến riêng, lịch sử từng phiên bản đầy đủ hoặc soft-delete users trong mô hình hiện tại. Backup/retention bên nhà cung cấp database nằm ngoài chức năng xóa bản ghi ứng dụng này.

## 9. Cấu trúc thư mục và nguồn review

| Phần            | Đường dẫn chính                                                                               | Điểm đọc                                                           |
| --------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| FE entry/layout | MoneyMate-fe/src/app, routes                                                                  | Điều hướng nhẹ; không đặt nghiệp vụ vào route                      |
| FE giao diện    | screens, components/{atoms,molecules,organisms,templates}                                     | Form, sheet, confirm dialog, biểu đồ                               |
| FE state/API    | hooks, providers, services, helpers, schemas, types                                           | useFinanceData/Mutation, finance-actions, api.service, auth config |
| BE bootstrap    | MoneyMate-be/src/app.ts, configs/express.config.ts                                            | DB trước listen, Better Auth trước JSON parser, worker lifecycle   |
| BE auth         | configs/auth.config.ts, middlewares/auth.middleware.ts                                        | SDK session, validation hooks, owner identity                      |
| BE ghi          | services/finance.service.ts, finance-resource.service.ts, finance-movement.service.ts         | withUserWrite, version, validate resource, allocations             |
| BE đọc          | finance-read.service.ts, statistics.service.ts, repositories/_read_, statistics.repository.ts | Page/window/aggregate; nhánh compatibility                         |
| BE Telegram     | auth-telegram, telegram-engine/form/action/worker/api services, telegram repositories         | Link → draft → confirm → shared service → outbox                   |
| BE data         | models, schemas, types, drizzle                                                               | Schema vật lý, Zod runtime, TS và lịch sử migrations               |
| AI              | MoneyMate-ai/src/server.ts, services/intent.service.ts, helpers                               | HTTP bảo vệ input và NLP luật; không DB                            |

## 10. Cách cập nhật và kiểm chứng tài liệu

Chạy từ repo: node docs/diagrams/build-system-docs.cjs. Kiểm chứng read-only bằng node docs/diagrams/verify-schema.mjs (cần dependencies backend đã cài). Script đọc snapshot mới nhất, dựng từ điển 19 bảng, PK/FK/CHECK/UQ/index, Mermaid và SVG nền trắng; không kết nối DB và không tự sửa schema/migration. Manifest trong diagrams/current ghi snapshot/hash/count để phát hiện lệch. Phần diễn giải system-design.md được review thủ công theo code.

Khi đổi schema: cập nhật models/migration hợp lệ rồi tái sinh diagram; khi đổi flow: sửa các bước trong generator và phần diễn giải. Đối chiếu tests auth-integration, telegram, finance-read/write, statistics và profile để phân biệt điều DB enforce với điều service enforce. Bộ ảnh 01–03 ngày 28/10 là bản cũ, chưa có Telegram/hồ sơ đầy đủ; gallery hiện hành ưu tiên current/. Không chạy lại build_diagrams.py để ghi đè gallery hiện hành.

## 11. DFD cấp 1 và hợp đồng dữ liệu

![DFD cấp 1](diagrams/current/dfd-level-1.svg)

Kho D1 identity, D2 finance, D3 Telegram là các nhóm bảng trong cùng PostgreSQL, không phải ba database riêng. Các mũi tên ghi loại dữ liệu đi qua; tác nhân không được tự truy cập kho. P4/P5 tái sử dụng P2/P3 để tránh hai bộ quy tắc tài chính khác nhau.

### Payload tạo giao dịch minh họa

POST /api/transactions, đã có session. Tên thuộc tính API dùng camelCase; cột DB dùng snake_case. ID dưới đây chỉ là placeholder mô tả, phải thay bằng UUID thật từ API cùng user khi chạy:

```json
{
  "title": "Ăn tối",
  "kind": "expense",
  "categoryId": "<category UUID>",
  "amount": "120000",
  "occurredAt": "2026-11-02T12:00:00.000Z",
  "allocations": [
    { "assetAccountId": "<cash UUID>", "amount": "20000" },
    { "assetAccountId": "<bank UUID>", "amount": "100000" }
  ]
}
```

Không gửi userId để chọn chủ sở hữu. Sửa cần record ID trên URL và version hiện tại trong body; đọc lại đầy đủ record trước khi thay thế. Dữ liệu ghi trả về không được hiểu như một snapshot tài chính đầy đủ; frontend refresh dữ liệu authoritative sau thành công.

### Giao thức NLP hiện tại

Backend → MoneyMate-ai POST /interpret:

```json
{
  "text": "ăn trưa 50k tiền mặt",
  "today": "2026-11-02",
  "timezone": "Asia/Ho_Chi_Minh"
}
```

Đề xuất trả về có action/resource/fields và có thể reference. Ví dụ rút gọn để mô tả giao thức, không cam kết byte-for-byte title/parser:

```json
{
  "action": "create",
  "resource": "transactions",
  "fields": {
    "kind": "expense",
    "amount": "50000",
    "category": "Ăn uống",
    "asset": "tiền mặt"
  }
}
```

category/asset là gợi ý tên, chưa phải FK đã xác thực. Backend tìm bản ghi đúng owner, hỏi nếu có nhiều lựa chọn, tạo operation gồm ID thật rồi chỉ commit sau xác nhận. ID phải giữ trong payload/callback nội bộ để chính xác; việc UI Telegram hiện còn in ID/type/time kỹ thuật là hạn chế trình bày, không phải database không truy xuất được tên.

### Ma trận kiểm tra quyền

| Đường vào                  | Chứng minh danh tính                                    | Phạm vi dữ liệu                                             | Bước ghi                                     |
| -------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------- |
| API tài chính app          | Better Auth session                                     | userId từ server + owner FK/query                           | Zod + business rules + version + transaction |
| Tạo/xác nhận link Telegram | Better Auth session trong app                           | request của chính user, TTL và đúng candidate               | Transaction thay link; Start chưa cấp quyền  |
| Chat/callback Telegram     | private numeric user/chat ID + đúng bot + verified link | userId suy ra từ link, không từ câu chat                    | Preview → confirm → revalidate/lock/commit   |
| AI /interpret              | Loopback hoặc bearer token theo cấu hình                | Chỉ text, ngày, timezone; không được biết toàn bộ tài chính | Không có quyền thực thi                      |
| Xóa tài khoản              | Session + password xác thực lại                         | Dữ liệu đúng user; cascade theo FK                          | Một DB transaction, signOut sau commit       |

## 12. Checklist review tài liệu

- Snapshot 0010 đã đối chiếu runtime Drizzle: **19 bảng, 169 cột, 23 FK**, số index khớp models.
- Phân biệt FK vật lý với liên kết logic trong JSON/source_key, enum TS với CHECK DB, archive với soft delete.
- Diagram flow không thay thế hợp đồng API. Nội dung schema/API thực tế nằm ở schemas/types/routes; ví dụ placeholder không phải dữ liệu chạy thử.
- File ảnh chỉ chứa tên bảng/thuộc tính và mô tả kiến trúc, không có token, connection string hoặc thông tin tài khoản thật.


## Cập nhật auth: Google / Telegram Login

Google OAuth và Telegram OIDC dùng Better Auth, có điều kiện cấu hình credentials; SMTP vẫn chưa có. Schema 19 bảng/169 cột/23 FK giữ nguyên. Frontend validate realtime, chặn auth request sai; linking chủ động không gộp theo email; social user có thể tạo password lần đầu bằng phiên mới. Xem [social-auth.md](social-auth.md) để biết callback, cấu hình và giới hạn kiểm thử.
