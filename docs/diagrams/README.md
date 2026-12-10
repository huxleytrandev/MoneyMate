# MoneyMate — bộ ERD và data flow hiện hành

Cập nhật **02/11/2026**, đối chiếu source và schema snapshot qua migration 0010; **19 bảng ứng dụng**. Không đọc dữ liệu Supabase thật.

Mở [index.html](index.html) để xem bộ sơ đồ **nền trắng**, phóng to bằng SVG. Nguồn Mermaid cho ERD nằm trong current/*.mmd; từ điển chính xác từng cột/PK/FK/NULL/default/CHECK/UQ/index ở [database-reference.md](../database-reference.md). Đọc diễn giải toàn hệ thống tại [system-design.md](../system-design.md).

| Sơ đồ                             | Nội dung                                             |
| --------------------------------- | ---------------------------------------------------- |
| current/system-context.svg        | Frontend, backend, PostgreSQL, Telegram và AI        |
| current/erd-overview.svg          | Quan hệ toàn bộ 19 bảng                              |
| current/erd-finance.svg           | Tất cả cột của user và 7 bảng tài chính              |
| current/erd-auth.svg              | Better Auth, user và session legacy                  |
| current/erd-telegram.svg          | User và 7 bảng Telegram, kể cả ownership queue       |
| current/flow-auth.svg             | Đăng ký, đăng nhập và phiên                          |
| current/flow-crud.svg             | Nhập liệu, validation, transaction, version, refresh |
| current/flow-statistics.svg       | Page/SQL aggregate, planned–actual và biểu đồ        |
| current/flow-telegram-link.svg    | Cấp quyền liên kết từ app                            |
| current/flow-telegram-execute.svg | Inbox, NLP, draft, xác nhận, shared services, outbox |
| current/flow-delete-account.svg   | Xác thực lại, xóa tài khoản và bản sao Telegram      |

Chạy tái sinh bằng Node (không dependency ngoài): node docs/diagrams/build-system-docs.cjs. Manifest ghi snapshot/hash/count. Generator dùng tên cột vật lý; Mermaid ghi đúng cardinality từng FK, SVG ghi đích FK dưới mỗi bảng để tránh đường cắt qua thuộc tính. Diagram overview gọn chỉ tóm tắt quan hệ; FK ghép đầy đủ ở từ điển.

Các file 01–03 và build_diagrams.py được giữ làm tài liệu cũ ngày 28/10, chưa mô tả Telegram; không dùng làm bản hiện tại. common.model.ts không phải bảng; bảng nội bộ Supabase và migration journal ngoài phạm vi.

Bổ sung current/dfd-level-1.svg cho dữ liệu vào/ra của các tiến trình P1–P6. Mỗi SVG có PNG tương ứng. Render PNG tùy chọn bằng Python + Pillow: python docs/diagrams/render-system-diagrams.py <repo-root> <contact-sheet.png>.
