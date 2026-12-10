# MoneyMate — từ điển dữ liệu và ràng buộc

Đối chiếu mã nguồn ngày **02/11/2026**. Nguồn vật lý: `MoneyMate-be/drizzle/meta/0010_snapshot.json` và `src/models`. Đây là mô tả schema trong repo, không phải kết quả introspection database đang chạy. Không chứa dữ liệu hay credential thật.

Có **19 bảng ứng dụng**; không tính catalog Supabase, bảng của hệ thống Supabase Auth hay bảng ghi lịch sử migration. `common.model.ts` không phải một bảng.

[Thiết kế hệ thống và data flow](system-design.md) · [Bộ sơ đồ nền trắng](diagrams/index.html)

## Quy ước

PK: khóa chính; FK: khóa ngoại; NN: NOT NULL; UQ: duy nhất. Các thành phần của khóa ghép không tự duy nhất khi đứng riêng. Ràng buộc DB và validation/service được trình bày riêng; tên text có enum TypeScript không tự tạo PostgreSQL enum/CHECK. Index phục vụ truy vấn không đồng nghĩa FK. Tất cả bảng ứng dụng bật RLS trong models; mobile không truy cập DB trực tiếp.

## asset_accounts

Nguồn tài sản: tiền mặt, từng tài khoản ngân hàng hoặc tài sản khác; lưu số dư mở đầu, không lưu số dư hiện tại.

| Cột             | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                      |
| --------------- | ------------------------ | ----- | ---- | ------------------- | ---------------------------------------------------------------------------- |
| `id`            | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                           |
| `user_id`       | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                       |
| `name`          | varchar(100)             | Không |      | —                   | Tên tài sản hoặc danh mục.                                                   |
| `type`          | text                     | Không |      | —                   | Loại tài sản cash / bank / other.                                            |
| `opening_value` | bigint                   | Không |      | —                   | Số tiền mở đầu (VND nguyên).                                                 |
| `opening_at`    | timestamp with time zone | Không |      | —                   | Thời điểm bắt đầu tính tài sản.                                              |
| `note`          | text                     | Có    |      | —                   | Ghi chú; adjustment bắt buộc có nội dung.                                    |
| `is_archived`   | boolean                  | Không |      | false               | Ẩn khỏi lựa chọn mới, giữ lịch sử.                                           |
| `created_at`    | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                               |
| `updated_at`    | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.               |
| `version`       | integer                  | Không |      | 1                   | Phiên bản optimistic concurrency; các thao tác sửa/xóa cần version hiện tại. |
| `deleted_at`    | timestamp with time zone | Có    |      | —                   | Dấu xóa mềm; null là chưa xóa.                                               |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- UQ `assets_owner_id_unique`: `user_id, id`.
- CHECK `assets_type_check`: `'cash' = "type" or "type" in ('bank','other')`.
- CHECK `assets_value_check`: `"opening_value" >= 0`.
- CHECK `asset_accounts_version_check`: `"version" >= 1`.
- INDEX `assets_owner_idx`: `user_id` ASC.

## asset_adjustments

Biến động định giá hoặc đối soát tài sản, không cộng vào actual thu/chi.

