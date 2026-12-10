const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = process.argv[2] || path.resolve(__dirname, "../..");
const docs = path.join(root, "docs");
const out = path.join(docs, "diagrams", "current");
fs.mkdirSync(out, { recursive: true });
const meta = path.join(root, "MoneyMate-be/drizzle/meta");
const latest = fs
  .readdirSync(meta)
  .filter((name) => /^\d+_snapshot\.json$/.test(name))
  .sort()
  .at(-1);
const raw = fs.readFileSync(path.join(meta, latest), "utf8");
const snapshot = JSON.parse(raw);
const tables = Object.values(snapshot.tables);
const tableByName = Object.fromEntries(
  tables.map((table) => [table.name, table]),
);
const groups = {
  finance: [
    "users",
    "asset_accounts",
    "categories",
    "monthly_category_plans",
    "transactions",
    "transaction_allocations",
    "transfers",
    "asset_adjustments",
  ],
  auth: [
    "users",
    "auth_accounts",
    "auth_sessions",
    "auth_verifications",
    "sessions",
  ],
  telegram: [
    "users",
    "telegram_links",
    "telegram_link_requests",
    "telegram_conversations",
    "telegram_actions",
    "telegram_inbox",
    "telegram_outbox",
    "telegram_bot_state",
  ],
};
const meanings = {
  users: "Tài khoản MoneyMate, định danh chủ sở hữu và hồ sơ cá nhân.",
  asset_accounts:
    "Nguồn tài sản: tiền mặt, từng tài khoản ngân hàng hoặc tài sản khác; lưu số dư mở đầu, không lưu số dư hiện tại.",
  categories:
    "Danh mục thu hoặc chi thuộc từng người dùng; có icon, màu và trạng thái lưu trữ.",
  monthly_category_plans:
    "Planned của một danh mục trong một tháng; actual được tính từ transactions.",
  transactions:
    "Khoản thu/chi thực tế, bắt buộc có danh mục cùng chủ và cùng loại.",
  transaction_allocations:
    "Phân bổ số tiền của một giao dịch vào một hoặc nhiều nguồn tài sản.",
  transfers:
    "Chuyển tiền giữa hai tài sản cùng người dùng; không phải thu nhập/chi tiêu.",
  asset_adjustments:
    "Biến động định giá hoặc đối soát tài sản, không cộng vào actual thu/chi.",
  auth_accounts:
    "Better Auth quản lý thông tin đăng nhập theo provider; credential password nằm tại đây.",
  auth_sessions:
    "Phiên Better Auth đang sử dụng; không nhầm với bảng sessions legacy.",
  auth_verifications:
    "Cấu trúc xác minh của Better Auth; identifier là khóa nghiệp vụ, không phải FK tới users.",
  sessions:
    "LEGACY: bảng phiên tự viết được giữ lại trong schema; không phải nguồn xác thực hiện tại.",
  telegram_links:
    "Liên kết đã được xác nhận từ app giữa người dùng MoneyMate và Telegram private chat.",
  telegram_link_requests:
    "Yêu cầu liên kết một lần có thời hạn; lưu hash token và danh tính ứng viên trước khi cấp quyền.",
  telegram_conversations:
    "Trạng thái hỏi bổ sung thông tin; mỗi liên kết tối đa một hội thoại đang lưu.",
  telegram_actions:
    "Đề xuất ghi dữ liệu chờ xác nhận; lưu operation, hạn sử dụng và kết quả khử trùng.",
  telegram_inbox:
    "Update Telegram nhận vào, trạng thái xử lý, chủ sở hữu nếu xác định được và thông tin retry.",
  telegram_outbox:
    "Lời gọi Telegram chờ gửi/đã gửi; kết quả được xếp hàng cùng transaction xử lý update.",
  telegram_bot_state:
    "Cursor next_offset của từng bot; không thuộc riêng một user và không có FK tới users.",
};
const columnMeaning = {
  id: "Định danh bản ghi.",
  user_id: "Chủ sở hữu MoneyMate; FK tới users.id.",
  email: "Email đăng nhập duy nhất.",
  display_name: "Tên hiển thị.",
  email_verified:
    "Cờ email đã xác minh; không đồng nghĩa đã có luồng gửi mail.",
  image: "Trường ảnh chuẩn Better Auth; ảnh hồ sơ app dùng avatar_data.",
  gender: "male / female / other / undisclosed; có thể null.",
  date_of_birth: "Ngày sinh date-only; không chuyển sang giờ UTC.",
  avatar_data:
    "Ảnh hồ sơ dạng data URL JPEG đã validate; không đưa vào session.",
  password_hash: "LEGACY trên users; Better Auth không đọc cột này.",
  timezone: "Múi giờ dùng phân tháng/ngày và báo cáo.",
  created_at: "Thời điểm tạo.",
  updated_at: "Lần cập nhật gần nhất do code ghi; không phải trigger tự động.",
  version:
    "Phiên bản optimistic concurrency; các thao tác sửa/xóa cần version hiện tại.",
  deleted_at: "Dấu xóa mềm; null là chưa xóa.",
  name: "Tên tài sản hoặc danh mục.",
  type: "Loại tài sản cash / bank / other.",
  opening_value: "Số tiền mở đầu (VND nguyên).",
  opening_at: "Thời điểm bắt đầu tính tài sản.",
  note: "Ghi chú; adjustment bắt buộc có nội dung.",
  is_archived: "Ẩn khỏi lựa chọn mới, giữ lịch sử.",
  kind: "income / expense; đối chiếu cùng loại với danh mục.",
  icon: "Khóa icon, không phải Telegram user ID hay UUID.",
  color: "Mã màu danh mục.",
  sort_order: "Thứ tự hiển thị danh mục.",
  category_id:
    "Danh mục của giao dịch/kế hoạch; nằm trong FK ghép cùng user_id và kind.",
  month: "Ngày đầu tháng (YYYY-MM-01), đại diện kỳ planned.",
  planned_amount: "Mục tiêu tháng; 0 khác với chưa có kế hoạch.",
  amount: "Số tiền dương VND; trong allocations là phần phân bổ.",
  title: "Nội dung giao dịch.",
  occurred_at: "Thời điểm phát sinh, khác thời điểm tạo/sửa.",
  transaction_id: "Giao dịch cha của phân bổ.",
  asset_account_id: "Nguồn tài sản được phân bổ/điều chỉnh.",
  from_asset_account_id: "Tài sản chuyển đi.",
  to_asset_account_id: "Tài sản nhận vào.",
  delta_amount: "Mức tăng/giảm có dấu, không bằng 0.",
  reason: "valuation hoặc reconciliation.",
  account_id:
    "Định danh tài khoản ở provider; credential thường tham chiếu user.",
  provider_id: "Nhà cung cấp đăng nhập; hiện hỗ trợ email/password credential.",
  password:
    "Hash mật khẩu do lớp Better Auth quản lý, không phải mật khẩu gốc.",
  access_token:
    "Trường token provider dự phòng; nullable, không chứng minh OAuth đã triển khai.",
  refresh_token: "Token refresh của provider, nullable.",
  id_token: "Token định danh provider, nullable.",
  access_token_expires_at: "Hạn access token provider.",
  refresh_token_expires_at: "Hạn refresh token provider.",
  scope: "Phạm vi quyền provider.",
  token: "Token phiên Better Auth; dữ liệu nhạy cảm, không in log.",
  expires_at: "Hạn hiệu lực.",
  ip_address: "IP gắn với phiên.",
  user_agent: "Thông tin client gắn với phiên.",
  identifier: "Khóa xác minh Better Auth, không phải FK.",
  value: "Giá trị xác minh nhạy cảm.",
  token_hash: "Hash token: liên kết một lần (Telegram) hoặc phiên cũ (legacy).",
  bot_id:
    "Định danh bot; dùng cùng Telegram numeric ID để giới hạn phạm vi quyền.",
  telegram_user_id:
    "Numeric Telegram user ID lưu text để giữ nguyên định danh; không phải username.",
  chat_id: "Numeric private chat ID lưu text.",
  username: "Username để hiển thị; không dùng cấp quyền.",
  link_id: "Liên kết Telegram cha; conversation dùng làm PK đồng thời FK.",
  intent: "JSONB ý định và thông tin đã thu thập trong hội thoại.",
  awaiting: "Trường bot đang chờ người dùng nhập/chọn.",
  source_key:
    "Khóa idempotency của update/thao tác/đầu ra; không phải FK vật lý.",
  operation: "JSONB đề xuất mutation; backend vẫn validate khi xác nhận.",
  status: "Trạng thái do ứng dụng quản lý, xem vòng đời bên dưới.",
  result_text: "Thông báo kết quả để trả lại khi xác nhận lặp.",
  update_id: "Định danh update Telegram; cùng bot_id tạo PK ghép.",
  payload:
    "JSONB update đã lọc; token Start hợp lệ đổi sang hash trước khi lưu.",
  attempts: "Số lần xử lý/gửi thất bại đã ghi nhận.",
  available_at: "Thời điểm đủ điều kiện retry.",
  outgoing:
    "JSONB gồm method, body và guardLinkId tùy chọn; không có FK cho guardLinkId.",
  next_offset: "Update ID tiếp theo dùng khi polling; không giảm khi nhận lặp.",
};
const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const cell = (value) =>
  String(value).replaceAll("|", "\\|").replaceAll("\n", " ");
