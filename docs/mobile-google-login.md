# Google Login quay lại MoneyMate trên điện thoại

## Hai đường redirect khác nhau

1. Google → backend HTTPS: https://<backend>/api/auth/callback/google. Đây là URI đăng ký trong Google Cloud.
2. Backend → ứng dụng: moneymate://auth-callback?returnTo=home. Expo plugin chuyển cookie của thư viện và app khôi phục session, rồi mở Tổng quan. Khi liên kết provider từ Hồ sơ, returnTo=profile.

Không đăng ký moneymate:// trực tiếp vào OAuth client Web application của Google. Không dùng localhost:3000 làm callback backend khi trình duyệt chạy trên điện thoại.

## Bản cài Android

MoneyMate đã có expo-dev-client, scheme moneymate và Android package com.moneymate.app. Native callback được tạo tường minh từ constants và có test. Android prebuild thêm intent filter moneymate và exp+moneymate; debug APK nhận được liên kết quay lại app. Expo Go vẫn phục vụ xem giao diện/email-password; Google/Telegram OAuth dùng bản MoneyMate cài riêng theo hướng development build.

Từ root repo:

```powershell
npx pnpm --dir MoneyMate-fe build:android:dev
```

Script dùng ANDROID_HOME/ANDROID_SDK_ROOT và JAVA_HOME, hoặc phát hiện Android SDK/Studio JBR ở vị trí Windows thông thường. Chạy prebuild không dùng --clean; sau đó assembleDebug. Lần đầu tải Gradle, NDK và các dependencies Android nên có thể lâu. Mã native generate nằm trong android/ đã gitignore; config/plugin và script mới cần commit để tái tạo.

Khi build thành công, APK gốc nằm tại MoneyMate-fe/android/app/build/outputs/apk/debug/app-debug.apk, bản dễ tìm tại MoneyMate-fe/dist/MoneyMate-development.apk. Chép file sang điện thoại và cài bản MoneyMate này. Đây là development APK, không phải bản phát hành Play Store; nó cần Metro để chạy JS.

Sau khi cài, mở terminal từ root repo:

```powershell
npx pnpm --dir MoneyMate-fe start:dev
```

Mở app MoneyMate đã cài và chọn/quét địa chỉ development server. Laptop và điện thoại cần kết nối được với Metro (thường cùng Wi-Fi). Để dùng lại Expo Go: npx pnpm --dir MoneyMate-fe start:go. JS/Fast Refresh vẫn phát triển trong VS Code, không cần build lại APK khi chỉ sửa TS/TSX. Đổi native dependencies hoặc scheme cần rebuild.

## Backend HTTPS cho điện thoại

Dùng hostname backend bạn kiểm soát hoặc tunnel phát triển tạm thời. Việc mở tunnel khiến API có thể truy cập từ Internet; chỉ thực hiện khi đã đồng ý, giữ auth/rate limit và dừng khi xong. Công cụ cloudflared chuẩn bị cho phiên làm việc này nằm ở work/mobile-oauth (gitignored), đã xác minh SHA256 theo release chính thức. Repo clone mới cần cài công cụ từ nguồn Cloudflare.

Ví dụ lệnh từ root repo, chỉ chạy khi muốn mở tunnel:

```powershell
.\work\mobile-oauth\cloudflared.exe tunnel --url http://127.0.0.1:3000
```

Khi nhận được URL HTTPS thật, thay <backend> ở các chỗ sau. Ví dụ cấu hình, không copy nguyên placeholder:

```dotenv
# MoneyMate-be/.env
BETTER_AUTH_URL=https://<backend>/api/auth
SERVER_URL=https://<backend>/api
# Giữ GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET tại backend.
```

```dotenv
# MoneyMate-fe/.env
EXPO_PUBLIC_API_URL=https://<backend>/api
```

Google Cloud → Clients → client Web application → Authorized redirect URIs → thêm https://<backend>/api/auth/callback/google và lưu. Có thể giữ URI localhost để thử web local. Restart backend và Metro sau đổi .env, rồi bắt đầu lần đăng nhập Google mới; không reload callback cũ chứa code đã dùng.

Quick tunnel có hostname mới khi tạo lại; phải cập nhật .env và URI Google tương ứng. expo start --tunnel chỉ đưa Metro ra ngoài, không tự đưa backend cổng 3000 ra ngoài. Web cần cùng-site cookie/reverse proxy phù hợp khi backend dùng public hostname khác site; cấu hình ở đây tập trung vào native Android.

## Kiểm thử

Frontend kiểm tra URL native luôn dùng moneymate scheme; web dùng origin frontend. Backend integration dùng OIDC fixture ký token thật, kiểm tra trả moneymate://auth-callback và cookie bridge của Expo plugin. Manifest kiểm tra có intent filter. Thử mở app thật và đồng ý tài khoản Google vẫn cần người dùng thực hiện trên điện thoại; không coi build hoặc test fixture là bằng chứng đăng nhập Google thật đã thành công.

Nguồn: [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/), [Better Auth Expo](https://better-auth.com/docs/integrations/expo), [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).