| Cột                | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                      |
| ------------------ | ------------------------ | ----- | ---- | ------------------- | ---------------------------------------------------------------------------- |
| `id`               | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                           |
| `user_id`          | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                       |
| `asset_account_id` | uuid                     | Không | FK   | —                   | Nguồn tài sản được phân bổ/điều chỉnh.                                       |
| `delta_amount`     | bigint                   | Không |      | —                   | Mức tăng/giảm có dấu, không bằng 0.                                          |
| `reason`           | text                     | Không |      | —                   | valuation hoặc reconciliation.                                               |
| `note`             | text                     | Không |      | —                   | Ghi chú; adjustment bắt buộc có nội dung.                                    |
| `occurred_at`      | timestamp with time zone | Không |      | —                   | Thời điểm phát sinh, khác thời điểm tạo/sửa.                                 |
| `created_at`       | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                               |
| `updated_at`       | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.               |
| `version`          | integer                  | Không |      | 1                   | Phiên bản optimistic concurrency; các thao tác sửa/xóa cần version hiện tại. |
| `deleted_at`       | timestamp with time zone | Có    |      | —                   | Dấu xóa mềm; null là chưa xóa.                                               |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- FK `user_id, asset_account_id` → `asset_accounts(user_id, id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- CHECK `adjustments_amount_check`: `"delta_amount" <> 0`.
- CHECK `adjustments_reason_check`: `"reason" in ('valuation','reconciliation')`.
- CHECK `adjustments_note_check`: `length(trim("note")) > 0`.
- CHECK `asset_adjustments_version_check`: `"version" >= 1`.
- INDEX `adjustments_active_owner_date_idx`: `user_id` ASC, `occurred_at` DESC, `id` DESC WHERE `"deleted_at" is null`.
- INDEX `adjustments_asset_date_idx`: `user_id` ASC, `asset_account_id` ASC, `occurred_at` ASC.

## auth_accounts

Better Auth quản lý thông tin đăng nhập theo provider; credential password nằm tại đây.

| Cột                        | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                         |
| -------------------------- | ------------------------ | ----- | ---- | ------------------- | ------------------------------------------------------------------------------- |
| `id`                       | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                              |
| `user_id`                  | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                          |
| `account_id`               | text                     | Không |      | —                   | Định danh tài khoản ở provider; credential thường tham chiếu user.              |
| `provider_id`              | text                     | Không |      | —                   | Nhà cung cấp đăng nhập; hiện hỗ trợ email/password credential.                  |
| `password`                 | text                     | Có    |      | —                   | Hash mật khẩu do lớp Better Auth quản lý, không phải mật khẩu gốc.              |
| `access_token`             | text                     | Có    |      | —                   | Trường token provider dự phòng; nullable, không chứng minh OAuth đã triển khai. |
| `refresh_token`            | text                     | Có    |      | —                   | Token refresh của provider, nullable.                                           |
| `id_token`                 | text                     | Có    |      | —                   | Token định danh provider, nullable.                                             |
| `access_token_expires_at`  | timestamp with time zone | Có    |      | —                   | Hạn access token provider.                                                      |
| `refresh_token_expires_at` | timestamp with time zone | Có    |      | —                   | Hạn refresh token provider.                                                     |
| `scope`                    | text                     | Có    |      | —                   | Phạm vi quyền provider.                                                         |
| `created_at`               | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                                  |
| `updated_at`               | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.                  |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- UQ `auth_accounts_provider_account_unique`: `provider_id, account_id`.
- INDEX `auth_accounts_owner_idx`: `user_id` ASC.

## auth_verifications

Cấu trúc xác minh của Better Auth; identifier là khóa nghiệp vụ, không phải FK tới users.

| Cột          | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                        |
| ------------ | ------------------------ | ----- | ---- | ------------------- | -------------------------------------------------------------- |
| `id`         | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                             |
| `identifier` | text                     | Không |      | —                   | Khóa xác minh Better Auth, không phải FK.                      |
| `value`      | text                     | Không |      | —                   | Giá trị xác minh nhạy cảm.                                     |
| `expires_at` | timestamp with time zone | Không |      | —                   | Hạn hiệu lực.                                                  |
| `created_at` | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                 |
| `updated_at` | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động. |

**PK:** `id`.

- INDEX `auth_verifications_identifier_idx`: `identifier` ASC.

## categories

Danh mục thu hoặc chi thuộc từng người dùng; có icon, màu và trạng thái lưu trữ.

| Cột           | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                      |
| ------------- | ------------------------ | ----- | ---- | ------------------- | ---------------------------------------------------------------------------- |
| `id`          | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                           |
| `user_id`     | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                       |
| `name`        | varchar(100)             | Không |      | —                   | Tên tài sản hoặc danh mục.                                                   |
| `kind`        | text                     | Không |      | —                   | income / expense; đối chiếu cùng loại với danh mục.                          |
| `icon`        | varchar(50)              | Có    |      | —                   | Khóa icon, không phải Telegram user ID hay UUID.                             |
| `color`       | varchar(7)               | Có    |      | —                   | Mã màu danh mục.                                                             |
| `sort_order`  | integer                  | Không |      | 0                   | Thứ tự hiển thị danh mục.                                                    |
| `is_archived` | boolean                  | Không |      | false               | Ẩn khỏi lựa chọn mới, giữ lịch sử.                                           |
| `created_at`  | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                               |
| `updated_at`  | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.               |
| `version`     | integer                  | Không |      | 1                   | Phiên bản optimistic concurrency; các thao tác sửa/xóa cần version hiện tại. |
| `deleted_at`  | timestamp with time zone | Có    |      | —                   | Dấu xóa mềm; null là chưa xóa.                                               |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- UQ `categories_owner_id_kind_unique`: `user_id, id, kind`.
- CHECK `categories_kind_check`: `"kind" in ('income','expense')`.
- CHECK `categories_sort_check`: `"sort_order" >= 0`.
- CHECK `categories_version_check`: `"version" >= 1`.
- INDEX `categories_active_owner_kind_name_idx`: `user_id` ASC, `kind` ASC, `lower("name")` ASC WHERE `"deleted_at" is null`.
- INDEX `categories_owner_idx`: `user_id` ASC.

## sessions

LEGACY: bảng phiên tự viết được giữ lại trong schema; không phải nguồn xác thực hiện tại.

| Cột          | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                         |
| ------------ | ------------------------ | ----- | ---- | ------------------- | --------------------------------------------------------------- |
| `id`         | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                              |
| `user_id`    | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                          |
| `token_hash` | text                     | Không |      | —                   | Hash token: liên kết một lần (Telegram) hoặc phiên cũ (legacy). |
| `expires_at` | timestamp with time zone | Không |      | —                   | Hạn hiệu lực.                                                   |
| `created_at` | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                  |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- UQ `sessions_token_hash_unique`: `token_hash`.
- INDEX `sessions_owner_idx`: `user_id` ASC.
- INDEX `sessions_expiry_idx`: `expires_at` ASC.

## monthly_category_plans

Planned của một danh mục trong một tháng; actual được tính từ transactions.

| Cột              | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                      |
| ---------------- | ------------------------ | ----- | ---- | ------------------- | ---------------------------------------------------------------------------- |
| `id`             | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                           |
| `user_id`        | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                       |
| `category_id`    | uuid                     | Không | FK   | —                   | Danh mục của giao dịch/kế hoạch; nằm trong FK ghép cùng user_id và kind.     |
| `kind`           | text                     | Không | FK   | —                   | income / expense; đối chiếu cùng loại với danh mục.                          |
| `month`          | date                     | Không |      | —                   | Ngày đầu tháng (YYYY-MM-01), đại diện kỳ planned.                            |
| `planned_amount` | bigint                   | Không |      | —                   | Mục tiêu tháng; 0 khác với chưa có kế hoạch.                                 |
| `note`           | text                     | Có    |      | —                   | Ghi chú; adjustment bắt buộc có nội dung.                                    |
| `created_at`     | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                               |
| `updated_at`     | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.               |
| `version`        | integer                  | Không |      | 1                   | Phiên bản optimistic concurrency; các thao tác sửa/xóa cần version hiện tại. |
| `deleted_at`     | timestamp with time zone | Có    |      | —                   | Dấu xóa mềm; null là chưa xóa.                                               |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- FK `user_id, category_id, kind` → `categories(user_id, id, kind)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- CHECK `plans_month_check`: `extract(day from "month") = 1`.
- CHECK `plans_amount_check`: `"planned_amount" >= 0`.
- CHECK `monthly_category_plans_version_check`: `"version" >= 1`.
- INDEX `plans_active_owner_month_idx`: `user_id` ASC, `month` ASC WHERE `"deleted_at" is null`.
- UNIQUE INDEX `plans_active_category_month_unique`: `user_id` ASC, `category_id` ASC, `month` ASC WHERE `"deleted_at" is null`.