function keys(table) {
  const pk = new Set(
    Object.values(table.columns)
      .filter((column) => column.primaryKey)
      .map((column) => column.name),
  );
  Object.values(table.compositePrimaryKeys || {}).forEach((key) =>
    key.columns.forEach((column) => pk.add(column)),
  );
  const fk = new Set(
    Object.values(table.foreignKeys || {}).flatMap((key) => key.columnsFrom),
  );
  return { pk, fk };
}
function mermaid(names) {
  let result =
    '%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#eef7f4","primaryTextColor":"#18332f","lineColor":"#54756b"}}}%%\nerDiagram\n';
  for (const name of names) {
    const table = tableByName[name],
      { pk, fk } = keys(table);
    result += "  " + name + " {\n";
    for (const column of Object.values(table.columns)) {
      const flags = [
        ...(pk.has(column.name) ? ["PK"] : []),
        ...(fk.has(column.name) ? ["FK"] : []),
      ];
      const type = column.type
        .replaceAll("timestamp with time zone", "timestamptz")
        .replace(/\(.+\)/, "")
        .replaceAll(" ", "_");
      result +=
        "    " +
        type +
        " " +
        column.name +
        (flags.length ? " " + flags.join(",") : "") +
        ' "' +
        (column.notNull ? "NN" : "NULL") +
        '"\n';
    }
    result += "  }\n";
    for (const fk of Object.values(table.foreignKeys || {})) {
      if (!names.includes(fk.tableTo)) continue;
      const sourceUnique =
        Object.values(table.uniqueConstraints || {}).some(
          (u) =>
            u.columns.length === fk.columnsFrom.length &&
            u.columns.every((c) => fk.columnsFrom.includes(c)),
        ) ||
        (keys(table).pk.size === fk.columnsFrom.length &&
          fk.columnsFrom.every((c) => keys(table).pk.has(c)));
      const nullable = fk.columnsFrom.some((c) => !table.columns[c].notNull);
      result +=
        "  " +
        fk.tableTo +
        " " +
        (nullable ? "|o" : "||") +
        "--" +
        (sourceUnique ? "o|" : "o{") +
        " " +
        name +
        ' : "' +
        fk.columnsFrom.join("+") +
        '"\n';
    }
  }
  return result;
}
let dictionary =
  "# MoneyMate — từ điển dữ liệu và ràng buộc\n\nĐối chiếu mã nguồn ngày **02/11/2026**. Nguồn vật lý: `MoneyMate-be/drizzle/meta/" +
  latest +
  "` và `src/models`. Đây là mô tả schema trong repo, không phải kết quả introspection database đang chạy. Không chứa dữ liệu hay credential thật.\n\nCó **" +
  tables.length +
  " bảng ứng dụng**; không tính catalog Supabase, bảng của hệ thống Supabase Auth hay bảng ghi lịch sử migration. `common.model.ts` không phải một bảng.\n\n[Thiết kế hệ thống và data flow](system-design.md) · [Bộ sơ đồ nền trắng](diagrams/index.html)\n\n## Quy ước\n\nPK: khóa chính; FK: khóa ngoại; NN: NOT NULL; UQ: duy nhất. Các thành phần của khóa ghép không tự duy nhất khi đứng riêng. Ràng buộc DB và validation/service được trình bày riêng; tên text có enum TypeScript không tự tạo PostgreSQL enum/CHECK. Index phục vụ truy vấn không đồng nghĩa FK. Tất cả bảng ứng dụng bật RLS trong models; mobile không truy cập DB trực tiếp.\n\n";
