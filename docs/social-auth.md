# Email validation và đăng nhập Google / Telegram

## Trạng thái triển khai

Đã viết luồng và kiểm thử bằng provider giả. Chưa có OAuth credentials thật trong môi trường phát triển, nên các nút provider ở trạng thái chưa khả dụng cho đến khi cấu hình. Không dùng dữ liệu mock thay tài khoản trong ứng dụng. Không cần migration mới: users/auth_accounts/auth_sessions/auth_verifications hiện có đã hỗ trợ luồng này.

Frontend dùng Zod ngay khi nhập tên/email/mật khẩu/xác nhận; xác nhận mật khẩu được tính lại khi sửa mật khẩu. Chỉ hiển thị lỗi các ô đã tương tác ở form auth. Submit bị disable khi sai; hook và auth service kiểm tra lại trước khi gửi request. Login cho phép mật khẩu cũ ngắn hơn 12 ký tự nhưng không rỗng và tối đa 128; register/new password 12–128 ký tự. Không trim mật khẩu. Email tối đa 254 ký tự và chuẩn hóa chữ thường; không gọi endpoint kiểm tra email mỗi lần gõ. Backend vẫn validate và kiểm tra trùng email vì client có thể bị bỏ qua.

## 1. Google: tạo OAuth client

1. Mở Google Cloud Console → chọn/tạo project → Google Auth Platform (hoặc APIs & Services → OAuth consent screen).
2. Cấu hình tên MoneyMate, email hỗ trợ và audience. Nếu ứng dụng đang Testing, thêm tài khoản Google thử nghiệm vào Test users.
3. Tạo OAuth client loại **Web application**, vì backend thực hiện đổi authorization code. Không cần native Google SDK trong triển khai này.
4. Thêm đúng Authorized redirect URI: http://localhost:3000/api/auth/callback/google khi thử web local. Production/mobile dùng URL HTTPS công khai của backend với cùng path.
5. Nếu có Authorized JavaScript origins, đặt đúng origin web đang dùng; không thêm path vào origin. Origin và redirect URI là hai khái niệm khác nhau.
6. Copy Client ID và Client Secret vào .env backend, không vào frontend và không gửi qua chat.

Ví dụ cấu hình web local (để credentials trống cho đến khi điền giá trị thật):