## auth_sessions

Phiên Better Auth đang sử dụng; không nhầm với bảng sessions legacy.

| Cột          | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                        |
| ------------ | ------------------------ | ----- | ---- | ------------------- | -------------------------------------------------------------- |
| `id`         | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                             |
| `user_id`    | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                         |
| `token`      | text                     | Không |      | —                   | Token phiên Better Auth; dữ liệu nhạy cảm, không in log.       |
| `expires_at` | timestamp with time zone | Không |      | —                   | Hạn hiệu lực.                                                  |
| `ip_address` | text                     | Có    |      | —                   | IP gắn với phiên.                                              |
| `user_agent` | text                     | Có    |      | —                   | Thông tin client gắn với phiên.                                |
| `created_at` | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                 |
| `updated_at` | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động. |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- UQ `auth_sessions_token_unique`: `token`.
- INDEX `auth_sessions_owner_idx`: `user_id` ASC.

## telegram_actions

Đề xuất ghi dữ liệu chờ xác nhận; lưu operation, hạn sử dụng và kết quả khử trùng.

| Cột           | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                            |
| ------------- | ------------------------ | ----- | ---- | ------------------- | ------------------------------------------------------------------ |
| `id`          | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                 |
| `link_id`     | uuid                     | Không | FK   | —                   | Liên kết Telegram cha; conversation dùng làm PK đồng thời FK.      |
| `source_key`  | text                     | Không |      | —                   | Khóa idempotency của update/thao tác/đầu ra; không phải FK vật lý. |
| `operation`   | jsonb                    | Không |      | —                   | JSONB đề xuất mutation; backend vẫn validate khi xác nhận.         |
| `status`      | text                     | Không |      | "'pending'"         | Trạng thái do ứng dụng quản lý, xem vòng đời bên dưới.             |
| `result_text` | text                     | Có    |      | —                   | Thông báo kết quả để trả lại khi xác nhận lặp.                     |
| `expires_at`  | timestamp with time zone | Không |      | —                   | Hạn hiệu lực.                                                      |
| `created_at`  | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                     |