for (const table of tables) {
  const { pk, fk } = keys(table);
  dictionary +=
    "## " +
    table.name +
    "\n\n" +
    meanings[table.name] +
    "\n\n| Cột | Kiểu PostgreSQL | NULL? | Khóa | Mặc định | Ý nghĩa |\n| --- | --- | --- | --- | --- | --- |\n";
  for (const column of Object.values(table.columns))
    dictionary +=
      "| `" +
      column.name +
      "` | " +
      column.type +
      " | " +
      (column.notNull ? "Không" : "Có") +
      " | " +
      [
        ...(pk.has(column.name) ? ["PK"] : []),
        ...(fk.has(column.name) ? ["FK"] : []),
      ].join(", ") +
      " | " +
      cell(
        column.default === undefined ? "—" : JSON.stringify(column.default),
      ) +
      " | " +
      (columnMeaning[column.name] || "Xem model tương ứng.") +
      " |\n";
  dictionary += "\n**PK:** `" + [...pk].join(", ") + "`.\n\n";
  for (const relation of Object.values(table.foreignKeys || {}))
    dictionary +=
      "- FK `" +
      relation.columnsFrom.join(", ") +
      "` → `" +
      relation.tableTo +
      "(" +
      relation.columnsTo.join(", ") +
      ")`; ON DELETE **" +
      relation.onDelete.toUpperCase() +
      "**, ON UPDATE " +
      relation.onUpdate.toUpperCase() +
      ".\n";
  for (const constraint of Object.values(table.uniqueConstraints || {}))
    dictionary +=
      "- UQ `" +
      constraint.name +
      "`: `" +
      constraint.columns.join(", ") +
      "`.\n";
  for (const check of Object.values(table.checkConstraints || {}))
    dictionary +=
      "- CHECK `" + check.name + "`: `" + cell(check.value) + "`.\n";
  for (const index of Object.values(table.indexes || {}))
    dictionary +=
      "- " +
      (index.isUnique ? "UNIQUE INDEX" : "INDEX") +
      " `" +
      index.name +
      "`: " +
      index.columns
        .map((c) => "`" + c.expression + "` " + (c.asc ? "ASC" : "DESC"))
        .join(", ") +
      (index.where ? " WHERE `" + cell(index.where) + "`" : "") +
      ".\n";
  dictionary += "\n";
}
dictionary +=
  "## Quan hệ logic không có FK\n\n- `telegram_inbox.bot_id` và `telegram_outbox.bot_id` gắn với worker/bot_state bằng code; không có bảng bots hay FK bot_id.\n- `telegram_actions.source_key`, `telegram_outbox.source_key` tương quan update, nhưng không FK tới inbox.\n- `outgoing.guardLinkId` nằm trong JSON, được kiểm tra trước gửi; không có FK JSON tới telegram_links.\n- `auth_verifications.identifier` không tham chiếu users bằng FK.\n- Không có bảng riêng cho actual, số dư hiện tại, tỷ giá, AI messages hoặc AI vector store. Các draft/chat lưu trong các bảng Telegram nói trên; AI service không có database riêng.\n\n## Vòng đời và dữ liệu nhạy cảm\n\n- Tài chính: 6 bảng có audit `version/deleted_at`; allocations không có version/deleted_at và được thay thế/xóa theo service. Xóa mềm giao dịch làm lịch sử báo cáo tính lại.\n- Telegram action: pending → completed hoặc cancelled; quá expires_at được coi là hết hạn khi xử lý, không có giá trị status expired bắt buộc trong DB.\n- Inbox: pending → completed; code có hỗ trợ failed, nhưng worker hiện tại sau lần xử lý lỗi cuối sẽ complete kèm thông báo thất bại. Outbox: pending → sent hoặc failed.\n- Status Telegram là text do code quản lý, không có CHECK enum cho mọi trạng thái.\n- Auth tokens, verification value, hashes, ảnh, payload chat và operation đều cần bảo vệ quyền DB/backup và tránh log. Nullable queue.user_id cho update chưa xác định chủ; không có nghĩa được truy cập dữ liệu tài chính.\n- Xóa tài khoản: xác thực lại, xóa tài chính theo thứ tự FK, xóa bản sao Telegram thuộc user rồi users; các FK CASCADE dọn auth/links/drafts/actions và queue được gắn user. Queue legacy không xác định chủ theo retention; chat tại Telegram không bị xóa.\n";
