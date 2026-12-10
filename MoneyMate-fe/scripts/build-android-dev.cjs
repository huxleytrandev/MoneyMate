const fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk') : '');
const studioJava =
  process.platform === 'win32' ? 'C:/Program Files/Android/Android Studio/jbr' : undefined;
const javaHome =
  process.env.JAVA_HOME || (studioJava && fs.existsSync(studioJava) ? studioJava : undefined);
if (!sdk || !fs.existsSync(sdk))
  throw Error('Android SDK chưa được cấu hình. Hãy đặt ANDROID_HOME.');
const env = {
  ...process.env,
  ANDROID_HOME: sdk,
  ANDROID_SDK_ROOT: sdk,
  ...(process.env.USERPROFILE
    ? {
        ANDROID_USER_HOME:
          process.env.ANDROID_USER_HOME || path.join(process.env.USERPROFILE, '.android'),
      }
    : {}),
  ...(javaHome ? { JAVA_HOME: javaHome } : {}),
};
const run = (file, args, cwd = root) => {
  const result = spawnSync(file, args, { cwd, env, stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
};
const cli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin', 'cli');
run(process.execPath, [cli, 'prebuild', '--platform', 'android', '--no-install']);
const android = path.join(root, 'android');
const java = javaHome
  ? path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
  : 'java';
run(
  java,
  [
    '-classpath',
    path.join(android, 'gradle', 'wrapper', 'gradle-wrapper.jar'),
    'org.gradle.wrapper.GradleWrapperMain',
    'assembleDebug',
    '--no-daemon',
    '--console=plain',
  ],
  android,
);
console.log(
  'APK: ' + path.join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
);

const artifact = path.join(root, 'dist', 'MoneyMate-development.apk');
fs.mkdirSync(path.dirname(artifact), { recursive: true });
fs.copyFileSync(
  path.join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
  artifact,
);
console.log('Copy for phone: ' + artifact);