```dotenv
BETTER_AUTH_URL=http://localhost:3000/api/auth
FRONTEND_BASE_URL=http://localhost:8081
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Nếu cần đặt frontend API URL, dùng MoneyMate-fe/.env: EXPO_PUBLIC_API_URL=http://localhost:3000/api. Mở web bằng localhost nhất quán, tránh trộn localhost/127.0.0.1. Khởi động lại backend và Expo sau đổi .env. Google callback là backend; /auth-callback là màn hình frontend sau khi backend đã xử lý.

## 2. Telegram Login: cấu hình riêng với bot chat

Mở @BotFather → chọn bot → Bot Settings → Web Login/Login Widget (tên mục tùy giao diện). Đăng ký Allowed URLs và callback HTTPS: https://<backend>/api/auth/callback/telegram. Lấy Client ID/Client Secret của Telegram Login. Token bot chat hiện có không thay thế hai giá trị này.

```dotenv
TELEGRAM_LOGIN_CLIENT_ID=
TELEGRAM_LOGIN_CLIENT_SECRET=
```

Backend dùng OIDC discovery của Telegram, code flow + PKCE, Basic client authentication, kiểm tra token qua JWKS và nonce. Chỉ xin openid/profile. Không xin số điện thoại hay quyền bot gửi tin. Đăng nhập không tự cấp quyền bot đọc/ghi tài chính: vẫn dùng Hồ sơ → Telegram và xác nhận liên kết bot như trước.

Đặt BETTER_AUTH_URL theo HTTPS công khai đã đăng ký; frontend API URL phải trỏ cùng backend đó. Điện thoại không thể dùng localhost của laptop. Với web, frontend/backend cần cùng site để cookie SameSite hoạt động; nếu dùng tunnel khác site, bố trí reverse proxy phù hợp thay vì tắt bảo vệ cookie. Không dùng IP LAN hoặc localhost như callback Telegram production nếu nhà cung cấp không chấp nhận.

## 3. Kiểm thử native và callback

Google/Telegram mở trình duyệt qua Better Auth Expo plugin. Trong triển khai này, OAuth trên Expo Go được tắt để dùng scheme ổn định; thử web hoặc **development build**. App đã cấu hình scheme moneymate.

Với Android SDK/JDK đã cài và emulator mở, tạo bản cài phát triển từ MoneyMate-fe bằng lệnh expo run:android (chạy qua pnpm exec). Lần build đầu có thể cần cài dependencies native; không cần đổi sang viết Kotlin/Java. Nếu dự án Android đã được generate từ trước, kiểm tra scheme moneymate đã nằm trong bản cài sau rebuild. Chỉ expo start không tự thêm scheme vào binary cũ.

Provider luôn quay về /api/auth/callback/google hoặc /telegram trên backend. Sau đó Better Auth Expo plugin trả về deep link moneymate://.../auth-callback và quản lý cookie qua SecureStore. Web quay về origin frontend /auth-callback. Không tự nhét session/token vào query string của ứng dụng; chỉ SDK xử lý cơ chế chuyển cookie của chính thư viện. Không copy callback URL có thông tin phiên vào log/chat.

## 4. Tài khoản mới và tài khoản đã có

- Tiếp tục với Google/Telegram: nếu identity chưa có, Better Auth tạo users + auth_accounts + session; hook seed danh mục mặc định. Lần sau tìm đúng provider/account subject, không dựa vào username.
- Không tự gộp hai tài khoản theo email. Nếu đã có tài khoản email/password và muốn Google/Telegram dùng cùng dữ liệu: đăng nhập bằng cách cũ → Hồ sơ → Phương thức đăng nhập → Liên kết.
- Liên kết phải có phiên hiện hành và xác minh provider. Provider đã thuộc user khác bị chặn. Cho phép khác email khi liên kết chủ động vì Telegram không trả email; disableImplicitLinking vẫn bật.
- Telegram dùng sub ổn định đã được xác minh để tạo email định danh nội bộ dưới domain telegram.moneymate.invalid. Đây không phải email liên hệ và không được coi là verified email. Frontend hiển thị Chưa bổ sung email; chặn người dùng đăng ký/đăng nhập/đổi email thủ công sang domain này.
- Liên kết Telegram Login và liên kết bot Telegram là hai loại quyền khác nhau. Ngắt bot không tự xóa phương thức đăng nhập và ngược lại.

## 5. Mật khẩu riêng và thao tác nhạy cảm

Tài khoản tạo qua social chưa có credential password. Hồ sơ có nút Thiết lập mật khẩu riêng, không yêu cầu mật khẩu Google/Telegram. Endpoint server gọi Better Auth setPassword, chỉ cho lần đầu và phiên được tạo trong 5 phút gần nhất. Hết hạn phải đăng xuất/đăng nhập lại; không được dùng endpoint này để reset mật khẩu đã có.

Sau đó dùng mật khẩu MoneyMate để xác nhận đổi email/password hoặc xóa tài khoản theo cơ chế cũ. Tài khoản Telegram muốn đăng nhập bằng email/password cần thêm email thật trước. Chưa có SMTP nên đổi email đã verified vẫn phụ thuộc giới hạn Better Auth; không giả vờ gửi email xác minh hay khôi phục mật khẩu.

## 6. Endpoint và các file cần đọc

| Endpoint | Vai trò |
| --- | --- |
| GET /api/auth-options | Trả boolean Google/Telegram đã cấu hình; không trả secret |
| POST /api/auth/sign-in/social | SDK bắt đầu provider sign-in/signup |
| GET /api/auth/callback/:provider | Better Auth xử lý callback/state/PKCE/token |
| POST /api/auth/link-social | Liên kết provider từ phiên đã đăng nhập |
| GET /api/auth/list-accounts | SDK liệt kê providers đã liên kết |
| GET /api/users/me/security | hasPassword/canSetPassword của chính user |
| POST /api/users/me/password | Thiết lập password lần đầu, require auth + fresh session + rate limit |

Backend: configs/social-auth.config.ts, social-providers.config.ts, schemas/social-auth.schema.ts, utils/social-profile.ts, services/account-access.service.ts. Token OAuth lưu bằng cơ chế encryptOAuthTokens của Better Auth; không tự tạo session/password cookie.

Frontend: schemas/auth.schema.ts → helpers/auth-form.ts → hooks/useAuthForm.ts → AuthForm; social-auth.service/useSocialSignIn/useAuthCallback và SocialAccountCard. useAuthCallback chỉ cho quay về /home hoặc /profile, không redirect tới URL tùy ý.

## 7. Kiểm tra và xử lý lỗi

Chạy pnpm check/test ở backend; RUN_DB_TESTS=1 bật fixture Supabase. Frontend: pnpm typecheck/test và Expo export Android/web. Kiểm thử OIDC dùng provider giả với RSA/JWKS thật để chặn token sai signature, nonce, audience; kiểm tra PKCE, liên kết và fresh-session password. Chưa thay thế được thử Google/Telegram với credentials thật.

redirect_uri_mismatch: kiểm tra đúng scheme/host/port/path callback trong console và BETTER_AUTH_URL. state mismatch: bắt đầu lại, dùng URL frontend/API nhất quán và cookie cùng site. Đã có email: đăng nhập cách cũ rồi liên kết từ Hồ sơ. Nút disabled: kiểm tra đủ cặp credentials, khởi động lại backend và runtime native phù hợp. Nếu nhận 429, chờ rate limit; không tắt giới hạn để thử liên tục.

Nguồn chính thức: [Better Auth Google](https://better-auth.com/docs/authentication/google), [Generic OAuth](https://better-auth.com/docs/plugins/generic-oauth), [Expo integration](https://better-auth.com/docs/integrations/expo), [Telegram Login](https://core.telegram.org/bots/telegram-login).


## Điện thoại thật: cài MoneyMate và quay lại app

Đã bổ sung script build APK và callback native cố định moneymate://auth-callback. Xem [hướng dẫn mobile Google Login](mobile-google-login.md). Native vẫn cần backend HTTPS truy cập được và URI Google Cloud khớp; Expo Go không phải bản cài nhận scheme MoneyMate.