fs.writeFileSync(path.join(docs, "database-reference.md"), dictionary);
for (const [group, names] of Object.entries(groups))
  fs.writeFileSync(path.join(out, "erd-" + group + ".mmd"), mermaid(names));
fs.writeFileSync(
  path.join(out, "erd-all.mmd"),
  mermaid(tables.map((t) => t.name)),
);

class Svg {
  constructor(width, height, title, subtitle) {
    this.width = width;
    this.height = height;
    this.parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><title>${esc(title)}</title><rect width="100%" height="100%" fill="white"/><defs><marker id="arrow" markerWidth="9" markerHeight="9" refX="8" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#52786c"/></marker></defs>`,
    ];
    this.text(35, 40, title, 27, true);
    this.text(35, 74, subtitle, 15);
  }
  text(x, y, value, size = 16, bold = false, color = "#18332f") {
    this.parts.push(
      `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}">${esc(value)}</text>`,
    );
  }
  rect(x, y, w, h, fill = "#ffffff") {
    this.parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="${fill}" stroke="#bed2ca"/>`,
    );
  }
  arrow(points, label) {
    this.parts.push(
      `<polyline points="${points.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#52786c" stroke-width="2" marker-end="url(#arrow)"/>`,
    );
    if (label) {
      const p =
        points.length === 2
          ? [Math.min(points[0][0], points[1][0]), points[0][1]]
          : points[Math.floor((points.length - 1) / 2)];
      this.text(p[0] + 9, p[1] - 9, label, 13, false, "#386c9d");
    }
  }
  box(x, y, w, h, title, lines) {
    this.rect(x, y, w, h, "#f3f8f6");
    this.text(x + 16, y + 28, title, 19, true);
    lines.forEach((line, i) => this.text(x + 16, y + 57 + i * 23, line, 15));
  }
  save(name) {
    this.parts.push("</svg>");
    fs.writeFileSync(path.join(out, name + ".svg"), this.parts.join("\n"));
  }
}
for (const [group, names] of Object.entries(groups)) {
  const rows = [];
  let y = 112;
  for (let i = 0; i < names.length; i += 3) {
    const chunk = names.slice(i, i + 3);
    const height = Math.max(
      ...chunk.map(
        (name) =>
          124 +
          Object.keys(tableByName[name].columns).length * 27 +
          Object.keys(tableByName[name].foreignKeys || {}).length * 35,
      ),
    );
    rows.push({ chunk, y, height });
    y += height + 35;
  }
  const canvas = new Svg(
    2070,
    y + 95,
    "MoneyMate · ERD " + group + " · 02/11/2026",
    "Nền trắng · PK/FK theo schema " +
      latest +
      " · Mũi tên tham chiếu được ghi tại chân mỗi bảng để tránh đường chồng cột",
  );
  for (const row of rows)
    for (const [i, name] of row.chunk.entries()) {
      const table = tableByName[name],
        { pk, fk } = keys(table),
        x = 35 + i * 680;
      canvas.rect(x, row.y, 650, row.height);
      canvas.rect(x, row.y, 650, 51, "#eaf4f0");
      canvas.text(x + 16, row.y + 33, name, 21, true);
      let cy = row.y + 79;
      for (const column of Object.values(table.columns)) {
        const flags = [
          ...(pk.has(column.name) ? ["PK"] : []),
          ...(fk.has(column.name) ? ["FK"] : []),
          column.notNull ? "NN" : "NULL",
        ].join(" ");
        canvas.text(x + 16, cy, column.name, 17, pk.has(column.name));
        canvas.text(
          x + 305,
          cy,
          column.type.replace("timestamp with time zone", "timestamptz"),
          15,
        );
        canvas.text(x + 537, cy, flags, 13, false, "#386c9d");
        cy += 27;
      }
      cy += 12;
      for (const relation of Object.values(table.foreignKeys || {})) {
        canvas.text(
          x + 16,
          cy,
          "FK (" + relation.columnsFrom.join(", ") + ")",
          13,
          false,
          "#386c9d",
        );
        cy += 16;
        canvas.text(
          x + 16,
          cy,
          "→ " +
            relation.tableTo +
            "(" +
            relation.columnsTo.join(", ") +
            ") · " +
            relation.onDelete,
          13,
          false,
          "#386c9d",
        );
        cy += 19;
      }
    }
  canvas.text(
    35,
    y + 15,
    "PK ghép/UQ/CHECK/index và ý nghĩa từng cột: docs/database-reference.md. Cardinality đầy đủ: erd-" +
      group +
      ".mmd.",
    16,
  );
  canvas.text(
    35,
    y + 43,
    "users xuất hiện ở nhiều nhóm nhưng là cùng một bảng. auth_verifications và telegram_bot_state không có FK user.",
    16,
  );
  canvas.save("erd-" + group);
}
// Compact relational overview: arrows are physical FK; column references retain composite semantics in dictionary/Mermaid.
const overview = new Svg(
  2100,
  1780,
  "MoneyMate · Quan hệ toàn bộ 19 bảng",
  "Mũi tên: bảng con → bảng cha (FK) · Nét đậm không biểu thị luồng thực thi · Chi tiết khóa ghép xem ERD theo nhóm",
);
const positions = {
  users: [880, 110],
  categories: [80, 390],
  asset_accounts: [590, 390],
  transactions: [80, 690],
  monthly_category_plans: [80, 980],
  transaction_allocations: [590, 690],
  transfers: [590, 980],
  asset_adjustments: [590, 1270],
  auth_accounts: [1110, 390],
  auth_sessions: [1110, 690],
  sessions: [1110, 980],
  auth_verifications: [1110, 1270],
  telegram_links: [1610, 390],
  telegram_link_requests: [1610, 690],
  telegram_conversations: [1610, 980],
  telegram_actions: [1610, 1270],
  telegram_inbox: [80, 1450],
  telegram_outbox: [590, 1450],
  telegram_bot_state: [1610, 1450],
};
for (const table of tables)
  for (const fk of Object.values(table.foreignKeys || {})) {
    const a = positions[table.name],
      b = positions[fk.tableTo];
    const sx = a[0] + 180,
      sy = a[1],
      ex = b[0] + 180,
      ey = b[1] + 105;
    overview.arrow([
      [sx, sy],
      [sx, sy - 35],
      [ex, sy - 35],
      [ex, ey],
    ]);
  }
for (const table of tables) {
  const [x, y] = positions[table.name],
    { pk, fk } = keys(table);
  overview.box(x, y, 360, 105, table.name, [
    "PK: " + [...pk].join(" + "),
    "FK: " +
      (([...fk].join(", ") || "không có").length > 35
        ? [...fk].join(", ").slice(0, 32) + "…"
        : [...fk].join(", ") || "không có"),
  ]);
}
overview.text(
  35,
  1727,
  "Quan hệ 1–N là mặc định; users–telegram_links và users–link_requests tối đa 1; link–conversation tối đa 1.",
  17,
);
overview.save("erd-overview");

function flow(name, title, steps, notes) {
  const canvas = new Svg(
    1320,
    135 + steps.length * 145 + notes.length * 25,
    title,
    "02/11/2026 · Hành vi hiện có trong mã nguồn, không phải roadmap",
  );
  for (const [i, step] of steps.entries()) {
    const y = 110 + i * 145;
    canvas.box(200, y, 920, 112, `${i + 1}. ${step[0]}`, step.slice(1));
    if (i < steps.length - 1)
      canvas.arrow([
        [660, y + 112],
        [660, y + 143],
      ]);
  }
  notes.forEach((line, i) =>
    canvas.text(35, 130 + steps.length * 145 + i * 25, line, 15),
  );
  canvas.save(name);
}
const flows = {
  "flow-auth": [
    "Đăng ký / đăng nhập / phiên",
    [
      [
        "React Native / Web",
        "AuthProvider → authClient (Better Auth SDK + Expo plugin)",
      ],
      [
        "POST /api/auth/sign-up/email hoặc sign-in/email",
        "Better Auth nhận request stream trước express.json; validate auth hooks",
      ],
      [
        "Drizzle adapter → PostgreSQL",
        "users + auth_accounts + auth_sessions; đăng ký seed danh mục mặc định",
      ],
      [
        "Phiên thư viện quản lý",
        "Web: cookie HttpOnly; native: Expo plugin + SecureStore; không có JWT tự viết",
      ],
      [
        "Các API nghiệp vụ",
        "browserOrigin + requireAuth → server xác định userId → owner-scoped service",
      ],
    ],
    [
      "auth_verifications là cấu trúc hỗ trợ; không suy ra hệ thống đã có gửi email/OAuth.",
      "sessions và users.password_hash là legacy; không phải đường xác thực đang chạy.",
    ],
  ],
  "flow-crud": [
    "Thêm / sửa / xóa dữ liệu tài chính",
    [
      [
        "Screen / form / modal",
        "MoneyField → VND nguyên; schemas frontend; helper tạo payload",
      ],
      [
        "Hook → FinanceProvider → finance-actions.service",
        "API request + session; khóa UI khi đang gửi; chưa cập nhật số dư trước thành công",
      ],
      [
        "Route → middleware → controller → financeService",
        "Zod; userId từ auth; sửa/xóa bắt buộc version",
      ],
      [
        "Transaction + khóa theo user",
        "Kiểm tra ownership, category.kind, asset opening date, archived/deleted, allocations",
      ],
      [
        "Repository → PostgreSQL",
        "Ghi record / allocations; touch version tài sản liên quan; tất cả commit hoặc rollback",
      ],
      [
        "HTTP response → frontend refresh",
        "Reload tháng liên quan / revision; số dư và actual dùng tổng hợp từ server",
      ],
    ],
    [
      "409: phiên bản cũ hoặc tài sản/danh mục đã dùng; 401: phiên không hợp lệ; lỗi khác rollback.",
      "Soft delete khác archive: một bên loại khỏi tính toán, một bên giữ lịch sử và chặn lựa chọn mới.",
    ],
  ],
  "flow-statistics": [
    "Đọc dữ liệu / planned–actual / báo cáo",
    [
      [
        "Frontend yêu cầu theo tháng hoặc khoảng ngày",
        "GET /api/state?month=... / transactions / statistics",
      ],
      [
        "Middleware auth → financeReadService / statisticsService",
        "Validate window, timezone, filters và pagination/cursor",
      ],
      [
        "Repositories truy vấn PostgreSQL",
        "Owner + deleted_at; aggregate trước trả về; không tải toàn bộ lịch sử cho báo cáo",
      ],
      [
        "Tập tổng hợp",
        "Opening + daily wealth deltas + daily actual + monthly totals + category totals/planned",
      ],
      [
        "Service dựng dữ liệu biểu đồ",
        "Tuần / tháng / quý / năm; remaining, growth; bigint → chuỗi JSON",
      ],
      [
        "Frontend helpers / chart components",
        "Render dữ liệu thật; không lấy tổng một trang giao dịch làm tổng cả tháng",
      ],
    ],
    [
      "Không có bảng Actual/Balance/Report riêng; không dùng Redis/materialized view trong code hiện tại.",
      "GET /state thiếu month còn nhánh compatibility tải snapshot lịch sử; không phải read path tối ưu.",
    ],
  ],
  "flow-telegram-link": [
    "Telegram — liên kết danh tính",
    [
      [
        "App đã đăng nhập Better Auth",
        "Hồ sơ → POST /api/telegram/link-requests",
      ],
      [
        "Backend tạo yêu cầu một lần",
        "Token ngẫu nhiên; lưu SHA-256 + expires_at 10 phút; trả deep link cho app",
      ],
      [
        "Người dùng mở bot và Start",
        "Private chat + numeric actor/chat ID + bot ID; inbox thay token hợp lệ bằng digest",
      ],
      [
        "Claim ứng viên",
        "Cập nhật telegram_link_requests; chưa cấp quyền xem/ghi dữ liệu",
      ],
      [
        "App đọc status và người dùng xác nhận",
        "POST /api/telegram/confirm: requestId + telegramUserId; kiểm tra chủ sở hữu, hạn",
      ],
      [
        "Tạo telegram_links trong transaction",
        "Một liên kết hiện hành/user; hủy request; quyền không dựa vào username",
      ],
    ],
    [
      "Không nhập mật khẩu MoneyMate vào Telegram. Có thể revoke từ app hoặc /unlink + xác nhận.",
    ],
  ],
  "flow-telegram-execute": [
    "Telegram — tiếp nhận, NLP, xác nhận và thực thi",
    [
      [
        "Telegram API → polling hoặc webhook",
        "Polling cursor / webhook secret header; schema update; lưu inbox bền vững",
      ],
      [
        "Worker leader → engine trong transaction",
        "Kiểm tra private chat, bot/user/chat ID, link, khóa user; userId không lấy từ nội dung chat",
      ],
      [
        "Lệnh / callback hoặc MoneyMate-ai /interpret",
        "AI chỉ nhận text + today + timezone; trả intent; hiện là bộ luật, không phải LLM",
      ],
      [
        "Read hoặc hội thoại hỏi bổ sung",
        "Read dùng services hiện có; thiếu dữ liệu lưu conversations; mutation stage actions",
      ],
      [
        "Gửi preview qua outbox; người dùng Xác nhận",
        "Bước riêng: re-check link/TTL/version, khóa action FOR UPDATE, validate business rules",
      ],
      [
        "Thực thi dịch vụ chung + commit",
        "Mutation + trạng thái action + inbox complete + outbox cùng transaction",
      ],
      [
        "Sender gửi Telegram API",
        "Kiểm tra guardLinkId; retry/backoff; cùng action không ghi tài chính hai lần",
      ],
    ],
    [
      "Xử lý 1 update có thể không ghi tài chính (ví dụ chỉ hỏi tiếp hoặc tạo preview).",
      "At-least-once delivery có thể trùng thông báo khi mất mạng sau gửi; không tuyên bố exactly-once cho tin nhắn.",
    ],
  ],
  "flow-delete-account": [
    "Xóa tài khoản và dữ liệu liên quan",
    [
      [
        "App yêu cầu DELETE /api/users/me",
        "Phiên Better Auth + nhập lại mật khẩu; không xóa tài khoản trực tiếp qua chat",
      ],
      [
        "withUserWrite → khóa credential → verifyPassword",
        "Mật khẩu sai: không thực hiện xóa dữ liệu",
      ],
      [
        "Xóa bản sao Telegram theo user",
        "Inbox/outbox có user_id; legacy xác định bằng liên kết; giữ dữ liệu khác chủ/bot",
      ],
      [
        "Xóa tài chính theo thứ tự FK",
        "allocations → transactions/plans/transfers/adjustments → categories/assets",
      ],
      [
        "Xóa users; FK CASCADE dọn auth và Telegram",
        "Auth sessions/accounts, legacy sessions, links/requests, conversations/actions, queue có owner",
      ],
      [
        "Commit rồi signOut",
        "Lỗi trong transaction rollback; chat trên Telegram không bị xóa; frontend về đăng nhập",
      ],
    ],
    [
      "Không xóa bot_state dùng chung. Queue chưa xác định chủ và verification không có FK cần hiểu theo retention.",
      "SignOut nằm sau transaction; không mô tả lệnh HTTP signOut như một phần atomic của DB transaction.",
    ],
  ],
};
for (const [name, [title, steps, notes]] of Object.entries(flows))
  flow(name, title, steps, notes);
const system = new Svg(
  1720,
  1190,
  "MoneyMate · System context & data stores",
  "Native/Web + Backend + AI + Telegram + PostgreSQL/Supabase · 02/11/2026 · Nền trắng",
);
system.arrow(
  [
    [440, 235],
    [630, 235],
  ],
  "HTTPS / JSON",
);
system.arrow(
  [
    [440, 700],
    [630, 700],
  ],
  "Bot API / webhook",
);
system.arrow(
  [
    [1020, 320],
    [1240, 320],
  ],
  "SQL / transaction",
);
system.arrow(
  [
    [1020, 710],
    [1240, 710],
  ],
  "HTTP: text → intent",
);
system.arrow(
  [
    [820, 800],
    [820, 900],
    [410, 900],
    [410, 790],
  ],
  "outbox → Telegram API",
);
system.box(60, 145, 380, 220, "MoneyMate-fe", [
  "React Native + Expo Router",
  "Atomic components → hooks/providers",
  "Schemas + types + API services",
  "SecureStore / cookie thư viện",
  "Cache tháng trong bộ nhớ",
]);
system.box(60, 580, 380, 210, "Telegram platform", [
  "Private chat, numeric user/chat ID",
  "Tin nhắn / callback / ảnh JPEG",
  "Không chứa phiên Better Auth",
  "Người dùng xác nhận mutation",
]);
system.box(630, 145, 390, 655, "MoneyMate-be", [
  "Express + Helmet + CORS",
  "Better Auth + Expo plugin",
  "Middleware → controller",
  "Service → repository → Drizzle",
  "",
  "Financial writes: user lock + version",
  "Financial reads: SQL aggregate/page",
  "",
  "Telegram linking / worker",
  "Inbox → engine → action → outbox",
  "Leader lock theo bot",
  "",
  "Chỉ BE có DB credential",
]);
system.box(1240, 145, 420, 310, "PostgreSQL / Supabase", [
  "19 bảng ứng dụng, bật RLS",
  "8 bảng lõi (gồm users)",
  "4 bảng auth/legacy ngoài users",
  "7 bảng Telegram",
  "",
  "FK / CHECK / unique / index",
  "Không dùng Supabase Auth SDK",
  "Không có DB riêng cho AI",
]);
system.box(1240, 580, 420, 220, "MoneyMate-ai", [
  "Node HTTP /interpret + /health",
  "NLP luật tiếng Việt/Anh cục bộ",
  "Không DB / bot token / quyền CRUD",
  "Không LLM/tool-agent hiện tại",
  "Bearer token tùy cách triển khai",
]);
system.box(60, 990, 1600, 135, "Ranh giới dữ liệu và đồng bộ", [
  "Frontend không truy cập PostgreSQL trực tiếp; Telegram/NLP không được tự chọn userId hoặc tự ghi DB.",
  "Thay đổi từ Telegram chỉ hiện ở app khi app gọi refresh/read lại; chưa có WebSocket/push sync hoặc offline database.",
]);
system.save("system-context");
const dfd = new Svg(
  1880,
  1595,
  "MoneyMate · DFD cấp 1 — dữ liệu giữa tác nhân, tiến trình và kho",
  "Mỗi hàng là một tiến trình nghiệp vụ, không phải thứ tự thời gian · Kho D2/D3 lặp lại là cùng một nhóm bảng PostgreSQL",
);
const paths = [
  [
    "App / Auth SDK",
    "email + password",
    "P1 · Xác thực",
    "Better Auth, session + user identity",
    "D1 · Identity",
    "users / auth_accounts / auth_sessions",
    "session + user",
    "lookup / credential + session write",
  ],
  [
    "App / Form",
    "payload + version",
    "P2 · Ghi tài chính",
    "auth user + validate + transaction",
    "D2 · Tài chính",
    "assets / categories / plans / tx / allocations",
    "record / error",
    "records / version",
  ],
  [
    "App / Charts",
    "month / filters / range",
    "P3 · Đọc và báo cáo",
    "SQL page / aggregates + timezone",
    "D2 · Tài chính",
    "transfers / adjustments + dữ liệu lõi",
    "summary / chart series",
    "SQL filters / grouping",
  ],
  [
    "Telegram platform",
    "update / callback",
    "P4 · Nhận và hiểu",
    "private identity; NLP HTTP chỉ trả intent",
    "D3 · Telegram",
    "inbox / cursor / conversation / actions",
    "prompt / preview",
    "update / draft",
  ],
  [
    "Telegram platform",
    "confirm action ID",
    "P5 · Xác nhận và gửi",
    "TTL + link + version; gọi P2; sender",
    "D2 + D3 · Atomic write",
    "financial mutation + action + inbox + outbox",
    "result / retry",
    "commit / queued reply",
  ],
  [
    "App / Hồ sơ",
    "session + password",
    "P6 · Xóa tài khoản",
    "verifyPassword + transaction + signOut",
    "D1 + D2 + D3",
    "identity / financial / queue thuộc user",
    "204 / session cleared",
    "owner-scoped deletes",
  ],
];
for (const [i, row] of paths.entries()) {
  const y = 125 + i * 225;
  dfd.arrow(
    [
      [355, y + 42],
      [710, y + 42],
    ],
    row[1],
  );
  dfd.arrow(
    [
      [1110, y + 42],
      [1465, y + 42],
    ],
    row[7],
  );
  dfd.arrow(
    [
      [1465, y + 118],
      [1110, y + 118],
    ],
    [
      "credential / session",
      "record / error",
      "rows / aggregates",
      "link / draft / action",
      "commit / queued result",
      "commit / rollback",
    ][i],
  );
  dfd.arrow(
    [
      [710, y + 118],
      [355, y + 118],
    ],
    row[6],
  );
  dfd.box(35, y, 320, 155, row[0], ["External entity"]);
  dfd.box(710, y, 400, 155, row[2], [row[3]]);
  dfd.box(1465, y, 380, 155, row[4], [row[5]]);
}
dfd.text(
  35,
  1510,
  "D1/D2/D3 đều nằm trong cùng PostgreSQL. P4 → MoneyMate-ai: text + today + timezone; nhận intent, không giao quyền CRUD.",
  16,
);
dfd.text(
  35,
  1540,
  "Mật khẩu chỉ qua P1/P6 của app; không qua Telegram/NLP. Bản xem trước không phải giao dịch đã commit.",
  16,
);
dfd.save("dfd-level-1");
const images = [
  ["system-context", "Toàn cảnh hệ thống"],
  ["dfd-level-1", "DFD cấp 1 — dữ liệu vào/ra"],
  ["erd-overview", "ERD — quan hệ tổng thể"],
  ["erd-finance", "ERD — tài chính và user"],
  ["erd-auth", "ERD — Better Auth và legacy"],
  ["erd-telegram", "ERD — Telegram và queue"],
  ...Object.entries(flows).map(([name, [title]]) => [name, title]),
];
let html =
  '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoneyMate — hệ thống và dữ liệu</title><style>body{font:16px Arial,sans-serif;margin:0;background:#fff;color:#18332f}header,section{padding:28px 4vw}header{border-bottom:1px solid #d7e4dd}a{color:#126e61}nav{display:flex;gap:15px;flex-wrap:wrap}.figure{overflow:auto;border:1px solid #d7e4dd;border-radius:10px;background:#fff}img{display:block;max-width:100%;height:auto}p{line-height:1.6}.hint{color:#536b61}</style><header><h1>MoneyMate · ERD & Data Flow</h1><p>02/11/2026 · 19 bảng · Nền trắng · Đối chiếu models + snapshot ' +
  latest +
  "</p><p>SVG phóng to không vỡ hình; nhấp “Mở SVG” để xem từng sơ đồ. Không truy vấn dữ liệu Supabase thật. Tham khảo system-design.md và database-reference.md trong docs.</p><nav>" +
  images.map(([name, title]) => `<a href="#${name}">${title}</a>`).join("") +
  "</nav></header>";
for (const [name, title] of images)
  html += `<section id="${name}"><h2>${esc(title)}</h2><p><a href="current/${name}.svg" target="_blank">Mở SVG</a> · <a href="current/${name}.png" target="_blank">PNG</a>${name.startsWith("erd-") ? ' · <a href="current/' + (name === "erd-overview" ? "erd-all" : name) + '.mmd">Nguồn Mermaid</a>' : ""}</p><div class="figure"><img src="current/${name}.svg" alt="${esc(title)}" loading="lazy"></div></section>`;
html +=
  '<section><p class="hint">Các file 01–03 và build_diagrams.py là bộ cũ 28/10, chưa có Telegram; giữ để tham chiếu. Bộ current/ và tài liệu mới là bản tổng hợp hiện tại.</p></section></html>';
fs.writeFileSync(path.join(docs, "diagrams/index.html"), html);
fs.writeFileSync(
  path.join(out, "manifest.json"),
  JSON.stringify(
    {
      asOf: "2026-11-02",
      snapshot: latest,
      sha256: crypto.createHash("sha256").update(raw).digest("hex"),
      tables: tables.length,
      columns: tables.reduce(
        (sum, t) => sum + Object.keys(t.columns).length,
        0,
      ),
      foreignKeys: tables.reduce(
        (sum, t) => sum + Object.keys(t.foreignKeys || {}).length,
        0,
      ),
      images: images.map(([name]) => name + ".svg"),
    },
    null,
    2,
  ) + "\n",
);
console.log(
  "Generated " +
    tables.length +
    " table dictionary, " +
    images.length +
    " SVG diagrams, 4 Mermaid sources and gallery.",
);