**PK:** `id`.

- FK `link_id` → `telegram_links(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- UQ `telegram_actions_source_key_unique`: `source_key`.
- INDEX `telegram_actions_link_idx`: `link_id` ASC.

## telegram_bot_state

Cursor next_offset của từng bot; không thuộc riêng một user và không có FK tới users.

| Cột           | Kiểu PostgreSQL | NULL? | Khóa | Mặc định | Ý nghĩa                                                                 |
| ------------- | --------------- | ----- | ---- | -------- | ----------------------------------------------------------------------- |
| `bot_id`      | text            | Không | PK   | —        | Định danh bot; dùng cùng Telegram numeric ID để giới hạn phạm vi quyền. |
| `next_offset` | bigint          | Không |      | 0        | Update ID tiếp theo dùng khi polling; không giảm khi nhận lặp.          |

**PK:** `bot_id`.

## telegram_conversations

Trạng thái hỏi bổ sung thông tin; mỗi liên kết tối đa một hội thoại đang lưu.

| Cột          | Kiểu PostgreSQL          | NULL? | Khóa   | Mặc định | Ý nghĩa                                                       |
| ------------ | ------------------------ | ----- | ------ | -------- | ------------------------------------------------------------- |
| `link_id`    | uuid                     | Không | PK, FK | —        | Liên kết Telegram cha; conversation dùng làm PK đồng thời FK. |
| `intent`     | jsonb                    | Không |        | —        | JSONB ý định và thông tin đã thu thập trong hội thoại.        |
| `awaiting`   | text                     | Không |        | —        | Trường bot đang chờ người dùng nhập/chọn.                     |
| `expires_at` | timestamp with time zone | Không |        | —        | Hạn hiệu lực.                                                 |

**PK:** `link_id`.

- FK `link_id` → `telegram_links(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.

## telegram_inbox

Update Telegram nhận vào, trạng thái xử lý, chủ sở hữu nếu xác định được và thông tin retry.

| Cột            | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định    | Ý nghĩa                                                                 |
| -------------- | ------------------------ | ----- | ---- | ----------- | ----------------------------------------------------------------------- |
| `user_id`      | uuid                     | Có    | FK   | —           | Chủ sở hữu MoneyMate; FK tới users.id.                                  |
| `bot_id`       | text                     | Không | PK   | —           | Định danh bot; dùng cùng Telegram numeric ID để giới hạn phạm vi quyền. |
| `update_id`    | bigint                   | Không | PK   | —           | Định danh update Telegram; cùng bot_id tạo PK ghép.                     |
| `payload`      | jsonb                    | Không |      | —           | JSONB update đã lọc; token Start hợp lệ đổi sang hash trước khi lưu.    |
| `status`       | text                     | Không |      | "'pending'" | Trạng thái do ứng dụng quản lý, xem vòng đời bên dưới.                  |
| `attempts`     | integer                  | Không |      | 0           | Số lần xử lý/gửi thất bại đã ghi nhận.                                  |
| `available_at` | timestamp with time zone | Không |      | "now()"     | Thời điểm đủ điều kiện retry.                                           |
| `created_at`   | timestamp with time zone | Không |      | "now()"     | Thời điểm tạo.                                                          |

**PK:** `bot_id, update_id`.

- FK `user_id` → `users(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- INDEX `telegram_inbox_queue_idx`: `bot_id` ASC, `status` ASC, `available_at` ASC.
- INDEX `telegram_inbox_recent_idx`: `bot_id` ASC, `created_at` ASC.
- INDEX `telegram_inbox_user_idx`: `user_id` ASC.

## telegram_links

Liên kết đã được xác nhận từ app giữa người dùng MoneyMate và Telegram private chat.

| Cột                | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                         |
| ------------------ | ------------------------ | ----- | ---- | ------------------- | ------------------------------------------------------------------------------- |
| `bot_id`           | text                     | Không |      | "'legacy'"          | Định danh bot; dùng cùng Telegram numeric ID để giới hạn phạm vi quyền.         |
| `id`               | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                              |
| `user_id`          | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                          |
| `telegram_user_id` | text                     | Không |      | —                   | Numeric Telegram user ID lưu text để giữ nguyên định danh; không phải username. |
| `chat_id`          | text                     | Không |      | —                   | Numeric private chat ID lưu text.                                               |
| `username`         | text                     | Có    |      | —                   | Username để hiển thị; không dùng cấp quyền.                                     |
| `display_name`     | text                     | Không |      | —                   | Tên hiển thị.                                                                   |
| `created_at`       | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                                  |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- UQ `telegram_links_user_id_unique`: `user_id`.
- UQ `telegram_links_telegram_user_id_unique`: `telegram_user_id`.
- UQ `telegram_links_chat_id_unique`: `chat_id`.

## telegram_link_requests

Yêu cầu liên kết một lần có thời hạn; lưu hash token và danh tính ứng viên trước khi cấp quyền.

| Cột                | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                         |
| ------------------ | ------------------------ | ----- | ---- | ------------------- | ------------------------------------------------------------------------------- |
| `bot_id`           | text                     | Không |      | "'legacy'"          | Định danh bot; dùng cùng Telegram numeric ID để giới hạn phạm vi quyền.         |
| `id`               | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                              |
| `user_id`          | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                          |
| `token_hash`       | text                     | Không |      | —                   | Hash token: liên kết một lần (Telegram) hoặc phiên cũ (legacy).                 |
| `expires_at`       | timestamp with time zone | Không |      | —                   | Hạn hiệu lực.                                                                   |
| `created_at`       | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                                  |
| `telegram_user_id` | text                     | Có    |      | —                   | Numeric Telegram user ID lưu text để giữ nguyên định danh; không phải username. |
| `chat_id`          | text                     | Có    |      | —                   | Numeric private chat ID lưu text.                                               |
| `username`         | text                     | Có    |      | —                   | Username để hiển thị; không dùng cấp quyền.                                     |
| `display_name`     | text                     | Có    |      | —                   | Tên hiển thị.                                                                   |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- UQ `telegram_link_requests_user_id_unique`: `user_id`.
- UQ `telegram_link_requests_token_hash_unique`: `token_hash`.

## telegram_outbox

Lời gọi Telegram chờ gửi/đã gửi; kết quả được xếp hàng cùng transaction xử lý update.

| Cột            | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                      |
| -------------- | ------------------------ | ----- | ---- | ------------------- | ---------------------------------------------------------------------------- |
| `user_id`      | uuid                     | Có    | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                       |
| `id`           | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                           |
| `bot_id`       | text                     | Không |      | —                   | Định danh bot; dùng cùng Telegram numeric ID để giới hạn phạm vi quyền.      |
| `source_key`   | text                     | Không |      | —                   | Khóa idempotency của update/thao tác/đầu ra; không phải FK vật lý.           |
| `outgoing`     | jsonb                    | Không |      | —                   | JSONB gồm method, body và guardLinkId tùy chọn; không có FK cho guardLinkId. |
| `status`       | text                     | Không |      | "'pending'"         | Trạng thái do ứng dụng quản lý, xem vòng đời bên dưới.                       |
| `attempts`     | integer                  | Không |      | 0                   | Số lần xử lý/gửi thất bại đã ghi nhận.                                       |
| `available_at` | timestamp with time zone | Không |      | "now()"             | Thời điểm đủ điều kiện retry.                                                |
| `created_at`   | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                               |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **CASCADE**, ON UPDATE NO ACTION.
- UQ `telegram_outbox_source_key_unique`: `source_key`.
- INDEX `telegram_outbox_queue_idx`: `bot_id` ASC, `status` ASC, `available_at` ASC.
- INDEX `telegram_outbox_user_idx`: `user_id` ASC.

## transaction_allocations

Phân bổ số tiền của một giao dịch vào một hoặc nhiều nguồn tài sản.

| Cột                | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                        |
| ------------------ | ------------------------ | ----- | ---- | ------------------- | -------------------------------------------------------------- |
| `id`               | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                             |
| `user_id`          | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                         |
| `transaction_id`   | uuid                     | Không | FK   | —                   | Giao dịch cha của phân bổ.                                     |
| `asset_account_id` | uuid                     | Không | FK   | —                   | Nguồn tài sản được phân bổ/điều chỉnh.                         |
| `amount`           | bigint                   | Không |      | —                   | Số tiền dương VND; trong allocations là phần phân bổ.          |
| `created_at`       | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                 |
| `updated_at`       | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động. |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- FK `user_id, transaction_id` → `transactions(user_id, id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- FK `user_id, asset_account_id` → `asset_accounts(user_id, id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- UQ `allocations_transaction_asset_unique`: `transaction_id, asset_account_id`.
- CHECK `allocations_amount_check`: `"amount" > 0`.
- INDEX `allocations_owner_transaction_idx`: `user_id` ASC, `transaction_id` ASC, `asset_account_id` ASC.
- INDEX `allocations_asset_idx`: `user_id` ASC, `asset_account_id` ASC.

## transactions

Khoản thu/chi thực tế, bắt buộc có danh mục cùng chủ và cùng loại.

| Cột           | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                      |
| ------------- | ------------------------ | ----- | ---- | ------------------- | ---------------------------------------------------------------------------- |
| `id`          | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                           |
| `user_id`     | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                       |
| `category_id` | uuid                     | Không | FK   | —                   | Danh mục của giao dịch/kế hoạch; nằm trong FK ghép cùng user_id và kind.     |
| `kind`        | text                     | Không | FK   | —                   | income / expense; đối chiếu cùng loại với danh mục.                          |
| `amount`      | bigint                   | Không |      | —                   | Số tiền dương VND; trong allocations là phần phân bổ.                        |
| `title`       | varchar(200)             | Không |      | —                   | Nội dung giao dịch.                                                          |
| `note`        | text                     | Có    |      | —                   | Ghi chú; adjustment bắt buộc có nội dung.                                    |
| `occurred_at` | timestamp with time zone | Không |      | —                   | Thời điểm phát sinh, khác thời điểm tạo/sửa.                                 |
| `created_at`  | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                               |
| `updated_at`  | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.               |
| `version`     | integer                  | Không |      | 1                   | Phiên bản optimistic concurrency; các thao tác sửa/xóa cần version hiện tại. |
| `deleted_at`  | timestamp with time zone | Có    |      | —                   | Dấu xóa mềm; null là chưa xóa.                                               |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- FK `user_id, category_id, kind` → `categories(user_id, id, kind)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- UQ `transactions_owner_id_unique`: `user_id, id`.
- CHECK `transactions_amount_check`: `"amount" > 0`.
- CHECK `transactions_version_check`: `"version" >= 1`.
- INDEX `transactions_active_user_date_id_idx`: `user_id` ASC, `occurred_at` DESC, `id` DESC WHERE `"deleted_at" is null`.
- INDEX `transactions_active_user_kind_date_idx`: `user_id` ASC, `kind` ASC, `occurred_at` DESC, `id` DESC WHERE `"deleted_at" is null`.
- INDEX `transactions_owner_date_idx`: `user_id` ASC, `occurred_at` ASC.
- INDEX `transactions_category_date_idx`: `user_id` ASC, `category_id` ASC, `occurred_at` ASC.

## transfers

Chuyển tiền giữa hai tài sản cùng người dùng; không phải thu nhập/chi tiêu.

| Cột                     | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định            | Ý nghĩa                                                                      |
| ----------------------- | ------------------------ | ----- | ---- | ------------------- | ---------------------------------------------------------------------------- |
| `id`                    | uuid                     | Không | PK   | "gen_random_uuid()" | Định danh bản ghi.                                                           |
| `user_id`               | uuid                     | Không | FK   | —                   | Chủ sở hữu MoneyMate; FK tới users.id.                                       |
| `from_asset_account_id` | uuid                     | Không | FK   | —                   | Tài sản chuyển đi.                                                           |
| `to_asset_account_id`   | uuid                     | Không | FK   | —                   | Tài sản nhận vào.                                                            |
| `amount`                | bigint                   | Không |      | —                   | Số tiền dương VND; trong allocations là phần phân bổ.                        |
| `occurred_at`           | timestamp with time zone | Không |      | —                   | Thời điểm phát sinh, khác thời điểm tạo/sửa.                                 |
| `note`                  | text                     | Có    |      | —                   | Ghi chú; adjustment bắt buộc có nội dung.                                    |
| `created_at`            | timestamp with time zone | Không |      | "now()"             | Thời điểm tạo.                                                               |
| `updated_at`            | timestamp with time zone | Không |      | "now()"             | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.               |
| `version`               | integer                  | Không |      | 1                   | Phiên bản optimistic concurrency; các thao tác sửa/xóa cần version hiện tại. |
| `deleted_at`            | timestamp with time zone | Có    |      | —                   | Dấu xóa mềm; null là chưa xóa.                                               |

**PK:** `id`.

- FK `user_id` → `users(id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- FK `user_id, from_asset_account_id` → `asset_accounts(user_id, id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- FK `user_id, to_asset_account_id` → `asset_accounts(user_id, id)`; ON DELETE **RESTRICT**, ON UPDATE NO ACTION.
- CHECK `transfers_different_accounts_check`: `"from_asset_account_id" <> "to_asset_account_id"`.
- CHECK `transfers_amount_check`: `"amount" > 0`.
- CHECK `transfers_version_check`: `"version" >= 1`.
- INDEX `transfers_active_owner_date_idx`: `user_id` ASC, `occurred_at` DESC, `id` DESC WHERE `"deleted_at" is null`.
- INDEX `transfers_source_date_idx`: `user_id` ASC, `from_asset_account_id` ASC, `occurred_at` ASC.
- INDEX `transfers_target_date_idx`: `user_id` ASC, `to_asset_account_id` ASC, `occurred_at` ASC.

## users

Tài khoản MoneyMate, định danh chủ sở hữu và hồ sơ cá nhân.

| Cột              | Kiểu PostgreSQL          | NULL? | Khóa | Mặc định             | Ý nghĩa                                                          |
| ---------------- | ------------------------ | ----- | ---- | -------------------- | ---------------------------------------------------------------- |
| `id`             | uuid                     | Không | PK   | "gen_random_uuid()"  | Định danh bản ghi.                                               |
| `email`          | varchar(254)             | Không |      | —                    | Email đăng nhập duy nhất.                                        |
| `display_name`   | varchar(100)             | Không |      | —                    | Tên hiển thị.                                                    |
| `email_verified` | boolean                  | Không |      | false                | Cờ email đã xác minh; không đồng nghĩa đã có luồng gửi mail.     |
| `image`          | text                     | Có    |      | —                    | Trường ảnh chuẩn Better Auth; ảnh hồ sơ app dùng avatar_data.    |
| `gender`         | text                     | Có    |      | —                    | male / female / other / undisclosed; có thể null.                |
| `date_of_birth`  | date                     | Có    |      | —                    | Ngày sinh date-only; không chuyển sang giờ UTC.                  |
| `avatar_data`    | text                     | Có    |      | —                    | Ảnh hồ sơ dạng data URL JPEG đã validate; không đưa vào session. |
| `password_hash`  | text                     | Có    |      | —                    | LEGACY trên users; Better Auth không đọc cột này.                |
| `timezone`       | text                     | Không |      | "'Asia/Ho_Chi_Minh'" | Múi giờ dùng phân tháng/ngày và báo cáo.                         |
| `created_at`     | timestamp with time zone | Không |      | "now()"              | Thời điểm tạo.                                                   |
| `updated_at`     | timestamp with time zone | Không |      | "now()"              | Lần cập nhật gần nhất do code ghi; không phải trigger tự động.   |

**PK:** `id`.

- UQ `users_email_unique`: `email`.
- CHECK `users_gender_check`: `gender is null or gender in ('male', 'female', 'other', 'undisclosed')`.
- INDEX `users_created_idx`: `created_at` ASC.

## Quan hệ logic không có FK

- `telegram_inbox.bot_id` và `telegram_outbox.bot_id` gắn với worker/bot_state bằng code; không có bảng bots hay FK bot_id.
- `telegram_actions.source_key`, `telegram_outbox.source_key` tương quan update, nhưng không FK tới inbox.
- `outgoing.guardLinkId` nằm trong JSON, được kiểm tra trước gửi; không có FK JSON tới telegram_links.
- `auth_verifications.identifier` không tham chiếu users bằng FK.
- Không có bảng riêng cho actual, số dư hiện tại, tỷ giá, AI messages hoặc AI vector store. Các draft/chat lưu trong các bảng Telegram nói trên; AI service không có database riêng.

## Vòng đời và dữ liệu nhạy cảm

- Tài chính: 6 bảng có audit `version/deleted_at`; allocations không có version/deleted_at và được thay thế/xóa theo service. Xóa mềm giao dịch làm lịch sử báo cáo tính lại.
- Telegram action: pending → completed hoặc cancelled; quá expires_at được coi là hết hạn khi xử lý, không có giá trị status expired bắt buộc trong DB.
- Inbox: pending → completed; code có hỗ trợ failed, nhưng worker hiện tại sau lần xử lý lỗi cuối sẽ complete kèm thông báo thất bại. Outbox: pending → sent hoặc failed.
- Status Telegram là text do code quản lý, không có CHECK enum cho mọi trạng thái.
- Auth tokens, verification value, hashes, ảnh, payload chat và operation đều cần bảo vệ quyền DB/backup và tránh log. Nullable queue.user_id cho update chưa xác định chủ; không có nghĩa được truy cập dữ liệu tài chính.
- Xóa tài khoản: xác thực lại, xóa tài chính theo thứ tự FK, xóa bản sao Telegram thuộc user rồi users; các FK CASCADE dọn auth/links/drafts/actions và queue được gắn user. Queue legacy không xác định chủ theo retention; chat tại Telegram không bị xóa.
